import { randomUUID } from "node:crypto";
import { one, transaction } from "./db.mjs";
import { bool, check, httpsUrl, text } from "./validation.mjs";

const delays = [30, 120, 600, 1800, 3600];
const settingsRow = (db) => one(db, "SELECT * FROM pizza_email_settings WHERE id=1");

function address(value, label) {
  const clean = text(value, label, 254, true);
  check(!clean || /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(clean),
    `Enter a valid ${label}.`);
  return clean;
}

export async function emailSettings(db, key) {
  const row = await settingsRow(db);
  const counts = await db.query("SELECT status,count(*)::int AS count FROM pizza_email_outbox GROUP BY status");
  const latest = await one(db, `SELECT status,sent_at,last_error FROM pizza_email_outbox
    WHERE status!='cancelled' ORDER BY created_at DESC LIMIT 1`);
  return {
    enabled: row.enabled, recipient: row.recipient, sender: row.sender, dashboardUrl: row.dashboard_url,
    providerConfigured: Boolean(key), keyManagedByEnvironment: true,
    totals: Object.fromEntries(counts.rows.map(({ status, count }) => [status, count])),
    latest: latest ?? null,
  };
}

export async function updateEmailSettings(pool, payload, key) {
  const enabled = bool(payload.enabled, "email alerts");
  const recipient = address(payload.recipient, "admin email address");
  const sender = address(payload.sender, "verified sender address");
  const dashboard = httpsUrl(payload.dashboardUrl, "dashboard URL", true);
  check(!enabled || (recipient && sender && key), "Set PIZZA_RESEND_API_KEY in Netlify and enter the admin and sender email addresses before enabling alerts.");
  return transaction(pool, async (db) => {
    const previous = await one(db, "SELECT * FROM pizza_email_settings WHERE id=1 FOR UPDATE");
    if (!enabled || previous.recipient !== recipient || previous.sender !== sender) {
      await db.query("UPDATE pizza_email_outbox SET status='cancelled' WHERE status='queued'");
    }
    await db.query("UPDATE pizza_email_settings SET enabled=$1,recipient=$2,sender=$3,dashboard_url=$4 WHERE id=1",
      [enabled, recipient, sender, dashboard]);
    return emailSettings(db, key);
  });
}

export async function enqueueEmail(db, reference = null) {
  const settings = await one(db, "SELECT * FROM pizza_email_settings WHERE id=1 FOR SHARE");
  if (!settings.enabled) {
    check(reference, "Enable email alerts before sending a test email.");
    return;
  }
  await db.query("INSERT INTO pizza_email_outbox (id,reference,recipient,sender,dashboard_url) VALUES ($1,$2,$3,$4,$5)",
    [randomUUID(), reference, settings.recipient, settings.sender, settings.dashboard_url]);
}

function emailMessage(row) {
  const subject = row.reference ? `Payment slip uploaded for ${row.reference}` : "Fifth Avenue Pizza email alerts test";
  let message = row.reference
    ? `A customer uploaded a payment slip for order ${row.reference}. Open the admin dashboard to review it and confirm payment with your provider.`
    : "Payment slip alerts are connected to this email address.";
  if (row.dashboard_url) {
    const link = new URL(row.dashboard_url);
    if (row.reference) link.searchParams.set("order", row.reference);
    link.hash = "";
    message += "\n\n" + link.href;
  }
  return { from: row.sender, to: [row.recipient], subject, text: message };
}

async function deliver(db, row, key, send) {
  let error = null;
  let retry = false;
  if (!key) {
    error = "The Resend key is missing from the Netlify environment.";
    retry = true;
  } else {
    try {
      const response = await send("https://api.resend.com/emails", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json",
          "Idempotency-Key": `pizza-alert-${row.id}` },
        body: JSON.stringify(emailMessage(row)),
      });
      if (!response.ok) {
        retry = [408, 409, 425, 429].includes(response.status) || response.status >= 500;
        error = `Resend returned HTTP ${response.status}.`;
      }
      await response.body?.cancel();
    } catch {
      retry = true;
      error = "The email provider could not be reached.";
    }
  }
  const attempts = row.attempts + 1;
  const state = error ? (retry && attempts <= delays.length ? "queued" : "failed") : "sent";
  const delay = state === "queued" ? delays[attempts - 1] : 0;
  await db.query(`UPDATE pizza_email_outbox SET status=$2,attempts=$3,last_error=$4,
      sent_at=CASE WHEN $2='sent' THEN now() ELSE NULL END,next_attempt=now()+$5*interval '1 second'
      WHERE id=$1 AND (status='queued' OR $2='sent')`, [row.id, state, attempts, error, delay]);
}

export async function drainEmails(pool, key, send = fetch) {
  const claimed = await pool.query(`WITH batch AS (
    SELECT id FROM pizza_email_outbox WHERE status='queued' AND next_attempt<=now()
    ORDER BY created_at LIMIT 8 FOR UPDATE SKIP LOCKED
  )
  UPDATE pizza_email_outbox AS outbox SET next_attempt=now()+interval '2 minutes'
  FROM batch WHERE outbox.id=batch.id RETURNING outbox.*`);
  await Promise.all(claimed.rows.map((row) => deliver(pool, row, key, send)));
  return claimed.rows.length;
}
