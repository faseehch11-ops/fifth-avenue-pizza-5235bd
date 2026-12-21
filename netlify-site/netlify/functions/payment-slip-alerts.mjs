import { database } from "../../backend/db.mjs";
import { drainEmails } from "../../backend/notifications.mjs";

export const config = { schedule: "* * * * *" };
export default async () => {
  await drainEmails(await database(), process.env.PIZZA_RESEND_API_KEY);
  return new Response(null, { status: 204 });
};
