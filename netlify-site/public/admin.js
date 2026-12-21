const $ = (selector, parent = document) => parent.querySelector(selector);
const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char]));
const money = (cents) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
const date = (value) => new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Chicago" }).format(new Date(value));
const amount = (cents) => (cents / 100).toFixed(2);
const id = () => crypto.randomUUID();
const titles = { orders: "Orders", menu: "Menu", payments: "Payments", settings: "Ordering & Offers", restaurant: "Store Details", notifications: "Notifications", account: "Account" };
const statuses = { pending_payment: "Pending payment", payment_verified: "Payment verified", preparing: "Preparing", ready: "Ready", completed: "Completed", cancelled: "Cancelled" };
const statusAction = { payment_verified: "Verify payment", preparing: "Mark preparing", ready: "Mark ready", completed: "Mark completed", cancelled: "Cancel order" };
const photoNames = { pepperoni: "Pepperoni", margherita: "Margherita", "hot-honey": "Hot honey", calzone: "Calzone", wings: "Wings", salad: "Salad" };
const area = $("#section-content");
const dialog = $("#editor");
const editor = $("#editor-content");
const warning = '<p class="admin-error" role="alert" hidden></p>';
let config;
let orders;
const params = new URLSearchParams(window.location.search);
const sectionParam = params.get("section");
const orderParam = params.get("order");
let linkedOrder = /^FAP-[0-9A-F]{12}$/.test(orderParam) ? orderParam : "";
let current = !linkedOrder && Object.hasOwn(titles, sectionParam) ? sectionParam : "orders";
let filter = { status: "", q: linkedOrder, page: "1" };
let menuCategory = "";
let activeOrderRequest = 0;

function showError(element, message) {
  element.textContent = message;
  element.hidden = !message;
}

function notify(message) {
  showError($("#notice"), message);
}

function showLogin(message = "") {
  if (dialog.open) dialog.close();
  config = null;
  orders = null;
  $("#dashboard").hidden = true;
  area.replaceChildren();
  editor.replaceChildren();
  $("#initial-load").hidden = true;
  $("#login-screen").hidden = false;
  $("#login-form").reset();
  showError($("#login-error"), message);
  $("#login-form input").focus();
}

async function api(path, payload) {
  const options = payload === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json", "X-Pizza-Admin": "1" },
    body: JSON.stringify(payload),
  };
  const response = await fetch("/api/admin/" + path, options);
  const result = await response.json();
  if (response.status === 401 && path !== "login") showLogin("Sign in to continue.");
  if (!response.ok) throw new Error(result.error || "The request failed. Try again.");
  return result;
}

function field(label, name, value = "", type = "text", attributes = "") {
  return `<label>${escapeHtml(label)}<input name="${name}" type="${type}" value="${escapeHtml(value)}" ${attributes}></label>`;
}

function check(label, name, value) {
  return `<label class="admin-check"><input type="checkbox" name="${name}" ${value ? "checked" : ""}>${escapeHtml(label)}</label>`;
}

function select(label, name, options, value) {
  const entries = options.map(([key, text]) => `<option value="${escapeHtml(key)}" ${key === value ? "selected" : ""}>${escapeHtml(text)}</option>`);
  return `<label>${escapeHtml(label)}<select name="${name}" aria-label="${escapeHtml(label)}">${entries.join("")}</select></label>`;
}

function pill(status) {
  const style = status === "cancelled" ? "red" : status === "completed" ? "gray" : status === "pending_payment" ? "" : "green";
  return `<span class="admin-pill ${style}">${escapeHtml(statuses[status] || status)}</span>`;
}

function updateOrderingBadge() {
  $("#ordering-status").innerHTML = config.settings.orderingEnabled
    && (config.settings.pickupEnabled || config.settings.deliveryEnabled) && config.payments.some((method) => method.enabled)
    ? '<span class="admin-pill green">Accepting online orders</span>'
    : '<span class="admin-pill red">Online ordering paused</span>';
}

async function saveConfig(section, data, revision = config.revision) {
  config = await api("config/" + section, { revision, data });
  updateOrderingBadge();
}

async function withForm(form, action) {
  const submit = $('button[type="submit"]', form);
  const alert = $('[role="alert"]', form);
  if (submit.disabled) return;
  showError(alert, "");
  submit.disabled = true;
  try {
    await action(new FormData(form));
  } catch (error) {
    showError(alert, error.message);
  } finally {
    submit.disabled = false;
  }
}

function openEditor(title, html) {
  $("#editor-title").textContent = title;
  editor.innerHTML = html;
  if (!dialog.open) dialog.showModal();
}

function renderOrders() {
  const summary = orders.summary;
  const metrics = [
    ["Pending payment", summary.pending_payment || 0], ["In progress", (summary.payment_verified || 0) + (summary.preparing || 0)],
    ["Ready", summary.ready || 0], ["Completed", summary.completed || 0],
  ];
  const rows = orders.orders.map((order) => `<tr>
    <td><b>${escapeHtml(order.reference)}</b><span class="secondary">${escapeHtml(date(order.created_at))} CT</span></td>
    <td>${escapeHtml(order.customer)}</td><td>${escapeHtml(order.fulfillment === "pickup" ? "Pickup" : "Delivery")}</td>
    <td>${money(order.total)}</td><td>${pill(order.status)}
    ${order.status === "pending_payment" && (order.paymentSlip || order.slipRequired)
      ? `<span class="secondary">${order.paymentSlip ? "Slip received" : "Awaiting payment slip"}</span>` : ""}</td>
    <td><button class="button outline" type="button" data-order="${escapeHtml(order.reference)}">View order</button></td></tr>`).join("");
  area.innerHTML = `<div class="metrics">${metrics.map(([label, count]) => `<div class="admin-card metric"><span>${label}</span><strong>${count}</strong></div>`).join("")}</div>
    <form class="toolbar" id="order-filter">
      <label class="search">Search orders<input type="search" name="q" placeholder="Order number or customer name" value="${escapeHtml(filter.q)}" maxlength="100"></label>
      ${select("Status", "status", [["", "All statuses"], ...Object.entries(statuses)], filter.status)}
      <button type="submit" class="button gold">Apply Filters</button><button type="button" class="button outline" data-refresh>Refresh</button>
    </form>
    <div class="admin-card table-wrap">${rows ? `<table class="admin-table orders-table"><thead><tr><th>Order</th><th>Customer</th><th>Type</th><th>Total</th><th>Status</th><th><span class="sr-only">Details</span></th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="empty-row">No orders match these filters.</p>'}</div>
    ${orders.count > 20 ? `<div class="pagination"><button type="button" class="button outline" data-page="${orders.page - 1}" ${orders.page <= 1 ? "disabled" : ""}>Previous</button><span>Page ${orders.page} of ${Math.ceil(orders.count / 20)}</span><button type="button" class="button outline" data-page="${orders.page + 1}" ${orders.page * 20 >= orders.count ? "disabled" : ""}>Next</button></div>` : ""}`;
}

async function loadOrders() {
  const sequence = ++activeOrderRequest;
  const result = await api("orders?" + new URLSearchParams(filter));
  if (sequence !== activeOrderRequest || current !== "orders" || !config) return;
  orders = result;
  renderOrders();
  if (linkedOrder) {
    const match = orders.orders.find((order) => order.reference === linkedOrder);
    linkedOrder = "";
    if (match) orderEditor(match);
    else notify("The linked order could not be found.");
  }
}

function orderEditor(order) {
  const payment = order.payment?.name || "P Pay";
  const slip = order.paymentSlip;
  const slipUrl = `/api/admin/orders/${encodeURIComponent(order.reference)}/payment-slip`;
  const rows = order.items.map((item) => `<li><span>${item.quantity} × ${escapeHtml(item.name)} <small>${escapeHtml(item.size)}</small></span><strong>${money(item.price * item.quantity)}</strong></li>`).join("");
  const info = [
    ["Customer", order.customer], ["Phone", order.phone], ["Type", order.fulfillment],
    ["Address", order.address], ["Payment", payment], ["Username", order.username],
    ["Promo", order.promo], ["Free item", order.gift],
    ["Subtotal", money(order.subtotal)], ["Delivery", money(order.delivery)], ["Tax", money(order.tax)], ["Total", money(order.total)],
  ];
  openEditor(order.reference, `<div class="form-stack">
    <div>${pill(order.status)} <span class="form-hint">${escapeHtml(date(order.created_at))} CT</span></div>
    <ul class="order-lines">${rows}</ul>
    <dl class="details">${info.filter(([, value]) => value).map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}</dl>
    ${slip || order.slipRequired ? `<section class="admin-card form-stack slip-review">
      <h2>Payment Slip</h2>
      ${slip ? `<p>Uploaded ${escapeHtml(date(slip.uploadedAt))} CT</p>
        ${slip.mediaType.startsWith("image/") ? `<img src="${slipUrl}" alt="Customer’s payment slip">` : ""}
        <a class="button outline form-save" href="${slipUrl}?download=1" download>Download Payment Slip</a>`
        : "<p>Awaiting the customer's upload. Payment verification becomes available once the slip is received.</p>"}
    </section>` : ""}
    ${order.nextStatuses.length ? `<form class="form-stack" id="order-status-form">
      ${select("Update status", "status", [["", "Choose an action"], ...order.nextStatuses.map((status) => [status, statusAction[status]])], "")}
      ${order.nextStatuses.includes("payment_verified") ? `<p class="form-hint">Confirm the payment details and total in ${escapeHtml(payment)} before verifying payment.</p>` : ""}
      ${warning}<button class="button gold form-save" type="submit">Update Order</button>
    </form>` : ""}
  </div>`);
  $("#order-status-form", editor)?.addEventListener("submit", (event) => {
    event.preventDefault();
    withForm(event.target, async (data) => {
      const status = data.get("status");
      if (!status) throw new Error("Choose an order action.");
      if (status === "cancelled" && !window.confirm(`Cancel ${order.reference}?`)) return;
      await api("orders/" + order.reference, { current: order.status, status, slipUploadedAt: slip?.uploadedAt ?? null });
      dialog.close();
      notify("Order status updated.");
      await loadOrders();
    });
  });
}

function renderMenu() {
  const names = new Map(config.categories);
  const items = config.items.filter((item) => !menuCategory || item.category === menuCategory);
  area.innerHTML = `<div class="toolbar">
      ${select("Category", "menu-category", [["", "All categories"], ...config.categories], menuCategory)}
      <button class="button outline" type="button" data-categories>Manage Categories</button>
      <button class="button gold" type="button" data-item="">Add Menu Item</button>
    </div><div class="admin-card table-wrap">${items.length ? `<table class="admin-table menu-table"><thead><tr><th>Item</th><th>Category</th><th>Prices</th><th>Availability</th><th><span class="sr-only">Edit</span></th></tr></thead>
    <tbody>${items.map((item) => `<tr><td><b>${escapeHtml(item.name)}</b><span class="secondary">${item.sizes.map(([name]) => escapeHtml(name)).join(" · ")}</span></td><td>${escapeHtml(names.get(item.category))}</td><td>${item.sizes.map(([, price]) => money(price)).join(" · ")}</td><td>${item.available !== false ? '<span class="admin-pill green">Available</span>' : '<span class="admin-pill gray">Hidden</span>'}</td><td><button class="button outline" type="button" data-item="${escapeHtml(item.id)}">Edit</button></td></tr>`).join("")}</tbody></table>` : '<p class="empty-row">No items in this category.</p>'}</div>`;
}

function sizeRow([name, price] = ["", 0]) {
  return `<div class="variant-row">${field("Size", "size-name", name, "text", 'required maxlength="40"')}
    ${field("Price ($)", "size-price", amount(price), "number", 'min="0" max="1000" step="0.01" required')}
    <button class="icon-button" type="button" data-remove-row aria-label="Remove size">×</button></div>`;
}

function itemEditor(item) {
  const revision = config.revision;
  openEditor(item ? "Edit menu item" : "Add menu item", `<form class="form-stack">
    ${field("Name", "name", item?.name, "text", 'required maxlength="100"')}
    <label>Description<textarea name="description" maxlength="500">${escapeHtml(item?.description)}</textarea></label>
    <div class="form-grid">${select("Category", "category", config.categories, item?.category || menuCategory)}
      ${select("Menu photo", "image", [["", "None"], ...Object.entries(photoNames)], item?.image || "")}</div>
    <div class="form-grid">
      ${check("Available on the menu", "available", item?.available !== false)}
      ${check("Specialty pizza", "specialty", item?.specialty)}
      ${check("Vegetarian", "vegetarian", item?.tags?.includes("Vegetarian"))}
      ${check("Spicy", "spicy", item?.tags?.includes("Spicy"))}
    </div>
    <div class="variant-list">${(item?.sizes || [["Regular", 0]]).map(sizeRow).join("")}</div>
    <button class="button outline form-save" type="button" data-add-size>Add Size</button>
    ${warning}<div class="editor-footer"><button class="button gold" type="submit">Save Menu Item</button>
      ${item ? '<button class="button danger" type="button" data-remove-item>Remove Item</button>' : ""}</div>
  </form>`);
  const form = $("form", editor);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    withForm(form, async (data) => {
      const labels = data.getAll("size-name");
      const prices = data.getAll("size-price");
      const updated = {
        id: item?.id || id(), name: data.get("name"), description: data.get("description"), category: data.get("category"),
        image: data.get("image"), available: data.has("available"), specialty: data.has("specialty"),
        tags: ["Vegetarian", "Spicy"].filter((tag) => data.has(tag.toLowerCase())),
        sizes: labels.map((label, index) => [label, Math.round(Number(prices[index]) * 100)]),
      };
      const items = item ? config.items.map((row) => row.id === updated.id ? updated : row) : [...config.items, updated];
      await saveConfig("menu", { categories: config.categories, items }, revision);
      dialog.close();
      renderMenu();
      notify("Menu item saved.");
    });
  });
  $("[data-remove-item]", editor)?.addEventListener("click", () => {
    if (!window.confirm(`Remove ${item.name} from the menu?`)) return;
    withForm(form, async () => {
      await saveConfig("menu", { categories: config.categories, items: config.items.filter((row) => row.id !== item.id) }, revision);
      dialog.close();
      renderMenu();
      notify("Menu item removed.");
    });
  });
}

function categoryRow([key, name] = [id(), ""]) {
  return `<div class="variant-row category-row" data-category-id="${escapeHtml(key)}">
    ${field("Category name", "category-name", name, "text", 'required maxlength="60"')}
    <button class="icon-button" type="button" data-remove-row aria-label="Remove category">×</button></div>`;
}

function categoriesEditor() {
  const revision = config.revision;
  openEditor("Manage categories", `<form class="form-stack">
    <div class="variant-list">${config.categories.map(categoryRow).join("")}</div>
    <button class="button outline form-save" type="button" data-add-category>Add Category</button>
    <p class="form-hint">Move menu items out of a category before removing it.</p>
    ${warning}<button type="submit" class="button gold form-save">Save Categories</button></form>`);
  $("form", editor).addEventListener("submit", (event) => {
    event.preventDefault();
    withForm(event.target, async () => {
      const categories = $$("[data-category-id]", editor).map((row) => [row.dataset.categoryId, $("input", row).value]);
      await saveConfig("menu", { categories, items: config.items }, revision);
      if (!categories.some(([key]) => key === menuCategory)) menuCategory = "";
      dialog.close();
      renderMenu();
      notify("Categories saved.");
    });
  });
}

function renderPayments() {
  const hasChime = config.payments.some((method) => method.name.toLowerCase() === "chime");
  area.innerHTML = `<div class="toolbar"><button class="button gold" type="button" data-payment="">Add Payment Method</button>
    ${hasChime ? "" : '<button class="button outline" type="button" data-payment="" data-chime>Add Chime</button>'}</div>
    <div class="admin-section">${config.payments.length ? config.payments.map((method) => `<article class="admin-card payment-method">
      <div><h2>${escapeHtml(method.name)} <span class="admin-pill ${method.enabled ? "green" : "gray"}">${method.enabled ? "Enabled" : "Disabled"}</span></h2>
      ${method.options ? `<p>${escapeHtml(method.options)}</p>` : ""}
      ${method.kind === "manual" ? `<p>Manual transfer${method.handle ? " · " + escapeHtml(method.handle) : ""}${method.imageId ? " · Payment image" : ""}</p>` : ""}
      ${method.url ? `<p>${escapeHtml(method.url)}</p>` : ""}</div>
      <button class="button outline" type="button" data-payment="${escapeHtml(method.id)}">Edit</button>
    </article>`).join("") : '<p class="admin-card">Add a payment method to accept online orders.</p>'}
    <p class="form-hint">Verify transfers and hosted payments in your provider account before updating an order.</p></div>`;
}

async function uploadPaymentImage(file) {
  if (!/\.(jpe?g|png)$/i.test(file.name) || file.size > 1024 * 1024) throw new Error("Choose a JPG or PNG up to 1 MB.");
  const response = await fetch("/api/admin/payment-images", {
    method: "POST", headers: { "Content-Type": "application/octet-stream", "X-Pizza-Admin": "1" }, body: file,
  });
  const result = await response.json();
  if (response.status === 401) showLogin("Sign in to continue.");
  if (!response.ok) throw new Error(result.error || "The image could not be uploaded.");
  return result.id;
}

function paymentEditor(method, chimePreset = false) {
  const revision = config.revision;
  const entry = method || (chimePreset ? {
    name: "Chime", kind: "manual", enabled: false,
    instructions: "In Chime, use Pay Anyone to send the order total, then return to upload your payment receipt.",
  } : {});
  openEditor(method ? "Edit payment method" : "Add payment method", `<form class="form-stack">
    ${field("Display name", "name", entry.name, "text", 'required maxlength="65"')}
    ${select("Payment type", "kind", [["hosted", "Hosted payment link"], ["manual", "Manual transfer or QR code"]], entry.kind || "hosted")}
    ${field("Payment link", "url", entry.url, "url", 'maxlength="600" placeholder="https://…"')}
    <div class="form-stack" data-manual-fields hidden>
      ${field("Public receiving handle", "handle", entry.handle, "text", 'maxlength="100" placeholder="Your $ChimeSign"')}
      <label>Instructions for customers<textarea name="instructions" maxlength="600" rows="3">${escapeHtml(entry.instructions)}</textarea></label>
      <label>Payment QR code or screenshot<input type="file" name="paymentImage" accept="image/png,image/jpeg,.png,.jpg,.jpeg"></label>
      <p class="form-hint">JPG or PNG, up to 1 MB. Use an image customers can see. Keep balances and private bank details out of the image.</p>
      ${entry.imageId ? `<img class="payment-image-preview" src="/api/payment-images/${encodeURIComponent(entry.imageId)}" alt="Current payment image">
        ${check("Remove the current image", "removeImage", false)}` : ""}
    </div>
    ${field("Payment options shown to customers", "options", entry.options, "text", 'maxlength="180" placeholder="Cash App · Google Pay · Apple Pay"')}
    ${field("Customer username label (optional)", "usernameLabel", entry.usernameLabel, "text", 'maxlength="65"')}
    ${check("Enable at checkout", "enabled", entry.enabled !== false)}
    ${warning}<div class="editor-footer"><button class="button gold" type="submit">Save Payment Method</button>
    ${method ? '<button class="button danger" type="button" data-remove-payment>Remove Method</button>' : ""}</div></form>`);
  const form = $("form", editor);
  function showManualFields() {
    const manual = form.elements.kind.value === "manual";
    $("[data-manual-fields]", form).hidden = !manual;
    form.elements.url.required = !manual;
  }
  form.elements.kind.addEventListener("change", showManualFields);
  showManualFields();
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    withForm(form, async (data) => {
      const { paymentImage: file, removeImage, ...attributes } = Object.fromEntries(data);
      let imageId = removeImage ? "" : (entry.imageId || "");
      if (attributes.kind === "manual" && file?.name) imageId = await uploadPaymentImage(file);
      const updated = { ...attributes, imageId, id: method?.id || id(), enabled: data.has("enabled") };
      const payments = method ? config.payments.map((row) => row.id === updated.id ? updated : row) : [...config.payments, updated];
      await saveConfig("payments", payments, revision);
      dialog.close();
      renderPayments();
      notify("Payment method saved.");
    });
  });
  $("[data-remove-payment]", editor)?.addEventListener("click", () => {
    if (!window.confirm(`Remove ${method.name} from checkout?`)) return;
    withForm(form, async () => {
      await saveConfig("payments", config.payments.filter((row) => row.id !== method.id), revision);
      dialog.close();
      renderPayments();
      notify("Payment method removed.");
    });
  });
}

function renderSettings() {
  const settings = config.settings;
  const revision = config.revision;
  area.innerHTML = `<form class="admin-section">
    <section class="admin-card form-stack"><h2>Order Availability</h2>
      ${check("Accept online orders", "orderingEnabled", settings.orderingEnabled)}
      ${check("Offer pickup", "pickupEnabled", settings.pickupEnabled)}
      ${check("Offer delivery", "deliveryEnabled", settings.deliveryEnabled)}
      <div class="form-grid">
      ${field("Delivery ZIP code", "deliveryZip", settings.deliveryZip, "text", 'required pattern="[0-9]{5}" inputmode="numeric"')}
      ${field("Delivery fee ($)", "deliveryFee", amount(settings.deliveryFee), "number", 'required min="0" max="500" step="0.01"')}
      ${field("Sales tax (%)", "taxBasisPoints", amount(settings.taxBasisPoints), "number", 'required min="0" max="25" step="0.01"')}
      ${field("Pickup estimate", "pickupEstimate", settings.pickupEstimate, "text", 'required maxlength="45"')}
      ${field("Delivery estimate", "deliveryEstimate", settings.deliveryEstimate, "text", 'required maxlength="45"')}
      </div>
    </section><section class="admin-card form-stack"><h2>Special Offer</h2>
      ${check("Enable offer and storefront banner", "promoEnabled", settings.promoEnabled)}
      <div class="form-grid">
      ${field("Offer title", "promoTitle", settings.promoTitle, "text", 'required maxlength="90"')}
      ${field("Promo code", "promoCode", settings.promoCode, "text", 'maxlength="32"')}
      </div>
      <label>Banner description<textarea name="promoText" required maxlength="250">${escapeHtml(settings.promoText)}</textarea></label>
      <p class="form-hint">The offer gives one free item with a specialty pizza sized 14″ or 18″ NY XL.</p>
    </section>${warning}<button type="submit" class="button gold form-save">Save Ordering Settings</button>
  </form>`;
  $("form", area).addEventListener("submit", (event) => {
    event.preventDefault();
    withForm(event.target, async (data) => {
      const updated = Object.fromEntries(data);
      for (const key of ["orderingEnabled", "pickupEnabled", "deliveryEnabled", "promoEnabled"]) updated[key] = data.has(key);
      for (const key of ["deliveryFee", "taxBasisPoints"]) updated[key] = Math.round(Number(data.get(key)) * 100);
      await saveConfig("settings", updated, revision);
      renderSettings();
      notify("Ordering settings saved.");
    });
  });
}

function renderRestaurant() {
  const info = config.restaurant;
  const revision = config.revision;
  area.innerHTML = `<form class="admin-section">
    <section class="admin-card form-stack"><h2>Location &amp; Contact</h2>
      ${field("Street address", "street", info.street, "text", 'required maxlength="150"')}
      <div class="form-grid">
      ${field("City", "city", info.city, "text", 'required maxlength="70"')}
      ${field("State", "state", info.state, "text", 'required maxlength="2"')}
      ${field("Restaurant ZIP code", "zip", info.zip, "text", 'required pattern="[0-9]{5}" inputmode="numeric"')}
      ${field("Restaurant phone (optional)", "phone", info.phone, "tel", 'maxlength="32"')}
      </div></section>
    <section class="admin-card form-stack"><h2>Business Hours</h2><div class="form-grid">
      ${field("Sun–Thu opening time", "weekdayOpen", info.weekdayOpen, "time", "required")}
      ${field("Sun–Thu closing time", "weekdayClose", info.weekdayClose, "time", "required")}
      ${field("Fri–Sat opening time", "weekendOpen", info.weekendOpen, "time", "required")}
      ${field("Fri–Sat closing time", "weekendClose", info.weekendClose, "time", "required")}
    </div></section>
    <section class="admin-card form-stack"><h2>Storefront</h2>
      ${field("DoorDash URL", "doorDash", info.doorDash, "url", 'maxlength="600"')}
      ${field("Uber Eats URL", "uberEats", info.uberEats, "url", 'maxlength="600"')}
      ${field("Grubhub URL", "grubhub", info.grubhub, "url", 'maxlength="600"')}
      ${check("Show the sample testimonials", "showReviews", info.showReviews)}
    </section>${warning}<button type="submit" class="button gold form-save">Save Store Details</button>
  </form>`;
  $("form", area).addEventListener("submit", (event) => {
    event.preventDefault();
    withForm(event.target, async (data) => {
      const updated = { ...Object.fromEntries(data), state: data.get("state").trim().toUpperCase(), showReviews: data.has("showReviews") };
      await saveConfig("restaurant", updated, revision);
      renderRestaurant();
      notify("Store details saved.");
    });
  });
}

function renderAccount() {
  area.innerHTML = `<form class="admin-card form-stack"><h2>Change Admin Password</h2>
    ${field("Current password", "current", "", "password", 'required autocomplete="current-password"')}
    ${field("New password", "password", "", "password", 'required minlength="12" maxlength="200" autocomplete="new-password"')}
    ${field("Confirm new password", "confirm", "", "password", 'required minlength="12" maxlength="200" autocomplete="new-password"')}
    ${warning}<button type="submit" class="button gold form-save">Change Password</button></form>`;
  $("form", area).addEventListener("submit", (event) => {
    event.preventDefault();
    withForm(event.target, async (data) => {
      if (data.get("password") !== data.get("confirm")) throw new Error("The new passwords do not match.");
      await api("password", { current: data.get("current"), password: data.get("password") });
      event.target.reset();
      notify("Password changed. Other admin sessions have been signed out.");
    });
  });
}

function renderNotificationStatus(settings) {
  const status = $("#notification-status", area);
  if (!status) return;
  const latest = settings.latest;
  const result = { queued: "Queued", sent: "Accepted by Resend", failed: "Delivery failed" };
  status.innerHTML = `<dl class="details">
    <div><dt>Alerts</dt><dd>${settings.enabled ? "Enabled" : "Off"}</dd></div>
    <div><dt>Provider key</dt><dd>${settings.providerConfigured ? "Configured" : "Required"}</dd></div>
    <div><dt>Queued</dt><dd>${settings.totals.queued || 0}</dd></div>
    <div><dt>Latest email</dt><dd>${latest ? escapeHtml(result[latest.status]) : "No emails queued"}${latest?.sent_at ? " · " + escapeHtml(date(latest.sent_at)) + " CT" : ""}</dd></div>
    ${latest?.last_error ? `<div><dt>Delivery error</dt><dd>${escapeHtml(latest.last_error)}</dd></div>` : ""}
  </dl>`;
}

async function renderNotifications() {
  area.innerHTML = '<p class="admin-card">Loading notification settings…</p>';
  try {
    const settings = await api("notifications");
    if (current !== "notifications" || !config) return;
    const dashboardUrl = settings.dashboardUrl || (location.protocol === "https:" ? location.origin + "/admin" : "");
    const keyHint = settings.providerConfigured ? "Leave blank to keep the saved key" : "re_…";
    area.innerHTML = `<div class="admin-section">
      <form id="notification-settings" class="admin-card form-stack">
        <h2>Payment Slip Alerts</h2>
        <p>Send an email when a customer uploads a new payment slip. Review the slip in the dashboard.</p>
        ${check("Email me when a payment slip is uploaded", "enabled", settings.enabled)}
        <div class="form-grid">
          ${field("Admin email address", "recipient", settings.recipient, "email", 'maxlength="254" autocomplete="email"')}
          ${field("Verified sender address", "sender", settings.sender, "email", 'maxlength="254"')}
        </div>
        ${field("Admin dashboard URL (optional)", "dashboardUrl", dashboardUrl, "url", 'maxlength="600"')}
        ${settings.keyManagedByEnvironment ? '<p>Set PIZZA_RESEND_API_KEY in Netlify’s Functions environment variables, then redeploy.</p>' :
          field("Resend API key", "apiKey", "", "password", `maxlength="160" autocomplete="new-password" placeholder="${keyHint}"`)}
        <p class="form-hint">Use a sender address from a domain verified in Resend.</p>
        ${warning}<button class="button gold form-save" type="submit">Save Email Settings</button>
      </form>
      <section class="admin-card form-stack"><h2>Email Delivery</h2>
        <div id="notification-status"></div>
        <div class="editor-footer">
          <button class="button outline" id="refresh-notifications" type="button">Refresh Status</button>
          <button class="button outline" id="test-notification" type="button" ${settings.enabled ? "" : "disabled"}>Send Test Email</button>
        </div>
      </section>
    </div>`;
    renderNotificationStatus(settings);
    $("#notification-settings", area).addEventListener("submit", (event) => {
      event.preventDefault();
      withForm(event.target, async (data) => {
        const saved = await api("notifications", { ...Object.fromEntries(data), enabled: data.has("enabled") });
        if (current !== "notifications") return;
        await renderNotifications();
        notify(saved.enabled ? "Payment slip alerts enabled." : "Email settings saved.");
      });
    });
    $("#refresh-notifications", area).addEventListener("click", async () => {
      try {
        renderNotificationStatus(await api("notifications"));
      } catch (error) {
        if (config) notify(error.message);
      }
    });
    $("#test-notification", area).addEventListener("click", async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await api("notifications/test", {});
        renderNotificationStatus(await api("notifications"));
        if (current === "notifications") notify("Test email queued. Use Refresh Status to check delivery.");
      } catch (error) {
        if (config) notify(error.message);
      } finally {
        button.disabled = false;
      }
    });
  } catch (error) {
    if (current === "notifications" && config) {
      area.innerHTML = '<p class="admin-card">Notification settings are temporarily unavailable.</p>';
      notify(error.message);
    }
  }
}

const sections = { menu: renderMenu, payments: renderPayments, settings: renderSettings, restaurant: renderRestaurant,
  notifications: renderNotifications, account: renderAccount };

function showSection(section) {
  current = section;
  notify("");
  $("#section-title").textContent = titles[section];
  for (const button of $$("[data-section]")) {
    if (button.dataset.section === section) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  if (section === "orders") {
    area.innerHTML = '<p class="admin-card">Loading orders…</p>';
    loadOrders().catch((error) => { if (config) notify(error.message); });
  } else sections[section]();
}

async function start() {
  try {
    config = await api("config");
    $("#login-screen").hidden = true;
    $("#dashboard").hidden = false;
    $("#initial-load").hidden = true;
    updateOrderingBadge();
    showSection(current);
  } catch (error) {
    showLogin(error.message === "Sign in to continue." ? "" : error.message);
  }
}

$("#login-form").addEventListener("submit", (event) => {
  event.preventDefault();
  withForm(event.target, async (data) => {
    await api("login", { password: data.get("password") });
    event.target.reset();
    await start();
  });
});
$("#logout").addEventListener("click", async () => {
  try {
    await api("logout", {});
    showLogin();
  } catch (error) {
    if (config) notify(error.message);
  }
});
$("#admin-nav").addEventListener("click", (event) => {
  const section = event.target.closest("[data-section]")?.dataset.section;
  if (section) showSection(section);
});
$("#close-editor").addEventListener("click", () => dialog.close());
area.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const { order, page, refresh, item, categories, payment } = button.dataset;
  if (order) orderEditor(orders.orders.find((row) => row.reference === order));
  if (page || refresh !== undefined) {
    if (page) filter.page = page;
    loadOrders().catch((error) => { if (config) notify(error.message); });
  }
  if (item !== undefined) itemEditor(config.items.find((row) => row.id === item));
  if (categories !== undefined) categoriesEditor();
  if (payment !== undefined) paymentEditor(config.payments.find((row) => row.id === payment), button.hasAttribute("data-chime"));
});
area.addEventListener("submit", (event) => {
  if (event.target.id !== "order-filter") return;
  event.preventDefault();
  filter = { ...Object.fromEntries(new FormData(event.target)), page: "1" };
  loadOrders().catch((error) => { if (config) notify(error.message); });
});
area.addEventListener("change", (event) => {
  if (event.target.name === "menu-category") {
    menuCategory = event.target.value;
    renderMenu();
    $('select[name="menu-category"]').focus();
  }
});
editor.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const list = $(".variant-list", editor);
  if (button.matches("[data-add-size], [data-add-category]")) {
    list.insertAdjacentHTML("beforeend", button.matches("[data-add-size]") ? sizeRow() : categoryRow());
    $("div:last-child input", list).focus();
  } else if (button.matches("[data-remove-row]")) {
    button.closest(".variant-row").remove();
    (list.querySelector("input") || $("[data-add-size], [data-add-category]", editor)).focus();
  }
});

start();
