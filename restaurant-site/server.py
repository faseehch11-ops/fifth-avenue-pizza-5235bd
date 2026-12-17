"""Fifth Avenue Pizza storefront and restaurant administration."""
import argparse
from contextlib import closing
from datetime import datetime, timezone
from getpass import getpass
from http.cookies import CookieError, SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
from threading import Event, Thread
from urllib.parse import parse_qs, urlsplit
from uuid import UUID

from store import (
    PUBLIC, SESSION_SECONDS, create_session, database, get_config, init_db, matches_password,
    object_value, public_config, rate_limit_login, required_text, session_valid, set_password,
    token_hash, update_config,
)
from notifications import enqueue_email, notification_settings, run_email_worker, update_notification_settings

GIFTS = {"knots": "Free garlic knots", "cheese": "Free 10″ cheese pizza"}
MAX_SLIP_BYTES = 5 * 1024 * 1024
SLIP_EXTENSIONS = {"image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf"}
LEGACY_PAYMENT = {"id": "p-pay", "name": "P Pay", "url": "https://check.ppay.club/pay.php?uid=p9Ewp",
                  "options": "Cash App · Google Pay · Apple Pay", "usernameLabel": "P Pay username"}
TRANSITIONS = {
    "pending_payment": ("payment_verified", "cancelled"),
    "payment_verified": ("preparing", "ready", "cancelled"),
    "preparing": ("ready", "cancelled"),
    "ready": ("completed", "cancelled"),
    "completed": (),
    "cancelled": (),
}


def request_id_for(payload):
    try:
        return str(UUID(required_text(payload, "requestId", "request ID", 36)))
    except ValueError as exc:
        raise ValueError("Invalid order request ID.") from exc


def validate_order(data, config):
    items = {item["id"]: item for item in config["items"] if item.get("available", True)}
    settings = config["settings"]
    if data.get("revision") != config["revision"] and (config["revision"] or "revision" in data):
        raise ValueError("The menu or ordering settings changed. Reload the page and review your order.")
    if not settings["orderingEnabled"]:
        raise ValueError("Online ordering is currently paused.")
    cart = data.get("items")
    if not isinstance(cart, list) or not 1 <= len(cart) <= 50:
        raise ValueError("Add at least one item to your order.")

    lines = []
    seen = set()
    eligible = False
    for line in cart:
        if not isinstance(line, dict):
            raise ValueError("Invalid menu item.")
        item_id, size, quantity = line.get("id"), line.get("size"), line.get("quantity")
        item = items.get(item_id) if isinstance(item_id, str) else None
        if (item is None or type(size) is not int or not 0 <= size < len(item["sizes"])
                or type(quantity) is not int or not 1 <= quantity <= 30):
            raise ValueError("An item, size, or quantity is unavailable.")
        if (item_id, size) in seen:
            raise ValueError("A menu item appears twice.")
        seen.add((item_id, size))
        size_label, price = item["sizes"][size]
        eligible |= item.get("specialty", False) and size_label in ("14″", "18″ NY XL")
        lines.append({"id": item_id, "name": item["name"], "size": size_label,
                      "price": price, "quantity": quantity})

    fulfillment = data.get("fulfillment")
    if fulfillment not in ("pickup", "delivery") or not settings[f"{fulfillment}Enabled"]:
        raise ValueError("Choose an available order type.")
    promo, gift = data.get("promo", ""), data.get("gift", "")
    if promo or gift:
        if (not settings["promoEnabled"] or promo != settings["promoCode"]
                or not eligible or gift not in tuple(GIFTS)):
            raise ValueError("This offer requires a 14″ or 18″ specialty pizza and a selected gift.")
    address = ""
    if fulfillment == "delivery":
        street = required_text(data, "address", "street address", 200)
        zipcode = required_text(data, "zip", "ZIP code", 5)
        if zipcode != settings["deliveryZip"]:
            raise ValueError(f'Local delivery is available in ZIP code {settings["deliveryZip"]}.')
        restaurant = config["restaurant"]
        address = f'{street}, {restaurant["city"]}, {restaurant["state"]} {zipcode}'

    phone = required_text(data, "phone", "phone number", 32)
    if not 10 <= len(re.sub(r"[^0-9]", "", phone)) <= 15:
        raise ValueError("Enter a phone number with an area code.")

    payment_id = data.get("paymentId", "p-pay")
    payment = next((entry for entry in config["payments"]
                    if entry["enabled"] and entry["id"] == payment_id), None)
    if payment is None:
        raise ValueError("Choose an available payment method.")
    username = required_text(data, "username", payment["usernameLabel"], 80) if payment["usernameLabel"] else ""
    subtotal = sum(line["price"] * line["quantity"] for line in lines)
    delivery = settings["deliveryFee"] if fulfillment == "delivery" else 0
    tax = ((subtotal + delivery) * settings["taxBasisPoints"] + 5000) // 10000
    total = subtotal + delivery + tax
    if type(data.get("total")) is not int or data["total"] != total:
        raise ValueError("The menu price changed. Refresh the page and review your total.")
    return {
        "items": lines, "fulfillment": fulfillment, "address": address,
        "customer": required_text(data, "customer", "name", 100), "phone": phone,
        "username": username, "payment": payment, "promo": promo, "gift": GIFTS.get(gift, ""),
        "subtotal": subtotal, "delivery": delivery, "tax": tax, "total": total,
    }


def receipt(db, reference, status, details):
    slip = db.execute("SELECT uploaded_at FROM payment_slips WHERE order_reference = ?", (reference,)).fetchone()
    return {"reference": reference, "status": status, "total": details["total"],
            "payment": details.get("payment", LEGACY_PAYMENT), "slipUploadedAt": slip[0] if slip else None}


def save_order(db, payload):
    payload = object_value(payload, "order")
    request_id = request_id_for(payload)
    submission = json.dumps(payload, sort_keys=True)
    db.execute("BEGIN IMMEDIATE")
    row = db.execute("SELECT reference, status, details, submission FROM orders WHERE request_id = ?",
                     (request_id,)).fetchone()
    if row:
        if row["submission"] != submission:
            raise ValueError("This submission has already been used for an order.")
        return receipt(db, row["reference"], row["status"], json.loads(row["details"]))
    details = validate_order(payload, get_config(db))
    reference = "FAP-" + secrets.token_hex(6).upper()
    db.execute("""
        INSERT INTO orders (reference, request_id, created_at, status, details, submission, slip_required)
        VALUES (?, ?, ?, 'pending_payment', ?, ?, 1)
    """, (reference, request_id, datetime.now(timezone.utc).isoformat(), json.dumps(details), submission))
    return receipt(db, reference, "pending_payment", details)


def customer_order(db, payload):
    reference = required_text(payload, "reference", "order reference", 30)
    return db.execute("SELECT reference, status, details FROM orders WHERE reference = ? AND request_id = ?",
                      (reference, request_id_for(payload))).fetchone()


def order_status(db, payload):
    payload = object_value(payload, "order reference")
    row = customer_order(db, payload)
    return receipt(db, row["reference"], row["status"], json.loads(row["details"])) if row else None


def slip_media_type(contents):
    if contents.startswith(b"\x89PNG\r\n\x1a\n") and contents.endswith(b"IEND\xaeB\x60\x82"):
        return "image/png"
    if contents.startswith(b"\xff\xd8\xff") and contents.endswith(b"\xff\xd9"):
        return "image/jpeg"
    if contents.startswith(b"%PDF-") and contents.rstrip().endswith(b"%%EOF"):
        return "application/pdf"
    raise ValueError("Choose a JPG, PNG, or PDF payment slip.")


def save_payment_slip(db, credentials, contents):
    media_type = slip_media_type(contents)
    db.execute("BEGIN IMMEDIATE")
    row = customer_order(db, credentials)
    if row is None:
        return None
    if row["status"] != "pending_payment":
        raise ValueError("This order can no longer accept a payment slip.")
    saved = db.execute("""
        INSERT INTO payment_slips (order_reference, media_type, uploaded_at, contents)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(order_reference) DO UPDATE SET
            media_type = excluded.media_type, uploaded_at = excluded.uploaded_at, contents = excluded.contents
        WHERE payment_slips.contents != excluded.contents
        RETURNING uploaded_at
    """, (row["reference"], media_type, datetime.now(timezone.utc).isoformat(), contents)).fetchone()
    if saved:
        enqueue_email(db, row["reference"])
    return receipt(db, row["reference"], row["status"], json.loads(row["details"]))


def orders_page(db, query):
    status = query.get("status", [""])[0]
    search = query.get("q", [""])[0].strip()[:100]
    page = max(1, min(int(query.get("page", ["1"])[0]), 10000))
    criteria = """
        WHERE (? = '' OR status = ?) AND
        (? = '' OR instr(lower(reference), lower(?)) > 0 OR
         instr(lower(json_extract(details, '$.customer')), lower(?)) > 0)
    """
    params = (status, status, search, search, search)
    count = db.execute("SELECT count(*) FROM orders " + criteria, params).fetchone()[0]
    records = db.execute("""
        SELECT reference, created_at, status, details, slip_required, media_type, uploaded_at
        FROM orders LEFT JOIN payment_slips ON payment_slips.order_reference = orders.reference
    """ + criteria + " ORDER BY created_at DESC LIMIT 20 OFFSET ?", (*params, (page - 1) * 20))
    orders = []
    for row in records:
        slip = {"mediaType": row["media_type"], "uploadedAt": row["uploaded_at"]} if row["uploaded_at"] else None
        next_statuses = TRANSITIONS.get(row["status"], ())
        if row["slip_required"] and slip is None:
            next_statuses = tuple(status for status in next_statuses if status != "payment_verified")
        orders.append({"reference": row["reference"], "created_at": row["created_at"], "status": row["status"],
                       "slipRequired": bool(row["slip_required"]), "paymentSlip": slip,
                       "nextStatuses": next_statuses, **json.loads(row["details"])})
    summary = {row[0]: row[1] for row in db.execute("SELECT status, count(*) FROM orders GROUP BY status")}
    return {"orders": orders, "summary": summary, "count": count, "page": page}


def transition_order(db, reference, payload):
    payload = object_value(payload, "order status")
    status, next_status = payload.get("current"), payload.get("status")
    if not isinstance(status, str) or next_status not in TRANSITIONS.get(status, ()):
        raise ValueError("Choose an available order status.")
    db.execute("BEGIN IMMEDIATE")
    if next_status == "payment_verified":
        order = db.execute("""
            SELECT slip_required, (SELECT uploaded_at FROM payment_slips WHERE order_reference = orders.reference)
            AS slip_uploaded_at FROM orders WHERE reference = ? AND status = ?
        """, (reference, status)).fetchone()
        if order and order["slip_required"] and not order["slip_uploaded_at"]:
            raise ValueError("The customer must upload a payment slip before you verify payment.")
        if order and "slipUploadedAt" in payload and payload["slipUploadedAt"] != order["slip_uploaded_at"]:
            raise ValueError("The payment slip changed. Refresh the order and review the latest upload.")
    updated = db.execute("UPDATE orders SET status = ? WHERE reference = ? AND status = ?",
                         (next_status, reference, status))
    return updated.rowcount == 1


def storefront_html(config):
    restaurant = config["restaurant"]
    city = restaurant["city"]
    schema = {
        "@context": "https://schema.org", "@type": "Restaurant", "name": "Fifth Avenue Pizza",
        "servesCuisine": ["New York-style pizza", "Italian-American"], "priceRange": "$$",
        "address": {"@type": "PostalAddress", "streetAddress": restaurant["street"], "addressLocality": city,
                    "addressRegion": restaurant["state"], "postalCode": restaurant["zip"], "addressCountry": "US"},
        "openingHoursSpecification": [
            {"@type": "OpeningHoursSpecification", "dayOfWeek": days,
             "opens": restaurant[f"{period}Open"], "closes": restaurant[f"{period}Close"]}
            for period, days in (("weekday", ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"]),
                                 ("weekend", ["Friday", "Saturday"]))
        ],
    }
    if restaurant["phone"]:
        schema["telephone"] = restaurant["phone"]
    script = json.dumps(schema, ensure_ascii=False).replace("<", "\\u003c")
    return re.sub(r'(?<=<script type="application/ld\+json">).*?(?=</script>)',
                  lambda _: script, (PUBLIC / "index.html").read_text(), count=1, flags=re.DOTALL)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(PUBLIC), **kwargs)

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        super().end_headers()

    def respond(self, status, body, content_type, cookie=None, disposition=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        if cookie:
            self.send_header("Set-Cookie", cookie)
        if disposition:
            self.send_header("Content-Disposition", disposition)
            self.send_header("Cross-Origin-Resource-Policy", "same-origin")
            self.send_header("Content-Security-Policy", "sandbox; default-src 'none'")
        if urlsplit(self.path).path.startswith("/admin"):
            self.send_header("X-Robots-Tag", "noindex")
            self.send_header("Content-Security-Policy", "frame-ancestors 'none'")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def json_response(self, status, data, cookie=None):
        self.respond(status, json.dumps(data).encode(), "application/json; charset=utf-8", cookie)

    def session_token(self):
        try:
            cookie = SimpleCookie(self.headers.get("Cookie", "")).get("pizza_admin")
            return cookie.value if cookie and re.fullmatch(r"[A-Za-z0-9_-]{43}", cookie.value) else ""
        except CookieError:
            return ""

    def session_cookie(self, token="", age=0):
        host = self.headers.get("Host", "").split(":")[0]
        secure = "" if host in ("localhost", "127.0.0.1") and self.client_address[0] == "127.0.0.1" else "; Secure"
        return f"pizza_admin={token}; Path=/; Max-Age={age}; HttpOnly; SameSite=Strict{secure}"

    def list_directory(self, path):
        self.send_error(404)
        return None

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        parts = urlsplit(self.path)
        path = parts.path.rstrip("/") or "/"
        if path == "/admin":
            self.respond(200, (PUBLIC / "admin.html").read_bytes(), "text/html; charset=utf-8")
        elif path in ("/", "/index.html", "/menu.json") or path.startswith("/api/admin/"):
            try:
                with closing(database()) as db:
                    if path == "/menu.json":
                        self.json_response(200, public_config(get_config(db)))
                    elif path in ("/", "/index.html"):
                        self.respond(200, storefront_html(get_config(db)).encode(), "text/html; charset=utf-8")
                    elif not session_valid(db, self.session_token()):
                        self.json_response(401, {"error": "Sign in to continue."})
                    elif path == "/api/admin/config":
                        self.json_response(200, get_config(db))
                    elif path == "/api/admin/orders":
                        self.json_response(200, orders_page(db, parse_qs(parts.query)))
                    elif path == "/api/admin/notifications":
                        self.json_response(200, notification_settings(db))
                    elif re.fullmatch(r"/api/admin/orders/FAP-[0-9A-F]{12}/payment-slip", path):
                        self.serve_slip(db, path.split("/")[-2], "download" in parse_qs(parts.query))
                    else:
                        self.json_response(404, {"error": "Page unavailable."})
            except ValueError as exc:
                self.json_response(400, {"error": str(exc)})
            except sqlite3.Error:
                self.json_response(503, {"error": "Store data is temporarily unavailable."})
        else:
            if self.command == "HEAD":
                super().do_HEAD()
            else:
                super().do_GET()

    def do_POST(self):
        path = urlsplit(self.path).path
        if path == "/api/payment-slip":
            self.upload_slip()
            return
        allowed = path in ("/api/orders", "/api/order-status") or path.startswith("/api/admin/")
        if not allowed:
            self.json_response(404, {"error": "Page unavailable."})
            return
        if self.headers.get_content_type() != "application/json":
            self.json_response(415, {"error": "Send an application/json request."})
            return
        if path.startswith("/api/admin/") and self.headers.get("X-Pizza-Admin") != "1":
            self.json_response(403, {"error": "Open the administration dashboard to make changes."})
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 300000:
                raise ValueError("Invalid request size.")
            payload = json.loads(self.rfile.read(size))
            with closing(database()) as db:
                if path == "/api/orders":
                    with db:
                        data = save_order(db, payload)
                    self.json_response(201, data)
                elif path == "/api/order-status":
                    result = order_status(db, payload)
                    self.json_response(200 if result else 404, result or {"error": "Order unavailable."})
                else:
                    self.admin_action(db, path, object_value(payload, "request"))
        except (ValueError, UnicodeError) as exc:
            message = "Invalid submission." if isinstance(exc, (UnicodeError, json.JSONDecodeError)) else str(exc)
            self.json_response(400, {"error": message})
        except sqlite3.Error:
            self.json_response(503, {"error": "Store data is temporarily unavailable. Try again."})

    def upload_slip(self):
        if self.headers.get_content_type() != "application/octet-stream":
            self.json_response(415, {"error": "Choose a payment slip to upload."})
            return
        credentials = {"reference": self.headers.get("X-Order-Reference"),
                       "requestId": self.headers.get("X-Order-Request-Id")}
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= MAX_SLIP_BYTES:
                self.json_response(413, {"error": "Upload a payment slip that is 5 MB or smaller."})
                return
            with closing(database()) as db:
                if customer_order(db, credentials) is None:
                    self.json_response(404, {"error": "Order unavailable."})
                    return
                contents = self.rfile.read(size)
                if len(contents) != size:
                    raise ValueError("The upload was incomplete. Please try again.")
                with db:
                    result = save_payment_slip(db, credentials, contents)
            self.json_response(200 if result else 404, result or {"error": "Order unavailable."})
        except ValueError as exc:
            self.json_response(400, {"error": str(exc)})
        except sqlite3.Error:
            self.json_response(503, {"error": "The payment slip could not be saved. Try again."})

    def serve_slip(self, db, reference, download):
        slip = db.execute("SELECT media_type, contents FROM payment_slips WHERE order_reference = ?",
                          (reference,)).fetchone()
        if not slip:
            self.json_response(404, {"error": "No payment slip was uploaded."})
            return
        media_type = slip["media_type"]
        disposition = "attachment" if download or media_type == "application/pdf" else "inline"
        filename = f"{reference}-payment-slip.{SLIP_EXTENSIONS[media_type]}"
        self.respond(200, slip["contents"], media_type, disposition=f'{disposition}; filename="{filename}"')

    def admin_action(self, db, path, payload):
        if path == "/api/admin/login":
            with db:
                available = rate_limit_login(db)
            if not available:
                self.json_response(429, {"error": "Too many sign-in attempts. Try again in five minutes."})
                return
            with db:
                db.execute("BEGIN IMMEDIATE")
                valid = matches_password(db, payload.get("password"))
                if valid:
                    db.execute("DELETE FROM login_attempts")
                    token = create_session(db)
            if valid:
                self.json_response(200, {"ok": True}, self.session_cookie(token, SESSION_SECONDS))
            else:
                self.json_response(401, {"error": "Incorrect password. If this is a new installation, set an admin password from the server."})
            return
        token = self.session_token()
        if not session_valid(db, token):
            self.json_response(401, {"error": "Sign in to continue."})
            return
        if path == "/api/admin/logout":
            with db:
                db.execute("DELETE FROM admin_sessions WHERE token_hash = ?", (token_hash(token),))
            self.json_response(200, {"ok": True}, self.session_cookie())
        elif path == "/api/admin/password":
            with db:
                db.execute("BEGIN IMMEDIATE")
                if not session_valid(db, token) or not matches_password(db, payload.get("current")):
                    raise ValueError("The current password is incorrect.")
                set_password(db, payload.get("password"))
                new_token = create_session(db)
            self.json_response(200, {"ok": True}, self.session_cookie(new_token, SESSION_SECONDS))
        elif path == "/api/admin/notifications":
            with db:
                settings = update_notification_settings(db, payload)
            self.json_response(200, settings)
        elif path == "/api/admin/notifications/test":
            with db:
                enqueue_email(db)
            self.json_response(202, {"ok": True})
        elif path.startswith("/api/admin/config/"):
            with db:
                updated = update_config(db, path.rsplit("/", 1)[1], payload)
            if updated is None:
                self.json_response(409, {"error": "Settings changed in another session. Reload before saving again."})
            else:
                self.json_response(200, updated)
        elif re.fullmatch(r"/api/admin/orders/FAP-[0-9A-F]{12}", path):
            with db:
                updated = transition_order(db, path.rsplit("/", 1)[1], payload)
            self.json_response(200 if updated else 409, {"ok": True} if updated else
                               {"error": "This order changed. Refresh the orders list and try again."})
        else:
            self.json_response(404, {"error": "Page unavailable."})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    serve = commands.add_parser("serve")
    serve.add_argument("--host", default="127.0.0.1")
    serve.add_argument("--port", default=3000, type=int)
    orders = commands.add_parser("orders")
    orders.add_argument("--status", choices=list(TRANSITIONS))
    verify = commands.add_parser("verify-payment")
    verify.add_argument("reference")
    password = commands.add_parser("admin-password")
    password.add_argument("--generate-to", type=Path, metavar="FILE")
    args = parser.parse_args()
    init_db()
    if args.command == "serve":
        with ThreadingHTTPServer((args.host, args.port), Handler) as server:
            stop_worker = Event()
            worker = Thread(target=run_email_worker, args=(stop_worker,), daemon=True)
            worker.start()
            try:
                server.serve_forever()
            finally:
                stop_worker.set()
        return
    with closing(database()) as db, db:
        if args.command == "admin-password":
            if args.generate_to:
                db.execute("BEGIN IMMEDIATE")
                if db.execute("SELECT 1 FROM admin_password WHERE id = 1").fetchone():
                    parser.exit(1, "An admin password is already configured. Use the interactive command to reset it.\n")
                path = args.generate_to.resolve()
                if path.is_relative_to(PUBLIC):
                    parser.exit(1, "Choose a password file outside the public directory.\n")
                password_value = secrets.token_urlsafe(20)
                with open(path, "x", opener=lambda name, flags: os.open(name, flags, 0o600)) as target:
                    target.write(password_value + "\n")
                set_password(db, password_value)
                print("Administrator password saved to the requested private file.")
            else:
                password_value = getpass("New admin password: ")
                if password_value != getpass("Confirm the admin password: "):
                    parser.exit(1, "Passwords do not match.\n")
                try:
                    set_password(db, password_value)
                except ValueError as exc:
                    parser.exit(1, str(exc) + "\n")
                print("Administrator password updated.")
        elif args.command == "orders":
            for row in db.execute("""
                SELECT reference, created_at, status, details FROM orders
                WHERE ? IS NULL OR status = ? ORDER BY created_at DESC
            """, (args.status, args.status)):
                print(json.dumps({"reference": row["reference"], "created_at": row["created_at"],
                                  "status": row["status"], **json.loads(row["details"])}, ensure_ascii=False))
        else:
            try:
                updated = transition_order(db, args.reference, {"current": "pending_payment", "status": "payment_verified"})
            except ValueError as exc:
                parser.exit(1, str(exc) + "\n")
            if not updated:
                parser.exit(1, "No pending order matches that reference.\n")
            print(f"Payment marked verified for {args.reference}.")


if __name__ == "__main__":
    main()
