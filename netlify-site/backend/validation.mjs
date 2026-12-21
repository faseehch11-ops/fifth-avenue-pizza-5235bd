export class RequestError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function check(valid, message, status) {
  if (!valid) throw new RequestError(message, status);
}
export function object(value) {
  check(value !== null && typeof value === "object" && !Array.isArray(value), "Invalid submission.");
  return value;
}
export function text(value, name, max, optional = false) {
  check(typeof value === "string", `Enter a valid ${name}.`);
  const clean = value.trim();
  check((optional || clean) && clean.length <= max && !clean.includes("\0"), `Enter a valid ${name}.`);
  return clean;
}
export function pattern(value, name, regex) {
  check(typeof value === "string" && regex.test(value), `Enter a valid ${name}.`);
  return value;
}
export function integer(value, name, min, max) {
  check(Number.isInteger(value) && value >= min && value <= max, `Enter a valid ${name}.`);
  return value;
}
export function bool(value, name) {
  check(typeof value === "boolean", `Enter a valid ${name} setting.`);
  return value;
}
function list(value, name, min, max) {
  check(Array.isArray(value) && value.length >= min && value.length <= max, `Enter valid ${name}.`);
  return value;
}
export function httpsUrl(value, name, optional = false) {
  const clean = text(value, name, 600, optional);
  if (!clean) return "";
  let parsed;
  try { parsed = new URL(clean); } catch { /* Report the field error below. */ }
  check(parsed?.protocol === "https:" && parsed.hostname.includes(".") &&
    !parsed.username && !parsed.password && !/[\s\\\p{Cc}]/u.test(clean), `Use an HTTPS URL for ${name}.`);
  return parsed.href;
}
function unique(values, name) {
  check(new Set(values).size === values.length, `Each ${name} must be unique.`);
}
const identifier = (value) => pattern(value, "identifier", /^[a-z0-9-]{1,50}$/);
const zip = (value) => pattern(value, "ZIP code", /^\d{5}$/);
const photos = ["", "pepperoni", "margherita", "hot-honey", "calzone", "wings", "salad"];
const tags = ["Vegetarian", "Spicy"];

function menu(data) {
  object(data);
  const categories = list(data.categories, "categories", 1, 30).map((entry) => {
    const [id, label] = list(entry, "category", 2, 2);
    return [identifier(id), text(label, "category name", 60)];
  });
  const keys = categories.map(([id]) => id);
  unique(keys, "category ID");
  unique(categories.map(([, label]) => label.toLowerCase()), "category name");
  const items = list(data.items, "menu items", 0, 250).map((item) => {
    object(item);
    const sizes = list(item.sizes, "sizes", 1, 12).map((entry) => {
      const [label, price] = list(entry, "size", 2, 2);
      return [text(label, "size label", 40), integer(price, "price", 0, 100000)];
    });
    unique(sizes.map(([label]) => label.toLowerCase()), "size label");
    const image = item.image ?? "";
    const dietary = list(item.tags ?? [], "dietary tags", 0, tags.length);
    check(keys.includes(item.category) && photos.includes(image) && dietary.every((tag) => tags.includes(tag)),
      "Choose an existing category, photo, and dietary tags.");
    return {
      id: identifier(item.id), name: text(item.name, "menu item name", 100),
      description: text(item.description, "description", 500, true), category: item.category, image,
      tags: [...new Set(dietary)], sizes, available: bool(item.available ?? true, "availability"),
      specialty: bool(item.specialty ?? false, "specialty pizza"),
    };
  });
  unique(items.map((item) => item.id), "menu item ID");
  return { categories, items };
}

function payments(data) {
  const entries = list(data, "payment methods", 0, 12).map((payment) => {
    object(payment);
    const name = text(payment.name, "payment name", 65);
    const kind = payment.kind ?? "hosted";
    check(kind === "hosted" || kind === "manual", "Choose a valid payment type.");
    const enabled = bool(payment.enabled, "payment availability");
    const url = httpsUrl(payment.url ?? "", "payment link", kind === "manual");
    const handle = kind === "manual" ? text(payment.handle ?? "", "receiving handle", 100, true) : "";
    const instructions = kind === "manual" ? text(payment.instructions ?? "", "payment instructions", 600, true) : "";
    const imageId = kind === "manual" && payment.imageId ? requestId(payment.imageId) : "";
    check(kind !== "manual" || !enabled || handle || imageId || url,
      "Add a receiving handle, payment image, or payment link before enabling this method.");
    return {
      id: identifier(payment.id), name, kind, url, handle, instructions, imageId,
      options: text(payment.options ?? "", "payment options", 180, true),
      usernameLabel: text(payment.usernameLabel ?? "", "username label", 65, true),
      enabled,
    };
  });
  unique(entries.map((entry) => entry.id), "payment method ID");
  unique(entries.map((entry) => entry.name.toLowerCase()), "payment method name");
  return { payments: entries };
}

function restaurant(data) {
  object(data);
  const phone = text(data.phone ?? "", "phone number", 32, true);
  check(!phone || (/^[+0-9(). -]+$/.test(phone) && /^\d{10,15}$/.test(phone.replace(/\D/g, ""))),
    "Enter a restaurant phone number with an area code.");
  const restaurant = {
    street: text(data.street, "street address", 150), city: text(data.city, "city", 70),
    state: pattern(data.state, "two-letter state", /^[A-Z]{2}$/), zip: zip(data.zip),
    phone, showReviews: bool(data.showReviews, "display reviews"),
  };
  for (const key of ["weekdayOpen", "weekdayClose", "weekendOpen", "weekendClose"]) {
    restaurant[key] = pattern(data[key], "hours", /^(?:[01]\d|2[0-3]):[0-5]\d$/);
  }
  for (const key of ["doorDash", "uberEats", "grubhub"]) restaurant[key] = httpsUrl(data[key] ?? "", key, true);
  return { restaurant };
}

function settings(data) {
  object(data);
  const promoCode = text(data.promoCode, "promo code", 32, true).toUpperCase();
  check(!(data.promoEnabled || promoCode) || /^[A-Z0-9-]{2,32}$/.test(promoCode),
    "Use 2–32 letters, numbers, or hyphens for the promo code.");
  const settings = {
    promoCode, promoTitle: text(data.promoTitle, "promo title", 90),
    promoText: text(data.promoText, "promo description", 250), deliveryZip: zip(data.deliveryZip),
    deliveryFee: integer(data.deliveryFee, "delivery fee", 0, 50000),
    taxBasisPoints: integer(data.taxBasisPoints, "tax rate", 0, 2500),
    pickupEstimate: text(data.pickupEstimate, "pickup estimate", 45),
    deliveryEstimate: text(data.deliveryEstimate, "delivery estimate", 45),
  };
  for (const key of ["orderingEnabled", "pickupEnabled", "deliveryEnabled", "promoEnabled"]) {
    settings[key] = bool(data[key], key);
  }
  return { settings };
}

const editors = { menu, payments, restaurant, settings };
export function edit(section, data) {
  check(Object.hasOwn(editors, section), "Unknown settings section.");
  return editors[section](data);
}

const gifts = { knots: "Free garlic knots", cheese: "Free 10″ cheese pizza" };
export const requestId = (value) => pattern(value, "order request ID",
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i).toLowerCase();
export const referencePattern = /^FAP-[0-9A-F]{12}$/;
export function validateOrder(payload, config) {
  const { settings, restaurant } = config;
  check(payload.revision === config.revision, "The menu or ordering settings changed. Reload and review your order.");
  check(settings.orderingEnabled, "Online ordering is currently paused.");
  const items = new Map(config.items.filter((item) => item.available !== false).map((item) => [item.id, item]));
  const seen = new Set();
  let eligible = false;
  const lines = list(payload.items, "order items", 1, 50).map((line) => {
    object(line);
    const item = items.get(line.id);
    check(item && Number.isInteger(line.size) && item.sizes[line.size], "An item or size is unavailable.");
    const quantity = integer(line.quantity, "quantity", 1, 30);
    const key = `${item.id}:${line.size}`;
    check(!seen.has(key), "A menu item appears twice.");
    seen.add(key);
    const [size, price] = item.sizes[line.size];
    eligible ||= item.specialty && ["14″", "18″ NY XL"].includes(size);
    return { id: item.id, name: item.name, size, price, quantity };
  });
  const { fulfillment, promo = "", gift = "" } = payload;
  check((fulfillment === "pickup" || fulfillment === "delivery") && settings[fulfillment + "Enabled"],
    "Choose an available order type.");
  check(!(promo || gift) || (settings.promoEnabled && promo === settings.promoCode &&
    eligible && typeof gift === "string" && Object.hasOwn(gifts, gift)),
  "This offer requires a 14″ or 18″ specialty pizza and a selected gift.");
  let address = "";
  if (fulfillment === "delivery") {
    check(payload.zip === settings.deliveryZip, `Local delivery is available in ZIP code ${settings.deliveryZip}.`);
    address = `${text(payload.address, "street address", 200)}, ${restaurant.city}, ${restaurant.state} ${payload.zip}`;
  }
  const phone = text(payload.phone, "phone number", 32);
  check(/^\d{10,15}$/.test(phone.replace(/\D/g, "")), "Enter a phone number with an area code.");
  const payment = config.payments.find((entry) => entry.enabled && entry.id === payload.paymentId);
  check(payment, "Choose an available payment method.");
  const username = payment.usernameLabel ? text(payload.username, payment.usernameLabel, 80) : "";
  const subtotal = lines.reduce((total, item) => total + item.price * item.quantity, 0);
  const delivery = fulfillment === "delivery" ? settings.deliveryFee : 0;
  const tax = Math.round((subtotal + delivery) * settings.taxBasisPoints / 10000);
  const total = subtotal + tax + delivery;
  check(payload.total === total, "The menu price changed. Refresh the page and review your total.");
  return { items: lines, fulfillment, address, customer: text(payload.customer, "name", 100), phone,
    username, payment, promo, gift: gift ? gifts[gift] : "", subtotal, delivery, tax, total };
}
