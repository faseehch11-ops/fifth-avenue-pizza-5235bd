import { createHash, randomBytes } from "node:crypto";
import { one, transaction } from "./db.mjs";
import { enqueueEmail } from "./notifications.mjs";
import { check, edit, pattern, referencePattern, requestId, validateOrder } from "./validation.mjs";

export const MAX_SLIP_BYTES = 4 * 1024 * 1024;
const transitions = {
  pending_payment: ["payment_verified", "cancelled"], payment_verified: ["preparing", "ready", "cancelled"],
  preparing: ["ready", "cancelled"], ready: ["completed", "cancelled"], completed: [], cancelled: [],
};

export async function getConfig(db, lock = false) {
  const row = await one(db, "SELECT revision,config FROM pizza_store WHERE id=1" + (lock ? " FOR SHARE" : ""));
  return { ...row.config, revision: row.revision };
}

export async function saveConfig(db, section, payload) {
  const changes = edit(section, payload.data);
  check(Number.isInteger(payload.revision), "Reload the store settings before saving.");
  if (changes.payments) {
    const imageIds = [...new Set(changes.payments.map((payment) => payment.imageId).filter(Boolean))];
    if (imageIds.length) {
      const result = await db.query("SELECT id FROM pizza_payment_images WHERE id = ANY($1::uuid[])", [imageIds]);
      check(result.rows.length === imageIds.length, "A payment image is missing. Upload it again.");
    }
  }
  const row = await one(db, `UPDATE pizza_store SET config=config || $2::jsonb, revision=revision+1
    WHERE id=1 AND revision=$1 RETURNING config,revision`, [payload.revision, changes]);
  check(row, "Settings changed in another session. Reload before saving again.", 409);
  return { ...row.config, revision: row.revision };
}

async function receipt(db, row) {
  const slip = await one(db, "SELECT uploaded_at FROM pizza_slips WHERE reference=$1", [row.reference]);
  return { reference: row.reference, status: row.status, total: row.details.total,
    payment: row.details.payment, slipUploadedAt: slip?.uploaded_at ?? null };
}

export async function saveOrder(pool, payload) {
  const id = requestId(payload.requestId);
  const submission = createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  return transaction(pool, async (db) => {
    let order = await one(db, "SELECT * FROM pizza_orders WHERE request_id=$1", [id]);
    if (!order) {
      const details = validateOrder(payload, await getConfig(db, true));
      const reference = "FAP-" + randomBytes(6).toString("hex").toUpperCase();
      order = await one(db, `INSERT INTO pizza_orders(reference,request_id,details,submission)
        VALUES ($1,$2,$3,$4) ON CONFLICT(request_id) DO NOTHING RETURNING *`, [reference, id, details, submission]);
      order ||= await one(db, "SELECT * FROM pizza_orders WHERE request_id=$1", [id]);
    }
    check(order.submission === submission, "This submission has already been used for an order.", 409);
    return receipt(db, order);
  });
}

async function customerOrder(db, credentials, lock = false) {
  const reference = pattern(credentials.reference, "order reference", referencePattern);
  const row = await one(db, "SELECT * FROM pizza_orders WHERE reference=$1 AND request_id=$2" + (lock ? " FOR UPDATE" : ""),
    [reference, requestId(credentials.requestId)]);
  check(row, "Order unavailable.", 404);
  return row;
}

export async function orderStatus(db, credentials) {
  return receipt(db, await customerOrder(db, credentials));
}

function mediaType(data) {
  if (data.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) &&
      data.subarray(-8).equals(Buffer.from("49454e44ae426082", "hex"))) return "image/png";
  if (data.subarray(0, 3).equals(Buffer.from([255, 216, 255])) &&
      data.subarray(-2).equals(Buffer.from([255, 217]))) return "image/jpeg";
  if (data.subarray(0, 5).toString() === "%PDF-" && data.subarray(-128).toString().trimEnd().endsWith("%%EOF")) {
    return "application/pdf";
  }
  check(false, "Choose a JPG, PNG, or PDF payment slip.");
}

export async function saveSlip(pool, credentials, body) {
  const contents = Buffer.from(body);
  check(contents.length > 0 && contents.length <= MAX_SLIP_BYTES, "Upload a payment slip that is 4 MB or smaller.", 413);
  const type = mediaType(contents);
  return transaction(pool, async (db) => {
    const row = await customerOrder(db, credentials, true);
    check(row.status === "pending_payment", "This order can no longer accept a payment slip.", 409);
    const saved = await one(db, `INSERT INTO pizza_slips(reference,media_type,uploaded_at,contents)
      VALUES ($1,$2,to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),$3)
      ON CONFLICT(reference) DO UPDATE SET contents=excluded.contents,media_type=excluded.media_type,
        uploaded_at=excluded.uploaded_at WHERE pizza_slips.contents != excluded.contents RETURNING reference`,
    [row.reference, type, contents]);
    if (saved) await enqueueEmail(db, row.reference);
    return receipt(db, row);
  });
}

export async function adminOrders(db, params) {
  const status = params.get("status") || "";
  const search = (params.get("q") || "").trim().slice(0, 100);
  const page = Math.max(1, Math.min(10000, Number.parseInt(params.get("page"), 10) || 1));
  const criteria = `WHERE ($1='' OR o.status=$1) AND ($2='' OR strpos(lower(o.reference),lower($2))>0
    OR strpos(lower(o.details->>'customer'),lower($2))>0)`;
  const count = await one(db, `SELECT count(*)::int AS count FROM pizza_orders o ${criteria}`, [status, search]);
  const { rows } = await db.query(`SELECT o.reference,o.created_at,o.status,o.details,s.media_type,s.uploaded_at
    FROM pizza_orders o LEFT JOIN pizza_slips s USING(reference) ${criteria}
    ORDER BY o.created_at DESC,o.reference LIMIT 20 OFFSET $3`, [status, search, (page - 1) * 20]);
  const counts = await db.query("SELECT status,count(*)::int AS count FROM pizza_orders GROUP BY status");
  return {
    orders: rows.map((row) => ({
      ...row.details, reference: row.reference, status: row.status, created_at: row.created_at,
      slipRequired: true, paymentSlip: row.uploaded_at ? { uploadedAt: row.uploaded_at, mediaType: row.media_type } : null,
      nextStatuses: transitions[row.status].filter((status) => status !== "payment_verified" || row.uploaded_at),
    })),
    summary: Object.fromEntries(counts.rows.map(({ status, count }) => [status, count])), count: count.count, page,
  };
}

export async function updateStatus(pool, reference, payload) {
  check(Object.hasOwn(transitions, payload.current) && transitions[payload.current].includes(payload.status),
    "Choose an available order status.");
  await transaction(pool, async (db) => {
    const row = await one(db, "SELECT status FROM pizza_orders WHERE reference=$1 FOR UPDATE", [reference]);
    check(row?.status === payload.current, "This order changed. Refresh and try again.", 409);
    if (payload.status === "payment_verified") {
      const slip = await one(db, "SELECT uploaded_at FROM pizza_slips WHERE reference=$1", [reference]);
      check(slip, "The customer must upload a payment slip before you verify payment.");
      check(slip.uploaded_at === payload.slipUploadedAt, "The payment slip changed. Refresh and review the latest upload.", 409);
    }
    await db.query("UPDATE pizza_orders SET status=$2 WHERE reference=$1", [reference, payload.status]);
  });
}

export async function slipDownload(db, reference, download) {
  const slip = await one(db, "SELECT media_type,contents FROM pizza_slips WHERE reference=$1", [reference]);
  check(slip, "No payment slip was uploaded.", 404);
  const type = slip.media_type;
  const extension = { "image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf" }[type];
  const disposition = download || extension === "pdf" ? "attachment" : "inline";
  return new Response(slip.contents, {
    headers: {
      "Content-Type": type, "Content-Disposition": `${disposition}; filename="${reference}-payment-slip.${extension}"`,
      "Cache-Control": "private, no-store", "Cross-Origin-Resource-Policy": "same-origin",
      "Content-Security-Policy": "sandbox; default-src 'none'", "X-Content-Type-Options": "nosniff",
    },
  });
}
