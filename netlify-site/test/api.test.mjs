import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { handler } from "../backend/api.mjs";
import { initialize } from "../backend/db.mjs";
import { drainEmails } from "../backend/notifications.mjs";
import { createVercelHandler } from "../api/restaurant.js";

const secret = "integration-testing-admin";
const headers = { "Content-Type": "application/json", "X-Pizza-Admin": "1" };
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN1sAAAAASUVORK5CYII=", "base64");
const pdf = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n");

test("Netlify API handles checkout, protected receipts, admin settings, email retries, and verification", async (t) => {
  const pg = new PGlite();
  t.after(() => pg.close());
  const pool = { query: pg.query.bind(pg), connect: async () => ({ query: pg.query.bind(pg), release() {} }) };
  await initialize(pool);
  await initialize(pool);
  const api = handler(async () => pool, { PIZZA_ADMIN_PASSWORD: secret, PIZZA_RESEND_API_KEY: "re_test_key" });
  function get(path, cookie = "") {
    return api(new Request("https://pizza.example" + path, { headers: { cookie } }));
  }
  function post(path, body, cookie = "") {
    return api(new Request("https://pizza.example" + path, {
      method: "POST", headers: { ...headers, cookie }, body: JSON.stringify(body),
    }));
  }

  const publicMenu = await (await get("/menu.json")).json();
  assert.equal(publicMenu.payments[0].name, "P Pay");
  assert.equal(publicMenu.items.length, 16);
  const vercel = createVercelHandler(async () => pool, { PIZZA_ADMIN_PASSWORD: secret });
  const rewrittenMenu = await vercel(new Request("https://pizza.example/api/restaurant?__pizzaRoute=menu"));
  assert.equal(rewrittenMenu.status, 200);
  assert.equal((await rewrittenMenu.json()).items.length, 16);
  const rewrittenLogin = await vercel(new Request("https://pizza.example/api/restaurant?__pizzaRoute=admin/login", {
    method: "POST", headers, body: JSON.stringify({ password: secret }),
  }));
  assert.equal(rewrittenLogin.status, 200);
  const rewrittenCookie = rewrittenLogin.headers.get("set-cookie").split(";")[0];
  const rewrittenOrders = await vercel(new Request("https://pizza.example/api/restaurant?__pizzaRoute=admin/orders&page=2", {
    headers: { cookie: rewrittenCookie },
  }));
  assert.equal(rewrittenOrders.status, 200);
  assert.equal((await rewrittenOrders.json()).page, 2);
  assert.equal((await get("/api/admin/notifications")).status, 401);
  assert.equal((await post("/api/admin/login", { password: "wrong-password" })).status, 401);
  const login = await post("/api/admin/login", { password: secret });
  assert.equal(login.status, 200);
  const session = login.headers.get("set-cookie");
  assert.match(session, /HttpOnly; SameSite=Strict; Secure/);
  const cookie = session.split(";")[0];

  const settings = await post("/api/admin/notifications", {
    enabled: true, recipient: "admin@example.com", sender: "pizza@example.com", dashboardUrl: "https://pizza.example/admin",
  }, cookie);
  assert.equal(settings.status, 200);
  assert(!JSON.stringify(await settings.json()).includes("re_test_key"));

  const order = {
    items: [{ id: "fifth-avenue", size: 0, quantity: 1 }],
    revision: 0, requestId: randomUUID(), paymentId: "p-pay", username: "sample-payer",
    fulfillment: "pickup", customer: "Sample customer", phone: "7135550100", total: 1510,
  };
  assert.equal((await post("/api/orders", { ...order, total: 1 })).status, 400);
  const saved = await post("/api/orders", order);
  assert.equal(saved.status, 201);
  const receipt = await saved.json();
  assert.match(receipt.payment.url, /^https:\/\/check\.ppay\.club\//);
  assert.equal(receipt.total, 1510);
  assert.equal((await (await post("/api/orders", order)).json()).reference, receipt.reference);
  assert.equal((await post("/api/orders", { ...order, customer: "Changed" })).status, 409);
  const orderPath = "/api/admin/orders/" + receipt.reference;
  const verification = { current: "pending_payment", status: "payment_verified" };
  assert.equal((await get(orderPath + "/payment-slip")).status, 401);
  assert.equal((await post(orderPath, verification, cookie)).status, 400);
  function upload(contents, id = order.requestId) {
    return api(new Request("https://pizza.example/api/payment-slip", { method: "POST", body: contents,
      headers: { "Content-Type": "application/octet-stream", "X-Order-Reference": receipt.reference,
        "X-Order-Request-Id": id } }));
  }
  assert.equal((await upload(png, randomUUID())).status, 404);
  assert.equal((await upload(Buffer.alloc(4 * 1024 * 1024 + 1))).status, 413);
  assert.equal((await upload(Buffer.from("ordinary text file"))).status, 400);
  const firstSlip = await upload(png);
  assert.equal(firstSlip.status, 200);
  const first = (await firstSlip.json()).slipUploadedAt;
  assert.equal((await (await upload(png)).json()).slipUploadedAt, first);
  const preview = await get(orderPath + "/payment-slip", cookie);
  assert.equal(preview.headers.get("Content-Type"), "image/png");
  assert.deepEqual(Buffer.from(await preview.arrayBuffer()), png);
  const replacement = await upload(pdf);
  assert.equal(replacement.status, 200);
  const latest = (await replacement.json()).slipUploadedAt;
  assert.notEqual(latest, first);
  const download = await get(orderPath + "/payment-slip", cookie);
  assert.match(download.headers.get("Content-Disposition"), /^attachment;/);
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), pdf);
  assert.equal((await post(orderPath, { ...verification, slipUploadedAt: first }, cookie)).status, 409);
  assert.equal((await post(orderPath, { ...verification, slipUploadedAt: latest }, cookie)).status, 200);
  assert.equal((await upload(png)).status, 409);
  const status = await post("/api/order-status", { reference: receipt.reference, requestId: order.requestId });
  assert.equal((await status.json()).status, "payment_verified");
  const list = await (await get("/api/admin/orders?q=" + receipt.reference, cookie)).json();
  assert.equal(list.orders[0].paymentSlip.mediaType, "application/pdf");
  assert.equal(list.summary.payment_verified, 1);

  const mail = [];
  const send = async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    mail.push({ id: options.headers["Idempotency-Key"], data: JSON.parse(options.body) });
    return new Response(null, { status: mail.length === 1 ? 503 : 201 });
  };
  assert.equal(await drainEmails(pool, "re_test_key", send), 2);
  const queued = await pg.query("SELECT count(*)::int AS count FROM pizza_email_outbox WHERE status='queued'");
  assert.equal(queued.rows[0].count, 1);
  await pg.query("UPDATE pizza_email_outbox SET next_attempt=now() WHERE status='queued'");
  assert.equal(await drainEmails(pool, "re_test_key", send), 1);
  assert.equal(new Set(mail.map((entry) => entry.id)).size, 2);
  for (const { data } of mail) {
    assert.deepEqual(data.to, ["admin@example.com"]);
    assert(data.text.includes("?order=" + receipt.reference));
    assert(!data.text.includes(order.username) && !data.text.includes(order.phone));
  }

  const config = await (await get("/api/admin/config", cookie)).json();
  const changed = await post("/api/admin/config/payments", {
    revision: config.revision, data: [{ ...config.payments[0], url: "https://example.com/updated" }],
  }, cookie);
  assert.equal(changed.status, 200);
  assert.equal((await (await post("/api/order-status",
    { reference: receipt.reference, requestId: order.requestId })).json()).payment.url, receipt.payment.url);
  assert.equal((await post("/api/admin/config/payments", { revision: 0, data: [] }, cookie)).status, 409);

  function uploadPaymentImage(contents, auth = cookie) {
    return api(new Request("https://pizza.example/api/admin/payment-images", {
      method: "POST", headers: { "Content-Type": "application/octet-stream", "X-Pizza-Admin": "1", cookie: auth },
      body: contents,
    }));
  }
  assert.equal((await uploadPaymentImage(png, "")).status, 401);
  assert.equal((await uploadPaymentImage(pdf)).status, 415);
  const uploadResult = await uploadPaymentImage(png);
  assert.equal(uploadResult.status, 201);
  const { id: imageId } = await uploadResult.json();
  assert.equal((await (await uploadPaymentImage(png)).json()).id, imageId);
  const imagePath = "/api/payment-images/" + imageId;
  assert.equal((await get(imagePath)).status, 404);
  assert.equal((await get(imagePath, cookie)).status, 200);

  const updatedConfig = await changed.json();
  const chime = { id: "chime", name: "Chime", kind: "manual", url: "", handle: "$ExamplePizza",
    instructions: "Use Pay Anyone, then upload your payment slip.", imageId, enabled: true };
  const incomplete = await post("/api/admin/config/payments", {
    revision: updatedConfig.revision, data: [{ ...chime, imageId: "", handle: "" }],
  }, cookie);
  assert.equal(incomplete.status, 400);
  const enabled = await post("/api/admin/config/payments", {
    revision: updatedConfig.revision, data: [...updatedConfig.payments, chime],
  }, cookie);
  assert.equal(enabled.status, 200);
  const available = await (await get("/menu.json")).json();
  assert.equal(available.payments.find((method) => method.id === "chime").handle, chime.handle);
  const publishedImage = await get(imagePath);
  assert.equal(publishedImage.headers.get("Content-Type"), "image/png");
  assert.deepEqual(Buffer.from(await publishedImage.arrayBuffer()), png);

  const chimeOrder = { ...order, revision: available.revision, requestId: randomUUID(), paymentId: "chime", username: "" };
  const chimeOrderResponse = await post("/api/orders", chimeOrder);
  assert.equal(chimeOrderResponse.status, 201);
  const savedChime = await chimeOrderResponse.json();
  assert.equal(savedChime.payment.imageId, imageId);
  assert.equal(savedChime.payment.url, "");
  const disabled = await post("/api/admin/config/payments", {
    revision: available.revision, data: [...updatedConfig.payments, { ...chime, enabled: false }],
  }, cookie);
  assert.equal(disabled.status, 200);
  assert.equal((await (await get("/menu.json")).json()).payments.some((method) => method.id === "chime"), false);
  assert.equal((await get(imagePath)).status, 200);
  const chimeReceipt = await post("/api/order-status", { reference: savedChime.reference, requestId: chimeOrder.requestId });
  assert.equal((await chimeReceipt.json()).payment.handle, chime.handle);

  const rotated = await post("/api/admin/password", { current: secret, password: "new-demo-admin-password" }, cookie);
  assert.equal(rotated.status, 200);
  assert.equal((await get("/api/admin/config", cookie)).status, 401);
  assert.equal((await post("/api/admin/login", { password: secret })).status, 401);
  assert.equal((await post("/api/admin/login", { password: "new-demo-admin-password" })).status, 200);
});
