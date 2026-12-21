import { getDatabase } from "@netlify/database";
import { attachDatabasePool } from "@vercel/functions";
import menu from "../public/menu-fallback.json" with { type: "json" };
import extras from "./settings.json" with { type: "json" };

const defaults = { ...menu, ...extras, settings: { ...menu.settings, ...extras.settings } };
const schema = `
CREATE TABLE IF NOT EXISTS pizza_store (
  id integer PRIMARY KEY CHECK (id = 1),
  revision integer NOT NULL DEFAULT 0,
  config jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS pizza_orders (
  reference text PRIMARY KEY,
  request_id uuid UNIQUE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pending_payment',
  details jsonb NOT NULL,
  submission text NOT NULL
);
CREATE INDEX IF NOT EXISTS pizza_orders_created_idx ON pizza_orders (created_at DESC);
CREATE TABLE IF NOT EXISTS pizza_slips (
  reference text PRIMARY KEY REFERENCES pizza_orders ON DELETE CASCADE,
  media_type text NOT NULL,
  uploaded_at text NOT NULL,
  contents bytea NOT NULL
);
CREATE TABLE IF NOT EXISTS pizza_payment_images (
  id uuid PRIMARY KEY,
  digest text UNIQUE NOT NULL,
  media_type text NOT NULL,
  contents bytea NOT NULL
);
CREATE TABLE IF NOT EXISTS pizza_auth (
  id integer PRIMARY KEY CHECK (id = 1),
  password_hash text
);
CREATE TABLE IF NOT EXISTS pizza_sessions (
  token_hash text PRIMARY KEY,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS pizza_login_attempts (attempted_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS pizza_email_settings (
  id integer PRIMARY KEY CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT false,
  recipient text NOT NULL DEFAULT '',
  sender text NOT NULL DEFAULT '',
  dashboard_url text NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS pizza_email_outbox (
  id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  reference text,
  recipient text NOT NULL,
  sender text NOT NULL,
  dashboard_url text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  attempts integer NOT NULL DEFAULT 0,
  next_attempt timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  last_error text
);
CREATE INDEX IF NOT EXISTS pizza_email_outbox_due_idx ON pizza_email_outbox (status, next_attempt);
`;

export async function transaction(pool, work) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const value = await work(db);
    await db.query("COMMIT");
    return value;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}

export async function initialize(pool) {
  await transaction(pool, async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(897041)");
    for (const statement of schema.split(";").map((part) => part.trim()).filter(Boolean)) {
      await db.query(statement);
    }
    await db.query("INSERT INTO pizza_store (id, config) VALUES (1, $1) ON CONFLICT DO NOTHING", [defaults]);
    await db.query("INSERT INTO pizza_auth (id) VALUES (1) ON CONFLICT DO NOTHING");
    await db.query("INSERT INTO pizza_email_settings (id) VALUES (1) ON CONFLICT DO NOTHING");
  });
}

let connection;
export async function database() {
  if (!connection) {
    connection = (async () => {
      const vercel = process.env.VERCEL === "1";
      const connectionString = process.env.PIZZA_DATABASE_URL ||
        (vercel ? process.env.DATABASE_URL || process.env.POSTGRES_URL : undefined);
      const { pool } = getDatabase(connectionString ? { connectionString } : undefined);
      pool.on("error", () => console.error("Pizza database connection closed unexpectedly."));
      if (vercel) attachDatabasePool(pool);
      await initialize(pool);
      return pool;
    })().catch((error) => {
      connection = undefined;
      throw error;
    });
  }
  return connection;
}

export async function one(db, sql, parameters = []) {
  return (await db.query(sql, parameters)).rows[0];
}
