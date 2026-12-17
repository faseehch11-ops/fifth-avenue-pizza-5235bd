"""Storefront configuration and administrator sign-in."""
from contextlib import closing
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import time
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / "public"
DATABASE = Path(os.environ.get("PIZZA_ORDER_DB", ROOT / "data" / "orders.sqlite3"))
DEFAULTS = json.loads((PUBLIC / "menu.json").read_text())
extra = json.loads((ROOT / "store_defaults.json").read_text())
DEFAULTS["settings"].update(extra.pop("settings"))
DEFAULTS.update(extra)
PHOTOS = ("pepperoni", "margherita", "hot-honey", "calzone", "wings", "salad")
TAGS = ("Vegetarian", "Spicy")
SESSION_SECONDS = 8 * 60 * 60


def database():
    DATABASE.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    DATABASE.touch(mode=0o600, exist_ok=True)
    conn = sqlite3.connect(DATABASE, timeout=10)
    conn.execute("PRAGMA foreign_keys = ON")
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with closing(database()) as db, db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS orders (
                reference TEXT PRIMARY KEY,
                request_id TEXT NOT NULL UNIQUE,
                created_at TEXT NOT NULL,
                status TEXT NOT NULL,
                details TEXT NOT NULL
            )
        """)
        db.execute("BEGIN IMMEDIATE")
        columns = {column["name"] for column in db.execute("PRAGMA table_info(orders)")}
        if "submission" not in columns:
            db.execute("ALTER TABLE orders ADD COLUMN submission TEXT")
        if "slip_required" not in columns:
            db.execute("ALTER TABLE orders ADD COLUMN slip_required INTEGER NOT NULL DEFAULT 0")
        db.execute("""
            CREATE TABLE IF NOT EXISTS payment_slips (
                order_reference TEXT PRIMARY KEY REFERENCES orders(reference) ON DELETE CASCADE,
                media_type TEXT NOT NULL,
                uploaded_at TEXT NOT NULL,
                contents BLOB NOT NULL
            )
        """)
        db.execute("""
            CREATE TABLE IF NOT EXISTS email_settings (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                enabled INTEGER NOT NULL DEFAULT 0,
                recipient TEXT NOT NULL DEFAULT '',
                sender TEXT NOT NULL DEFAULT '',
                dashboard_url TEXT NOT NULL DEFAULT ''
            )
        """)
        db.execute("INSERT OR IGNORE INTO email_settings (id) VALUES (1)")
        db.execute("""
            CREATE TABLE IF NOT EXISTS email_outbox (
                event_id TEXT PRIMARY KEY,
                order_reference TEXT,
                recipient TEXT NOT NULL,
                sender TEXT NOT NULL,
                dashboard_url TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'queued',
                attempts INTEGER NOT NULL DEFAULT 0,
                next_attempt INTEGER NOT NULL,
                sent_at TEXT,
                last_error TEXT
            )
        """)
        db.execute("CREATE INDEX IF NOT EXISTS email_outbox_due ON email_outbox(status, next_attempt)")
        db.execute("""
            CREATE TABLE IF NOT EXISTS store_config (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                revision INTEGER NOT NULL,
                config TEXT NOT NULL
            )
        """)
        db.execute("""
            INSERT OR IGNORE INTO store_config (id, revision, config) VALUES (1, 0, ?)
        """, (json.dumps(DEFAULTS),))
        db.execute("""
            CREATE TABLE IF NOT EXISTS admin_password (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                password_hash TEXT NOT NULL
            )
        """)
        db.execute("""
            CREATE TABLE IF NOT EXISTS admin_sessions (
                token_hash TEXT PRIMARY KEY,
                expires_at INTEGER NOT NULL
            )
        """)
        db.execute("CREATE TABLE IF NOT EXISTS login_attempts (attempted_at INTEGER NOT NULL)")


def get_config(db):
    row = db.execute("SELECT revision, config FROM store_config WHERE id = 1").fetchone()
    return {"revision": row["revision"], **json.loads(row["config"])}


def public_config(config):
    return {
        **config,
        "items": [item for item in config["items"] if item.get("available", True)],
        "payments": [payment for payment in config["payments"] if payment["enabled"]],
    }


def string(value, label, limit, optional=False):
    if isinstance(value, str):
        value = value.strip()
        if len(value) <= limit and (value or optional):
            return value
    raise ValueError(f"Enter a valid {label}.")


def required_text(data, key, label, limit):
    return string(data.get(key), label, limit)


def object_value(value, label):
    if not isinstance(value, dict):
        raise ValueError(f"Enter valid {label}.")
    return value


def list_value(value, label, limit, minimum=0):
    if not isinstance(value, list) or not minimum <= len(value) <= limit:
        raise ValueError(f"Enter valid {label} ({minimum}–{limit} entries).")
    return value


def integer(value, label, low, high):
    if type(value) is not int or not low <= value <= high:
        raise ValueError(f"Enter a valid {label} ({low}–{high}).")
    return value


def boolean(value, label):
    if type(value) is not bool:
        raise ValueError(f"Enter a valid {label} setting.")
    return value


def matching(value, label, pattern):
    if not isinstance(value, str) or not re.fullmatch(pattern, value):
        raise ValueError(f"Enter a valid {label}.")
    return value


def https_url(value, label, optional=False):
    value = string(value, label, 600, optional)
    if not value:
        return ""
    try:
        parts = urlsplit(value)
        valid_host = parts.hostname and re.fullmatch(r"[a-zA-Z0-9.-]+\.[a-zA-Z0-9-]+", parts.hostname)
    except ValueError:
        valid_host = False
    if (not valid_host or parts.scheme != "https" or parts.username is not None
            or re.search(r"[\s\\\x00-\x1f]", value)):
        raise ValueError(f"Use a valid HTTPS URL for {label}.")
    return value


def unique(values, label):
    if len(set(values)) != len(values):
        raise ValueError(f"Each {label} must be unique.")


def clean_menu(value):
    value = object_value(value, "menu details")
    categories = []
    for category in list_value(value.get("categories"), "menu categories", 30, 1):
        if not isinstance(category, list) or len(category) != 2:
            raise ValueError("Each category needs an ID and name.")
        categories.append([matching(category[0], "category ID", r"[a-z0-9-]{1,50}"),
                           string(category[1], "category name", 60)])
    keys = [key for key, _ in categories]
    unique(keys, "category ID")
    unique([label.casefold() for _, label in categories], "category name")

    items = []
    for item in list_value(value.get("items"), "menu items", 250):
        item = object_value(item, "menu item details")
        sizes = []
        for size in list_value(item.get("sizes"), "item sizes", 12, 1):
            if not isinstance(size, list) or len(size) != 2:
                raise ValueError("Each size needs a label and price.")
            sizes.append([string(size[0], "size label", 40), integer(size[1], "price in cents", 0, 100000)])
        unique([label.casefold() for label, _ in sizes], "size label per item")
        category = item.get("category")
        if category not in keys:
            raise ValueError("Choose an existing category for each item.")
        image = item.get("image", "")
        if image not in (*PHOTOS, ""):
            raise ValueError("Choose an available menu photo.")
        tags = list_value(item.get("tags", []), "dietary tags", len(TAGS))
        if any(tag not in TAGS for tag in tags):
            raise ValueError("Choose available dietary tags.")
        items.append({
            "id": matching(item.get("id"), "menu item ID", r"[a-z0-9-]{1,50}"),
            "name": required_text(item, "name", "menu item name", 100),
            "description": string(item.get("description"), "item description", 500, True),
            "category": category,
            "image": image,
            "tags": list(dict.fromkeys(tags)),
            "sizes": sizes,
            "available": boolean(item.get("available", True), "availability"),
            "specialty": boolean(item.get("specialty", False), "specialty pizza"),
        })
    unique([item["id"] for item in items], "menu item ID")
    return {"categories": categories, "items": items}


def clean_payments(value):
    payments = []
    for payment in list_value(value, "payment methods", 12):
        payment = object_value(payment, "payment details")
        payments.append({
            "id": matching(payment.get("id"), "payment method ID", r"[a-z0-9-]{1,50}"),
            "name": required_text(payment, "name", "payment name", 65),
            "url": https_url(payment.get("url"), "payment link"),
            "options": string(payment.get("options", ""), "payment options", 180, True),
            "usernameLabel": string(payment.get("usernameLabel", ""), "username label", 65, True),
            "enabled": boolean(payment.get("enabled"), "payment availability"),
        })
    unique([payment["id"] for payment in payments], "payment method ID")
    unique([payment["name"].casefold() for payment in payments], "payment method name")
    return {"payments": payments}


def clean_restaurant(value):
    value = object_value(value, "restaurant details")
    phone = string(value.get("phone", ""), "phone number", 32, True)
    if phone and (not re.fullmatch(r"[+0-9(). -]+", phone) or not 10 <= len(re.sub(r"\D", "", phone)) <= 15):
        raise ValueError("Enter a restaurant phone number with an area code.")
    result = {
        "street": required_text(value, "street", "street address", 150),
        "city": required_text(value, "city", "city", 70),
        "state": matching(value.get("state"), "two-letter state", r"[A-Z]{2}"),
        "zip": matching(value.get("zip"), "restaurant ZIP code", r"[0-9]{5}"),
        "phone": phone,
        "showReviews": boolean(value.get("showReviews"), "display reviews"),
    }
    for key in ("weekdayOpen", "weekdayClose", "weekendOpen", "weekendClose"):
        result[key] = matching(value.get(key), "hours", r"(?:[01][0-9]|2[0-3]):[0-5][0-9]")
    for key, name in (("doorDash", "DoorDash"), ("uberEats", "Uber Eats"), ("grubhub", "Grubhub")):
        result[key] = https_url(value.get(key, ""), name, True)
    return {"restaurant": result}


def clean_settings(value):
    value = object_value(value, "ordering settings")
    code = string(value.get("promoCode"), "promo code", 32, True).upper()
    if (value.get("promoEnabled") or code) and not re.fullmatch(r"[A-Z0-9-]{2,32}", code):
        raise ValueError("Use 2–32 letters, numbers, or hyphens for the promo code.")
    settings = {
        "promoCode": code,
        "promoTitle": required_text(value, "promoTitle", "promo title", 90),
        "promoText": required_text(value, "promoText", "promo description", 250),
        "deliveryZip": matching(value.get("deliveryZip"), "delivery ZIP code", r"[0-9]{5}"),
        "deliveryFee": integer(value.get("deliveryFee"), "delivery fee in cents", 0, 50000),
        "taxBasisPoints": integer(value.get("taxBasisPoints"), "tax rate in basis points", 0, 2500),
        "pickupEstimate": required_text(value, "pickupEstimate", "pickup estimate", 45),
        "deliveryEstimate": required_text(value, "deliveryEstimate", "delivery estimate", 45),
    }
    for key in ("orderingEnabled", "pickupEnabled", "deliveryEnabled", "promoEnabled"):
        settings[key] = boolean(value.get(key), key)
    return {"settings": settings}


CONFIG_EDITORS = {"menu": clean_menu, "payments": clean_payments, "restaurant": clean_restaurant,
                  "settings": clean_settings}


def update_config(db, section, payload):
    payload = object_value(payload, "store settings")
    editor = CONFIG_EDITORS.get(section)
    if editor is None:
        raise ValueError("Unknown settings section.")
    changes = editor(payload.get("data"))
    db.execute("BEGIN IMMEDIATE")
    current = get_config(db)
    revision = current.pop("revision")
    if payload.get("revision") != revision:
        return None
    current.update(changes)
    db.execute("UPDATE store_config SET revision = ?, config = ? WHERE id = 1",
               (revision + 1, json.dumps(current)))
    return {"revision": revision + 1, **current}


def password_hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=16384, r=8, p=1).hex()


def set_password(db, password):
    if not isinstance(password, str) or not 12 <= len(password) <= 200:
        raise ValueError("Use a password with 12–200 characters.")
    salt = secrets.token_bytes(16)
    stored = salt.hex() + ":" + password_hash(password, salt)
    db.execute("INSERT OR REPLACE INTO admin_password VALUES (1, ?)", (stored,))
    db.execute("DELETE FROM admin_sessions")
    db.execute("DELETE FROM login_attempts")


def matches_password(db, password):
    if not isinstance(password, str) or not 1 <= len(password) <= 200:
        return False
    row = db.execute("SELECT password_hash FROM admin_password WHERE id = 1").fetchone()
    if row is None:
        return False
    salt, expected = row[0].split(":")
    return hmac.compare_digest(password_hash(password, bytes.fromhex(salt)), expected)


def rate_limit_login(db):
    now = int(time.time())
    db.execute("BEGIN IMMEDIATE")
    db.execute("DELETE FROM login_attempts WHERE attempted_at <= ?", (now - 300,))
    if db.execute("SELECT COUNT(*) FROM login_attempts").fetchone()[0] >= 12:
        return False
    db.execute("INSERT INTO login_attempts VALUES (?)", (now,))
    return True


def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def create_session(db):
    now = int(time.time())
    token = secrets.token_urlsafe(32)
    db.execute("DELETE FROM admin_sessions WHERE expires_at <= ?", (now,))
    db.execute("INSERT INTO admin_sessions VALUES (?, ?)", (token_hash(token), now + SESSION_SECONDS))
    return token


def session_valid(db, token):
    return bool(token and db.execute(
        "SELECT 1 FROM admin_sessions WHERE token_hash = ? AND expires_at > ?",
        (token_hash(token), int(time.time())),
    ).fetchone())
