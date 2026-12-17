"""Payment slip email alerts and a durable delivery queue."""
from contextlib import closing
from datetime import datetime, timezone
from email.errors import MessageError
from email.headerregistry import Address
from http.client import HTTPException
import json
import os
import re
import secrets
import sqlite3
from tempfile import NamedTemporaryFile
import time
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qsl, urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, build_opener, Request

from store import DATABASE, PUBLIC, database, boolean, https_url, object_value, string

KEY_FILE = DATABASE.with_suffix(".resend-key")
RESEND_URL = "https://api.resend.com/emails"
RETRY_DELAYS = (30, 120, 600, 1800, 3600)


def mailbox(value, label):
    value = string(value, label, 254, optional=True)
    if not value:
        return value
    try:
        value.encode("ascii")
        address = Address(addr_spec=value)
    except (ValueError, MessageError):
        raise ValueError(f"Enter a valid {label}.") from None
    if not address.username or not address.domain or "." not in address.domain or address.addr_spec != value:
        raise ValueError(f"Enter a valid {label}.")
    return value


def provider_key():
    if key := os.environ.get("PIZZA_RESEND_API_KEY", "").strip():
        return key
    try:
        return KEY_FILE.read_text().strip()
    except FileNotFoundError:
        return ""


def store_key(value):
    if os.environ.get("PIZZA_RESEND_API_KEY"):
        raise ValueError("The email key is managed by the server environment.")
    if KEY_FILE.resolve().is_relative_to(PUBLIC):
        raise ValueError("The email key must be stored outside the public directory.")
    temporary = None
    try:
        with NamedTemporaryFile(mode="w", encoding="ascii", dir=KEY_FILE.parent,
                                prefix=".resend-", delete=False) as target:
            temporary = target.name
            target.write(value + "\n")
        os.replace(temporary, KEY_FILE)
    except OSError as exc:
        raise ValueError("The email key could not be stored. Check the server's private data directory.") from exc
    finally:
        if temporary and os.path.exists(temporary):
            os.unlink(temporary)


def settings_row(db):
    return db.execute("SELECT * FROM email_settings WHERE id = 1").fetchone()


def notification_settings(db):
    row = settings_row(db)
    totals = dict(db.execute("""
        SELECT status, count(*) FROM email_outbox WHERE status IN ('queued', 'sent', 'failed') GROUP BY status
    """).fetchall())
    recent = db.execute("""
        SELECT status, sent_at, last_error FROM email_outbox
        WHERE status != 'cancelled' ORDER BY rowid DESC LIMIT 1
    """).fetchone()
    return {
        "enabled": bool(row["enabled"]), "recipient": row["recipient"],
        "sender": row["sender"], "dashboardUrl": row["dashboard_url"],
        "providerConfigured": bool(provider_key()), "keyManagedByEnvironment": bool(os.environ.get("PIZZA_RESEND_API_KEY")),
        "totals": totals,
        "latest": dict(recent) if recent else None,
    }


def update_notification_settings(db, payload):
    payload = object_value(payload, "email settings")
    enabled = boolean(payload.get("enabled"), "email alerts")
    recipient = mailbox(payload.get("recipient"), "admin email address")
    sender = mailbox(payload.get("sender"), "verified sender address")
    dashboard = https_url(payload.get("dashboardUrl"), "dashboard URL", optional=True)
    new_key = string(payload.get("apiKey", ""), "Resend API key", 160, optional=True)
    if new_key and not re.fullmatch(r"re_[a-zA-Z0-9_-]{10,156}", new_key):
        raise ValueError("Enter a valid Resend API key.")
    db.execute("BEGIN IMMEDIATE")
    previous = settings_row(db)
    if enabled and not (recipient and sender and (new_key or provider_key())):
        raise ValueError("Enter the admin email, verified sender, and Resend API key to enable alerts.")
    if new_key:
        store_key(new_key)
    if (previous["enabled"] and not enabled) or (
        previous["recipient"] != recipient or previous["sender"] != sender
    ):
        db.execute("UPDATE email_outbox SET status = 'cancelled' WHERE status = 'queued'")
    db.execute("""
        UPDATE email_settings SET enabled = ?, recipient = ?, sender = ?, dashboard_url = ? WHERE id = 1
    """, (enabled, recipient, sender, dashboard))
    return notification_settings(db)


def enqueue_email(db, order_reference=None):
    settings = settings_row(db)
    if not settings["enabled"]:
        if order_reference is None:
            raise ValueError("Save and enable email alerts before sending a test.")
        return
    db.execute("""
        INSERT INTO email_outbox (event_id, order_reference, recipient, sender, dashboard_url, next_attempt)
        VALUES (?, ?, ?, ?, ?, ?)
    """, (secrets.token_hex(16), order_reference, settings["recipient"], settings["sender"],
          settings["dashboard_url"], int(time.time())))


def claim_email(db):
    now = int(time.time())
    db.execute("BEGIN IMMEDIATE")
    row = db.execute("""
        SELECT * FROM email_outbox WHERE status = 'queued' AND next_attempt <= ?
        ORDER BY next_attempt, rowid LIMIT 1
    """, (now,)).fetchone()
    if row:
        db.execute("UPDATE email_outbox SET next_attempt = ? WHERE event_id = ?", (now + 60, row["event_id"]))
    return row


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def email_message(row):
    reference = row["order_reference"]
    if reference:
        subject = f"Payment slip uploaded for {reference}"
        message = (
            f"A customer uploaded a payment slip for Fifth Avenue Pizza order {reference}.\n\n"
            "Open the admin dashboard to review the slip and confirm payment in your payment provider account."
        )
    else:
        subject = "Fifth Avenue Pizza email alerts test"
        message = "Payment slip alerts are connected to this email address."
    if row["dashboard_url"]:
        link = urlsplit(row["dashboard_url"])
        query = [(key, value) for key, value in parse_qsl(link.query, keep_blank_values=True) if key != "order"]
        if reference:
            query.append(("order", reference))
        message += "\n\n" + link._replace(query=urlencode(query), fragment="").geturl()
    return {"from": row["sender"], "to": [row["recipient"]], "subject": subject, "text": message}


def send_email(row, api_key):
    request = Request(
        RESEND_URL, data=json.dumps(email_message(row)).encode(), method="POST",
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json",
                 "Idempotency-Key": f"pizza-alert-{row['event_id']}"},
    )
    with build_opener(NoRedirect()).open(request, timeout=12) as response:
        if response.status not in (200, 201, 202):
            raise ValueError("The email provider did not accept the message.")


def deliver_next_email():
    key = provider_key()
    with closing(database()) as db, db:
        row = claim_email(db)
    if row is None:
        return False

    retry = False
    problem = None
    try:
        if not key:
            raise ValueError("The email provider key is missing.")
        send_email(row, key)
    except HTTPError as exc:
        retry = exc.code in (408, 409, 425, 429) or 500 <= exc.code <= 599
        problem = f"The email provider returned HTTP {exc.code}."
        exc.close()
    except (URLError, OSError, HTTPException):
        retry, problem = True, "The email provider could not be reached."
    except ValueError as exc:
        problem = str(exc)

    attempts = row["attempts"] + 1
    if problem is None:
        state, due = "sent", 0
    elif retry and attempts <= len(RETRY_DELAYS):
        state, due = "queued", int(time.time()) + RETRY_DELAYS[attempts - 1]
    else:
        state, due = "failed", 0
    sent_at = datetime.now(timezone.utc).isoformat() if state == "sent" else None
    with closing(database()) as db, db:
        db.execute("""
            UPDATE email_outbox SET status = ?, attempts = ?, next_attempt = ?, last_error = ?, sent_at = ?
            WHERE event_id = ? AND (status = 'queued' OR ? = 'sent')
        """, (state, attempts, due, problem, sent_at, row["event_id"], state))
    return True


def run_email_worker(stop_event):
    while not stop_event.is_set():
        try:
            if deliver_next_email():
                continue
        except (sqlite3.Error, OSError):
            # Keep uploads available during email or database outages.
            pass
        stop_event.wait(3)
