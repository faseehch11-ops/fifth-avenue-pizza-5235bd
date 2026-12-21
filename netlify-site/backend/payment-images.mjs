import { createHash, randomUUID } from "node:crypto";
import { sessionToken, sessionValid } from "./auth.mjs";
import { one } from "./db.mjs";
import { check, requestId } from "./validation.mjs";

const MAX_IMAGE_BYTES = 1024 * 1024;
const pngHeader = Buffer.from("89504e470d0a1a0a", "hex");
const pngEnd = Buffer.from("49454e44ae426082", "hex");
const jpegHeader = Buffer.from([255, 216, 255]);
const jpegEnd = Buffer.from([255, 217]);

export async function uploadPaymentImage(db, request) {
  check(request.headers.get("Content-Type") === "application/octet-stream", "Choose a JPG or PNG payment image.", 415);
  check(Number(request.headers.get("Content-Length")) <= MAX_IMAGE_BYTES, "Choose a JPG or PNG up to 1 MB.", 413);
  const contents = Buffer.from(await request.arrayBuffer());
  check(contents.length && contents.length <= MAX_IMAGE_BYTES, "Choose a JPG or PNG up to 1 MB.", 413);
  let type;
  if (contents.subarray(0, 8).equals(pngHeader) && contents.subarray(-8).equals(pngEnd)) type = "image/png";
  else if (contents.subarray(0, 3).equals(jpegHeader) && contents.subarray(-2).equals(jpegEnd)) type = "image/jpeg";
  check(type, "Choose a valid JPG or PNG payment image.", 415);
  const digest = createHash("sha256").update(contents).digest("hex");
  return one(db, `INSERT INTO pizza_payment_images(id,digest,media_type,contents) VALUES ($1,$2,$3,$4)
    ON CONFLICT(digest) DO UPDATE SET digest=excluded.digest RETURNING id`, [randomUUID(), digest, type, contents]);
}

export async function paymentImage(db, request, id) {
  const imageId = requestId(id);
  const publicImage = await one(db, `SELECT EXISTS (
      SELECT 1 FROM pizza_store, jsonb_array_elements(config->'payments') AS method
      WHERE method->>'imageId'=$1 AND method->>'enabled'='true'
    ) OR EXISTS (
      SELECT 1 FROM pizza_orders WHERE status='pending_payment' AND details->'payment'->>'imageId'=$1
    ) AS allowed`, [imageId]);
  check(publicImage.allowed || await sessionValid(db, sessionToken(request)), "Payment image unavailable.", 404);
  const data = await one(db, "SELECT media_type,contents FROM pizza_payment_images WHERE id=$1", [imageId]);
  check(data, "Payment image unavailable.", 404);
  return new Response(data.contents, { headers: {
    "Content-Type": data.media_type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin", "Content-Security-Policy": "sandbox; default-src 'none'",
  } });
}
