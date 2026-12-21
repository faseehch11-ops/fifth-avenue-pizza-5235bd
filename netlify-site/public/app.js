const $ = (selector, parent = document) => parent.querySelector(selector);
const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
const formatMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = (cents) => formatMoney.format(cents / 100);
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char]));

const cart = $("#cart");
const content = $("#cart-content");
const toast = $("#toast");
const nav = $("#main-nav");
const navToggle = $(".nav-toggle");
const tabs = $("#menu-tabs");
const cards = $("#menu-items");
const gifts = { knots: "Garlic knots", cheese: "10″ cheese pizza" };
const storageKey = "fifth-avenue-cart-v1";
let catalog;
let items;
let category = "signature";
let order = { lines: [], fulfillment: "pickup", promo: "", gift: "knots", receipt: null };
const legacyPayment = { name: "P Pay", url: "https://check.ppay.club/pay.php?uid=p9Ewp",
  options: "Cash App · Google Pay · Apple Pay", usernameLabel: "P Pay username" };
const orderStatuses = { pending_payment: "Order saved · Pending payment", payment_verified: "Payment verified",
  preparing: "Order in preparation", ready: "Order ready", completed: "Order completed", cancelled: "Order cancelled" };
let fields = {};
let view = "cart";
let promoMessage = "";
let toastTimer;
let submitAttempt;
let submitting = false;

function notify(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function saveCart() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(order));
  } catch {
    // Keep the current order available for browsers that disable storage.
  }
  const count = order.lines.reduce((total, line) => total + line.quantity, 0);
  $("#cart-count").textContent = count;
  $("#cart-count").hidden = count === 0;
}

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (!saved || !Array.isArray(saved.lines)) return;
    order.lines = saved.lines.flatMap((line) => {
      if (!line || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 30) return [];
      const item = items.get(line.id);
      if (!item) return [];
      const label = line.label ?? (catalog.revision === 0 ? item.sizes[line.size]?.[0] : "");
      const size = item.sizes.findIndex(([name]) => name === label);
      return size >= 0 ? [{ id: line.id, size, label, quantity: line.quantity }] : [];
    });
    if (saved.lines.length !== order.lines.length) notify("Unavailable items were removed from your order");
    order.fulfillment = saved.fulfillment === "delivery" ? "delivery" : "pickup";
    selectAvailableFulfillment();
    order.promo = catalog.settings.promoEnabled && saved.promo === catalog.settings.promoCode && qualifies() ? saved.promo : "";
    order.gift = saved.gift === "cheese" ? "cheese" : "knots";
    if (saved.receipt?.reference && Number.isInteger(saved.receipt.total)) {
      order.receipt = saved.receipt;
      view = order.lines.length ? "cart" : "receipt";
    }
  } catch {
    // Ignore invalid or unavailable browser storage.
  }
}

function selectAvailableFulfillment() {
  if (!catalog.settings[order.fulfillment + "Enabled"]) {
    order.fulfillment = catalog.settings.pickupEnabled ? "pickup" : "delivery";
  }
}

function orderingAvailable() {
  const settings = catalog.settings;
  return settings.orderingEnabled && (settings.pickupEnabled || settings.deliveryEnabled) && catalog.payments.length > 0;
}

function currentPayment() {
  return catalog.payments.find((method) => method.id === fields.paymentId) || catalog.payments[0];
}

function qualifies() {
  return order.lines.some((line) => {
    const item = items.get(line.id);
    return item.specialty && ["14″", "18″ NY XL"].includes(item.sizes[line.size][0]);
  });
}

function quote() {
  const subtotal = order.lines.reduce((total, line) => (
    total + items.get(line.id).sizes[line.size][1] * line.quantity
  ), 0);
  const delivery = order.fulfillment === "delivery" ? catalog.settings.deliveryFee : 0;
  const tax = Math.round((subtotal + delivery) * catalog.settings.taxBasisPoints / 10000);
  return { subtotal, delivery, tax, total: subtotal + delivery + tax };
}

function estimate() {
  const delivery = order.fulfillment === "delivery";
  return `Estimated ${delivery ? "delivery" : "pickup"} · ${delivery ? catalog.settings.deliveryEstimate : catalog.settings.pickupEstimate}`;
}

function renderMenu() {
  for (const button of $$("button", tabs)) {
    button.setAttribute("aria-pressed", String(button.dataset.category === category));
  }
  const visible = catalog.items.filter((item) => item.category === category);
  cards.innerHTML = visible.map((item) => {
    const sizes = item.sizes.map(([name, price], index) => (
      `<option value="${index}">${escapeHtml(name)} · ${money(price)}</option>`
    )).join("");
    const size = item.sizes.length > 1
      ? `<select aria-label="Size for ${escapeHtml(item.name)}">${sizes}</select>`
      : `<span class="size-label">${escapeHtml(item.sizes[0][0])} · ${money(item.sizes[0][1])}</span>`;
    const tags = (item.tags || []).map((tag) => (
      `<span class="tag ${tag === "Spicy" ? "spicy" : ""}">${escapeHtml(tag)}</span>`
    )).join("");
    const photo = item.image
      ? `<img src="/assets/${escapeHtml(item.image)}.webp" alt="" width="506" height="508" loading="lazy">`
      : "";
    return `<article class="menu-card">${photo}<div class="menu-body">
      <div class="menu-title"><h3>${escapeHtml(item.name)}</h3><div class="tags">${tags}</div></div>
      <p>${escapeHtml(item.description)}</p>
      <div class="menu-controls">${size}${orderingAvailable() ? `<button class="button add-button" type="button" data-add="${escapeHtml(item.id)}" aria-label="Add ${escapeHtml(item.name)} to order"><span aria-hidden="true">+</span> Add to Order</button>` : ""}</div>
    </div></article>`;
  }).join("") || "<p>No items are available in this category.</p>";
}

function renderTotals() {
  const totals = quote();
  return `<dl class="totals">
    <div><dt>Subtotal</dt><dd>${money(totals.subtotal)}</dd></div>
    ${order.promo ? `<div><dt>Opening offer · ${escapeHtml(gifts[order.gift])}</dt><dd>Free</dd></div>` : ""}
    ${totals.delivery ? `<div><dt>Delivery fee</dt><dd>${money(totals.delivery)}</dd></div>` : ""}
    <div><dt>Estimated tax</dt><dd>${money(totals.tax)}</dd></div>
    <div class="total"><dt>Total</dt><dd>${money(totals.total)}</dd></div>
  </dl>`;
}

function renderLines() {
  return order.lines.map((line, index) => {
    const item = items.get(line.id);
    const [size, price] = item.sizes[line.size];
    const name = `${escapeHtml(item.name)}, ${escapeHtml(size)}`;
    return `<li><div><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(size)}</small></div>
      <div class="line-right"><div class="line-qty">
        <button type="button" data-line="${index}" data-change="-1" aria-label="Decrease ${name} quantity">−</button>
        <span>${line.quantity}</span>
        <button type="button" data-line="${index}" data-change="1" aria-label="Increase ${name} quantity" ${line.quantity >= 30 ? "disabled" : ""}>+</button>
      </div><strong>${money(price * line.quantity)}</strong></div></li>`;
  }).join("");
}

function manualPaymentDetails(payment) {
  return `${payment.handle ? `<p>Send payment to <strong>${escapeHtml(payment.handle)}</strong></p>` : ""}
    ${payment.instructions ? `<p class="payment-instructions">${escapeHtml(payment.instructions)}</p>` : ""}
    ${payment.imageId ? `<img class="payment-image-preview" src="/api/payment-images/${encodeURIComponent(payment.imageId)}" alt="Payment QR code or transfer instructions for ${escapeHtml(payment.name)}">` : ""}`;
}

function renderCheckout() {
  const delivery = order.fulfillment === "delivery";
  const payment = currentPayment();
  const manual = payment.kind === "manual";
  return `<p class="estimate">${escapeHtml(estimate())} after payment verification</p>
    ${renderTotals()}
    <form id="checkout-form" class="checkout-form">
      <label>Name<input name="customer" autocomplete="name" maxlength="100" required value="${escapeHtml(fields.customer || "")}"></label>
      <label>Phone<input name="phone" type="tel" autocomplete="tel" maxlength="32" required value="${escapeHtml(fields.phone || "")}"></label>
      ${delivery ? `<label>Street address and unit<input name="address" autocomplete="street-address" maxlength="200" required value="${escapeHtml(fields.address || "")}"></label>
      <label>${escapeHtml(catalog.restaurant.city)} ZIP code<input name="zip" autocomplete="postal-code" inputmode="numeric" pattern="[0-9]{5}" value="${escapeHtml(fields.zip || catalog.settings.deliveryZip)}" required></label>` : ""}
      <div class="payment">
        ${catalog.payments.length > 1 ? `<label>Payment method<select name="paymentId" aria-label="Payment method">
          ${catalog.payments.map((method) => `<option value="${escapeHtml(method.id)}" ${method.id === payment.id ? "selected" : ""}>${escapeHtml(method.name)}</option>`).join("")}
        </select></label>` : `<input type="hidden" name="paymentId" value="${escapeHtml(payment.id)}"><h3>Pay with ${escapeHtml(payment.name)}</h3>`}
        ${payment.options ? `<p>${escapeHtml(payment.options)}</p>` : ""}
        ${payment.usernameLabel ? `<label>${escapeHtml(payment.usernameLabel)}<input name="username" autocomplete="off" maxlength="80" required value="${escapeHtml(fields.username || "")}"></label>` : ""}
        ${manual ? `<p>Save your order before sending the displayed total with ${escapeHtml(payment.name)}.</p>
          ${manualPaymentDetails(payment)}` : `<p>Save your order, then ${payment.usernameLabel ? "enter this same username and total" : "pay the displayed total"} on ${escapeHtml(payment.name)}.</p>`}
        <p>After paying, return here to upload your payment slip.</p>
      </div>
      <p class="cart-alert" id="checkout-error" role="alert" hidden></p>
      <button class="button gold full" type="submit">Save Order &amp; ${manual ? "Get Payment Instructions" : `Continue to ${escapeHtml(payment.name)}`} <span class="arrow-up" aria-hidden="true"></span></button>
      <button class="text-button" type="button" data-view="cart">Back to your order</button>
    </form>`;
}

function renderReceipt() {
  const { reference, total, status, payment = legacyPayment, requestId, slipUploadedAt } = order.receipt;
  const pending = status === "pending_payment";
  const manual = payment.kind === "manual";
  const name = escapeHtml(payment.name);
  const url = typeof payment.url === "string" && payment.url.startsWith("https://") ? escapeHtml(payment.url) : "";
  return `<div class="receipt">
    <h3>${pending && slipUploadedAt ? "Payment slip submitted" : orderStatuses[status] || "Order saved"}</h3>
    <p>Order number <strong>${escapeHtml(reference)}</strong></p>
    <div class="payment">
      <h3>${name} · ${money(total)}</h3>
      ${pending && slipUploadedAt ? "<p>Payment slip received. Your order is awaiting payment verification.</p>" : pending ? `${manual ? `<p>Send exactly <strong>${money(total)}</strong> using ${name}.</p>
      ${manualPaymentDetails(payment)}` : `<ol><li>Open ${name}${payment.usernameLabel ? " and enter the username you entered at checkout" : ""}.</li>
        ${payment.options ? `<li>Choose an available option: ${escapeHtml(payment.options)}.</li>` : ""}
        <li>Enter the exact order total of <strong>${money(total)}</strong> and complete payment.</li></ol>`}
      <p>The restaurant verifies your payment before preparing your order.</p>
      ${url ? `<a class="button gold full" href="${url}" target="_blank" rel="noopener noreferrer">Open ${name} <span class="arrow-up" aria-hidden="true"></span></a>` : ""}
      ` : status === "cancelled" ? "<p>Contact the restaurant if you already paid for this order.</p>" : "<p>The restaurant has verified your payment.</p>"}
    </div>
    ${pending && requestId ? `<form id="payment-slip-form" class="payment slip-form" aria-labelledby="slip-heading">
      <h3 id="slip-heading">Payment Slip</h3>
      <p>${slipUploadedAt ? "You can replace your slip until the restaurant verifies payment." : "Upload a screenshot or receipt after you pay. The restaurant needs it before it can verify your payment."}</p>
      <label>Choose payment slip<input type="file" name="slip" required accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" aria-describedby="slip-file-types"></label>
      <p id="slip-file-types">JPG, PNG, or PDF · Up to 4 MB</p>
      <p class="cart-alert" id="slip-error" role="alert" hidden></p>
      <button class="button ${slipUploadedAt ? "outline" : "gold"} full" type="submit">${slipUploadedAt ? "Replace Payment Slip" : "Upload Payment Slip"}</button>
    </form>` : ""}
    ${requestId ? '<p class="cart-hint" id="receipt-message" role="status"></p><button class="text-button" type="button" data-action="refresh-status">Refresh order status</button>' : ""}
    ${order.lines.length ? '<button class="text-button" type="button" data-view="cart">Back to cart</button>' : ""}
    <button class="text-button" type="button" data-action="browse">Continue browsing</button>
  </div>`;
}

async function refreshReceipt(showMessage = false) {
  const saved = order.receipt;
  if (!saved?.requestId || view !== "receipt" || submitting) return;
  try {
    const response = await fetch("/api/order-status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ reference: saved.reference, requestId: saved.requestId }),
    });
    if (!response.ok) throw new Error("Could not refresh order status.");
    const result = await response.json();
    if (order.receipt !== saved || view !== "receipt" || submitting) return;
    if (result.status !== saved.status || result.slipUploadedAt !== (saved.slipUploadedAt ?? null)) {
      const focus = document.activeElement?.matches(".receipt a, [data-action='refresh-status']");
      order.receipt = { ...result, requestId: saved.requestId };
      saveCart();
      renderCart();
      if (focus) $("[data-action='refresh-status']", content)?.focus();
    }
    if (showMessage && $("#receipt-message")) $("#receipt-message").textContent = "Order status checked.";
  } catch {
    if (showMessage && $("#receipt-message")) $("#receipt-message").textContent = "Could not refresh order status. Please try again.";
  }
}

async function uploadPaymentSlip(form) {
  if (submitting || !order.receipt?.requestId) return;
  const { reference, requestId } = order.receipt;
  const input = form.elements.slip;
  const button = $("button[type='submit']", form);
  const alert = $("#slip-error", form);
  const file = input.files[0];
  if (!file?.size || file.size > 4 * 1024 * 1024 || !/\.(jpe?g|png|pdf)$/i.test(file.name)) {
    alert.textContent = "Choose a nonempty JPG, PNG, or PDF file that is 4 MB or smaller.";
    alert.hidden = false;
    return;
  }
  alert.hidden = true;
  submitting = true;
  input.disabled = button.disabled = true;
  const label = button.textContent;
  button.textContent = "Uploading…";
  try {
    const response = await fetch("/api/payment-slip", {
      method: "POST", signal: AbortSignal.timeout(45000),
      headers: { "Content-Type": "application/octet-stream", "X-Order-Reference": reference, "X-Order-Request-Id": requestId },
      body: file,
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Unable to upload the payment slip.");
    if (order.receipt?.reference !== reference) return;
    order.receipt = { ...result, requestId };
    saveCart();
    if (view === "receipt") {
      renderCart();
      const message = $("#receipt-message", content);
      message.textContent = "Payment slip uploaded.";
      message.tabIndex = -1;
      if (cart.open) message.focus();
    }
  } catch (error) {
    alert.textContent = error instanceof TypeError || error.name === "TimeoutError"
      ? "The upload was interrupted. Check your connection and try again."
      : error.message;
    alert.hidden = false;
  } finally {
    submitting = false;
    input.disabled = button.disabled = false;
    button.textContent = label;
  }
}

function renderCart() {
  if (!catalog) {
    content.innerHTML = '<p class="cart-alert">The menu is unavailable. Refresh the page to try again.</p>';
  } else if (view === "receipt" && order.receipt) {
    content.innerHTML = renderReceipt();
  } else if (!orderingAvailable()) {
    content.innerHTML = '<div class="empty-cart"><p>Online ordering is currently paused.</p><button class="button outline" type="button" data-action="browse">Browse the Menu</button></div>';
  } else if (!order.lines.length) {
    content.innerHTML = '<div class="empty-cart"><p>Your order is empty.</p><button class="button gold" type="button" data-action="browse">Explore the Menu <span aria-hidden="true">↓</span></button></div>';
  } else if (view === "checkout") {
    content.innerHTML = renderCheckout();
  } else {
    content.innerHTML = `<div class="fulfillment" role="group" aria-label="Order type">
      ${catalog.settings.pickupEnabled ? `<button type="button" data-fulfillment="pickup" aria-pressed="${order.fulfillment === "pickup"}">Pickup</button>` : ""}
      ${catalog.settings.deliveryEnabled ? `<button type="button" data-fulfillment="delivery" aria-pressed="${order.fulfillment === "delivery"}">Delivery</button>` : ""}
    </div><p class="estimate">${escapeHtml(estimate())}${order.fulfillment === "delivery" ? ` · ZIP ${escapeHtml(catalog.settings.deliveryZip)}` : ""}</p>
    <ul class="cart-lines">${renderLines()}</ul>
    ${catalog.settings.promoEnabled ? `<form id="promo-form" class="promo-form">
      <label for="promo-input">Promo code</label>
      <input id="promo-input" name="promo" placeholder="Enter code" autocomplete="off" maxlength="32" value="${escapeHtml(order.promo)}">
      <button type="submit" class="button outline">Apply</button>
    </form>` : ""}
    <p class="cart-alert" role="status" ${promoMessage ? "" : "hidden"}>${escapeHtml(promoMessage)}</p>
    ${order.promo ? `<label class="gift-field">Choose your free item <select id="promo-gift">
      ${Object.entries(gifts).map(([id, name]) => `<option value="${id}" ${id === order.gift ? "selected" : ""}>${escapeHtml(name)}</option>`).join("")}
    </select></label>` : ""}
    ${renderTotals()}
    <button class="button gold full" type="button" data-view="checkout">Continue to Checkout <span class="arrow-up" aria-hidden="true"></span></button>
    ${order.receipt ? '<button class="text-button saved-order-link" type="button" data-view="receipt">View saved order</button>' : ""}`;
  }
}

function updateLines() {
  if (order.promo && !qualifies()) {
    order.promo = "";
    promoMessage = "The opening offer requires a 14″ or 18″ specialty pizza.";
  }
  submitAttempt = null;
  view = "cart";
  saveCart();
}

function setNav(open) {
  nav.classList.toggle("open", open);
  navToggle.setAttribute("aria-expanded", String(open));
}

navToggle.addEventListener("click", () => setNav(!nav.classList.contains("open")));
nav.addEventListener("click", (event) => {
  const link = event.target.closest("a");
  if (!link) return;
  for (const item of $$("a", nav)) item.classList.toggle("active", item === link);
  setNav(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && nav.classList.contains("open")) {
    setNav(false);
    navToggle.focus();
  }
});
$$("[data-open-cart]").forEach((button) => button.addEventListener("click", () => {
  setNav(false);
  if (!submitting) renderCart();
  cart.showModal();
  refreshReceipt();
}));
window.addEventListener("focus", () => { if (cart.open) refreshReceipt(); });
$("#close-cart").addEventListener("click", () => cart.close());
cart.addEventListener("click", (event) => {
  if (event.target !== cart) return;
  const bounds = cart.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right) cart.close();
});

$("#copy-promo").addEventListener("click", async () => {
  const code = catalog?.settings.promoCode || "HTOWNNEWYORK";
  try {
    await navigator.clipboard.writeText(code);
    notify("Promo code copied");
  } catch {
    notify(`Use code ${code}`);
  }
});

tabs.addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button || button.dataset.category === category) return;
  category = button.dataset.category;
  renderMenu();
});
cards.addEventListener("click", (event) => {
  const button = event.target.closest("[data-add]");
  if (!button || !orderingAvailable()) return;
  const id = button.dataset.add;
  const size = Number($("select", button.closest("article"))?.value || 0);
  const existing = order.lines.find((line) => line.id === id && line.size === size);
  if (existing?.quantity >= 30) {
    notify("Maximum 30 of this size per order");
    return;
  }
  if (existing) existing.quantity += 1;
  else order.lines.push({ id, size, label: items.get(id).sizes[size][0], quantity: 1 });
  updateLines();
  notify(`${items.get(id).name} added to your order`);
});

content.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button || submitting) return;
  if (button.dataset.action === "refresh-status") {
    refreshReceipt(true);
  } else if (button.dataset.action === "browse") {
    cart.close();
    const menu = $("#menu");
    menu.scrollIntoView();
    $("#menu-heading").setAttribute("tabindex", "-1");
    $("#menu-heading").focus({ preventScroll: true });
  } else if (button.dataset.fulfillment) {
    order.fulfillment = button.dataset.fulfillment;
    saveCart();
    renderCart();
    $(`[data-fulfillment="${order.fulfillment}"]`, content)?.focus();
  } else if (button.dataset.line !== undefined) {
    const index = Number(button.dataset.line);
    const delta = Number(button.dataset.change);
    order.lines[index].quantity = Math.min(30, order.lines[index].quantity + delta);
    if (!order.lines[index].quantity) order.lines.splice(index, 1);
    updateLines();
    renderCart();
    const nextControl = $(`[data-line="${index}"][data-change="${delta}"]:enabled`, content)
      || $("[data-line]:enabled, [data-action='browse']", content);
    nextControl?.focus();
  } else if (button.dataset.view) {
    view = button.dataset.view;
    renderCart();
    $("input, button", content)?.focus();
    if (view === "receipt") refreshReceipt();
  }
});

content.addEventListener("change", (event) => {
  if (event.target.name === "paymentId" && view === "checkout") {
    fields.paymentId = event.target.value;
    fields.username = "";
    renderCart();
    $('select[name="paymentId"]', content)?.focus();
    return;
  }
  if (event.target.id !== "promo-gift") return;
  order.gift = event.target.value;
  saveCart();
  $(".totals", content).outerHTML = renderTotals();
});
content.addEventListener("input", (event) => {
  if (view === "checkout" && event.target.name) {
    fields[event.target.name] = event.target.value;
  }
});

content.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (event.target.id === "payment-slip-form") {
    await uploadPaymentSlip(event.target);
    return;
  }
  if (event.target.id === "promo-form") {
    const code = new FormData(event.target).get("promo").trim().toUpperCase();
    if (!code) {
      promoMessage = order.promo ? "Promo code removed." : "Enter a promo code.";
      order.promo = "";
    } else if (code !== catalog.settings.promoCode) {
      promoMessage = "That promo code is invalid.";
    } else if (!qualifies()) {
      promoMessage = "Add a 14″ or 18″ specialty pizza to use this code.";
    } else {
      order.promo = code;
      promoMessage = "Code applied. Choose your free item.";
    }
    saveCart();
    renderCart();
    const input = $("#promo-input", content);
    if (!order.promo) input.value = code;
    ($("#promo-gift", content) || input).focus();
    return;
  }

  if (event.target.id !== "checkout-form" || submitting || !orderingAvailable()) return;
  fields = Object.fromEntries(new FormData(event.target));
  const payload = {
    ...fields,
    items: order.lines.map(({ id, size, quantity }) => ({ id, size, quantity })),
    revision: catalog.revision,
    fulfillment: order.fulfillment,
    promo: order.promo,
    gift: order.promo ? order.gift : "",
    total: quote().total,
  };
  const signature = JSON.stringify(payload);
  if (submitAttempt?.signature !== signature) {
    submitAttempt = { signature, id: crypto.randomUUID() };
  }
  const error = $("#checkout-error", content);
  const controls = $$("input, select, button", event.target);
  submitting = true;
  controls.forEach((control) => { control.disabled = true; });
  error.hidden = true;
  try {
    const response = await fetch("/api/orders", {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, requestId: submitAttempt.id }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Unable to save your order.");
    order.receipt = { ...result, requestId: submitAttempt.id };
    order.lines = [];
    order.promo = "";
    promoMessage = "";
    submitAttempt = null;
    fields = {};
    view = "receipt";
    saveCart();
    renderCart();
    $(".receipt a, .receipt button", content)?.focus();
  } catch (failure) {
    error.textContent = failure instanceof TypeError || failure.name === "TimeoutError"
      ? "We couldn't reach the restaurant. Check your connection and try again."
      : failure.message;
    error.hidden = false;
  } finally {
    submitting = false;
    controls.forEach((control) => { control.disabled = false; });
  }
});

$("#year").textContent = new Date().getFullYear();

function updateStorefront() {
  const settings = catalog.settings;
  const restaurant = catalog.restaurant;
  $(".promo").hidden = !settings.promoEnabled;
  $(".promo-copy strong").textContent = settings.promoTitle;
  $(".promo-copy p").textContent = settings.promoText;
  $("#copy-promo b").textContent = settings.promoCode;
  $("#copy-promo").setAttribute("aria-label", `Copy promo code ${settings.promoCode}`);
  $(".reviews").hidden = !restaurant.showReviews;
  const cityLine = `${restaurant.city}, ${restaurant.state} ${restaurant.zip}`;
  $("#store-address").replaceChildren(restaurant.street, document.createElement("br"), cityLine);
  $("#location-heading em").textContent = `in ${restaurant.city}.`;
  const address = encodeURIComponent(`${restaurant.street}, ${cityLine}`);
  $("#directions").href = `https://www.google.com/maps/dir/?api=1&destination=${address}`;
  $(".map").title = `Map of Fifth Avenue Pizza at ${restaurant.street}`;
  const mapUrl = `https://maps.google.com/maps?q=${address}&z=14&output=embed`;
  if ($(".map").src !== mapUrl) $(".map").src = mapUrl;
  const phone = $("#store-phone");
  phone.hidden = !restaurant.phone;
  phone.textContent = restaurant.phone;
  if (restaurant.phone) phone.href = `tel:${restaurant.phone.replace(/[^+0-9]/g, "")}`;
  const clock = (value) => {
    const [hours, minutes] = value.split(":");
    return `${Number(hours) % 12 || 12}:${minutes} ${Number(hours) < 12 ? "AM" : "PM"}`;
  };
  for (const group of ["weekday", "weekend"]) {
    $(`[data-hours="${group}"]`).textContent = `${clock(restaurant[group + "Open"])} – ${clock(restaurant[group + "Close"])}`;
  }
  for (const link of $$("[data-delivery-app]")) {
    const url = restaurant[link.dataset.deliveryApp];
    link.hidden = !url;
    if (url) link.href = url;
  }
  $(".delivery-badges").hidden = !$$("[data-delivery-app]").some((link) => !link.hidden);
  $("#ordering-paused").hidden = orderingAvailable();
  if (settings.deliveryEnabled) {
    $(".hero-copy").textContent = `Hand-stretched dough, vine-ripened tomato sauce, and 800°F brick-oven perfection delivered hot to your door in ${settings.deliveryZip}.`;
  } else {
    $(".hero-copy").textContent = "Hand-stretched dough, vine-ripened tomato sauce, and 800°F brick-oven perfection.";
    $("#delivery-highlight").hidden = true;
  }
}

async function readCatalog(path) {
  const response = await fetch(path, { signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error("Menu unavailable.");
  return response.json();
}

async function start() {
  try {
    let offline = false;
    try {
      catalog = await readCatalog("/menu.json");
    } catch {
      const fallback = await readCatalog("/menu-fallback.json");
      catalog = { ...fallback, settings: { ...fallback.settings, orderingEnabled: false } };
      offline = true;
    }
    items = new Map(catalog.items.map((item) => [item.id, item]));
    if (!catalog.categories.some(([key]) => key === category)) category = catalog.categories[0]?.[0];
    if (offline) {
      const notice = $("#ordering-paused");
      notice.textContent = "Showing our standard menu. Online ordering is temporarily unavailable.";
      notice.hidden = false;
      $(".promo").hidden = true;
    } else {
      selectAvailableFulfillment();
      updateStorefront();
      loadCart();
      saveCart();
    }
    tabs.innerHTML = catalog.categories.map(([id, label]) => (
      `<button type="button" data-category="${escapeHtml(id)}">${escapeHtml(label)}</button>`
    )).join("");
    renderMenu();
    if (cart.open) renderCart();
  } catch {
    cards.textContent = "The menu is temporarily unavailable. Refresh the page to try again.";
  }
}

start();
