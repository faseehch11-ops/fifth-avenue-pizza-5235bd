import { handler } from "../../backend/api.mjs";
import { database } from "../../backend/db.mjs";

export const config = { path: ["/api/*", "/menu.json"] };
export default handler(database);
