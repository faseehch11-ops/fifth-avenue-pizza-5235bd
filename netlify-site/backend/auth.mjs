import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { one, transaction } from "./db.mjs";
import { check } from "./validation.mjs";

const derive = promisify(scrypt);
const digest = (value) => createHash("sha256").update(value).digest();
const tokenHash = (token) => digest(token).toString("hex");

export function sessionToken(request) {
  return request.headers.get("cookie")?.match(/(?:^|;\s*)pizza_admin=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1] || "";
}

export function sessionCookie(request, token = "") {
  const url = new URL(request.url);
  const local = url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  return `pizza_admin=${token}; Path=/; Max-Age=${token ? 28800 : 0}; HttpOnly; SameSite=Strict${local ? "" : "; Secure"}`;
}

export async function sessionValid(db, token) {
  return Boolean(token && await one(db, "SELECT 1 FROM pizza_sessions WHERE token_hash=$1 AND expires_at>now()", [tokenHash(token)]));
}

async function issueSession(db) {
  const token = randomBytes(32).toString("base64url");
  await db.query("DELETE FROM pizza_sessions WHERE expires_at<=now()");
  await db.query("INSERT INTO pizza_sessions VALUES ($1,now()+interval '8 hours')", [tokenHash(token)]);
  return token;
}

async function matches(password, stored, bootstrap) {
  if (typeof password !== "string" || password.length < 12 || password.length > 200) return false;
  if (!stored) {
    return typeof bootstrap === "string" && bootstrap.length >= 12 && timingSafeEqual(digest(password), digest(bootstrap));
  }
  const [salt, hash] = stored.split(":");
  const actual = await derive(password, Buffer.from(salt, "hex"), 64);
  return timingSafeEqual(actual, Buffer.from(hash, "hex"));
}

export async function signIn(pool, password, bootstrap) {
  const result = await transaction(pool, async (db) => {
    const row = await one(db, "SELECT password_hash FROM pizza_auth WHERE id=1 FOR UPDATE");
    await db.query("DELETE FROM pizza_login_attempts WHERE attempted_at < now()-interval '5 minutes'");
    const attempts = await one(db, "SELECT count(*)::int AS count FROM pizza_login_attempts");
    if (attempts.count >= 12) return { limited: true };
    if (!await matches(password, row.password_hash, bootstrap)) {
      await db.query("INSERT INTO pizza_login_attempts DEFAULT VALUES");
      return {};
    }
    await db.query("DELETE FROM pizza_login_attempts");
    return { token: await issueSession(db) };
  });
  check(!result.limited, "Too many sign-in attempts. Try again in five minutes.", 429);
  check(result.token, "Incorrect admin password. Check the server’s initial password setting if this is a new installation.", 401);
  return result.token;
}

export async function rotatePassword(pool, token, payload, bootstrap) {
  check(typeof payload.password === "string" && payload.password.length >= 12 && payload.password.length <= 200,
    "Use a password with 12–200 characters.");
  return transaction(pool, async (db) => {
    const row = await one(db, "SELECT password_hash FROM pizza_auth WHERE id=1 FOR UPDATE");
    check(await sessionValid(db, token) && await matches(payload.current, row.password_hash, bootstrap),
      "The current password is incorrect.");
    const salt = randomBytes(16);
    const hash = await derive(payload.password, salt, 64);
    await db.query("UPDATE pizza_auth SET password_hash=$1 WHERE id=1", [`${salt.toString("hex")}:${hash.toString("hex")}`]);
    await db.query("DELETE FROM pizza_sessions");
    return issueSession(db);
  });
}

export function signOut(db, token) {
  return db.query("DELETE FROM pizza_sessions WHERE token_hash=$1", [tokenHash(token)]);
}
