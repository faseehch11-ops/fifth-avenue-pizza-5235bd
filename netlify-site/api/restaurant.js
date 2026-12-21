import { waitUntil } from "@vercel/functions";
import { handler } from "../backend/api.mjs";
import { database } from "../backend/db.mjs";
import { drainEmails } from "../backend/notifications.mjs";

function routedRequest(request) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/restaurant") return request;
  const route = url.searchParams.get("__pizzaRoute");
  if (!route || !/^[a-zA-Z0-9-]+(?:\/[a-zA-Z0-9-]+)*$/.test(route)) return request;
  url.searchParams.delete("__pizzaRoute");
  url.pathname = route === "menu" ? "/menu.json" : "/api/" + route;
  return new Request(url, {
    method: request.method, headers: request.headers, body: request.body,
    ...(request.body ? { duplex: "half" } : {}),
  });
}

export function createVercelHandler(getDatabase, env = process.env, defer = waitUntil) {
  const api = handler(getDatabase, env);
  return async (incoming) => {
    const request = routedRequest(incoming);
    const response = await api(request);
    const path = new URL(request.url).pathname;
    if (response.ok && request.method === "POST" && env.PIZZA_RESEND_API_KEY &&
        ["/api/payment-slip", "/api/admin/notifications/test"].includes(path)) {
      defer(getDatabase().then((pool) => drainEmails(pool, env.PIZZA_RESEND_API_KEY)).catch((error) => {
        console.error("Payment email queue could not be processed", { type: error.name, code: error.code });
      }));
    }
    return response;
  };
}

export default { fetch: createVercelHandler(database) };
