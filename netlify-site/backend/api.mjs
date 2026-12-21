import { rotatePassword, sessionCookie, sessionToken, sessionValid, signIn, signOut } from "./auth.mjs";
import { transaction } from "./db.mjs";
import { emailSettings, enqueueEmail, updateEmailSettings } from "./notifications.mjs";
import { paymentImage, uploadPaymentImage } from "./payment-images.mjs";
import { adminOrders, getConfig, MAX_SLIP_BYTES, orderStatus, saveConfig, saveOrder, saveSlip,
  slipDownload, updateStatus } from "./orders.mjs";
import { check, object, RequestError } from "./validation.mjs";

function json(data, status = 200, cookie) {
  const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff" };
  if (cookie) headers["Set-Cookie"] = cookie;
  return new Response(JSON.stringify(data), { status, headers });
}

async function readJson(request) {
  check(request.headers.get("Content-Type")?.split(";")[0] === "application/json",
    "Send an application/json request.", 415);
  const raw = await request.text();
  check(Buffer.byteLength(raw) <= 300000, "The request is too large.", 413);
  let data;
  try { data = JSON.parse(raw); } catch { throw new RequestError("Invalid JSON submission."); }
  return object(data);
}

async function publicRoute(db, request, path) {
  if (path === "/menu.json" && request.method === "GET") {
    const catalog = await getConfig(db);
    return json({
      ...catalog, items: catalog.items.filter((item) => item.available !== false),
      payments: catalog.payments.filter((payment) => payment.enabled),
    });
  }
  if (request.method === "GET") {
    const match = path.match(/^\/api\/payment-images\/([0-9a-f-]{36})$/);
    if (match) return paymentImage(db, request, match[1]);
  }
  if (request.method !== "POST") return;
  if (path === "/api/orders") return json(await saveOrder(db, await readJson(request)), 201);
  if (path === "/api/order-status") return json(await orderStatus(db, await readJson(request)));
  if (path === "/api/payment-slip") {
    check(request.headers.get("Content-Type") === "application/octet-stream", "Choose a payment slip to upload.", 415);
    check(Number(request.headers.get("Content-Length")) <= MAX_SLIP_BYTES, "Upload a slip that is 4 MB or smaller.", 413);
    const credentials = { reference: request.headers.get("X-Order-Reference"),
      requestId: request.headers.get("X-Order-Request-Id") };
    return json(await saveSlip(db, credentials, await request.arrayBuffer()));
  }
}

async function adminRoute(db, request, url, env) {
  const path = url.pathname.slice("/api/admin/".length).replace(/\/$/, "");
  const writing = request.method === "POST";
  check(writing || request.method === "GET", "Method unavailable.", 405);
  const token = sessionToken(request);
  const bootstrap = env.PIZZA_ADMIN_PASSWORD;
  const emailKey = env.PIZZA_RESEND_API_KEY;
  if (writing) {
    check(request.headers.get("X-Pizza-Admin") === "1", "Open the dashboard to make changes.", 403);
  }
  if (writing && path === "login") {
    const body = await readJson(request);
    const token = await signIn(db, body.password, bootstrap);
    return json({ ok: true }, 200, sessionCookie(request, token));
  }

  check(await sessionValid(db, token), "Sign in to continue.", 401);
  if (writing && path === "payment-images") return json(await uploadPaymentImage(db, request), 201);
  if (!writing) {
    if (path === "config") return json(await getConfig(db));
    if (path === "orders") return json(await adminOrders(db, url.searchParams));
    if (path === "notifications") return json(await emailSettings(db, emailKey));
    const match = path.match(/^orders\/(FAP-[0-9A-F]{12})\/payment-slip$/);
    if (match) return slipDownload(db, match[1], url.searchParams.has("download"));
  } else {
    const body = await readJson(request);
    if (path === "logout") {
      await signOut(db, token);
      return json({ ok: true }, 200, sessionCookie(request));
    }
    if (path === "password") {
      const newToken = await rotatePassword(db, token, body, bootstrap);
      return json({ ok: true }, 200, sessionCookie(request, newToken));
    }
    if (path.startsWith("config/")) return json(await saveConfig(db, path.slice(7), body));
    if (path === "notifications") return json(await updateEmailSettings(db, body, emailKey));
    if (path === "notifications/test") {
      await transaction(db, (client) => enqueueEmail(client));
      return json({ ok: true }, 202);
    }
    const match = path.match(/^orders\/(FAP-[0-9A-F]{12})$/);
    if (match) {
      await updateStatus(db, match[1], body);
      return json({ ok: true });
    }
  }
  return json({ error: "Page unavailable." }, 404);
}

export function handler(getDatabase, env = process.env) {
  return async (request) => {
    try {
      const url = new URL(request.url);
      const db = await getDatabase();
      if (url.pathname.startsWith("/api/admin/")) return await adminRoute(db, request, url, env);
      return await publicRoute(db, request, url.pathname) ?? json({ error: "Page unavailable." }, 404);
    } catch (error) {
      if (error instanceof RequestError) return json({ error: error.message }, error.status);
      console.error("Pizza API request failed", { type: error.name, code: error.code });
      return json({ error: "Store data is temporarily unavailable. Try again." }, 503);
    }
  };
}
