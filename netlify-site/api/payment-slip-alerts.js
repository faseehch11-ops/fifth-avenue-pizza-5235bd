import { createHash, timingSafeEqual } from "node:crypto";
import { database } from "../backend/db.mjs";
import { drainEmails } from "../backend/notifications.mjs";

const hash = (value) => createHash("sha256").update(value).digest();

export default {
  async fetch(request) {
    if (request.method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET" } });
    const secret = process.env.CRON_SECRET;
    const supplied = request.headers.get("authorization") || "";
    if (!secret || !timingSafeEqual(hash(supplied), hash("Bearer " + secret))) {
      return new Response(null, { status: 401 });
    }
    const key = process.env.PIZZA_RESEND_API_KEY;
    if (key) await drainEmails(await database(), key);
    return new Response(null, { status: 204 });
  },
};
