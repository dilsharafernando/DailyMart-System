import Product from "./Product.js";
import Customer from "./Customer.js";
import Order from "./Order.js";
import {
  products,
  customers,
  orders,
  saveProducts,
  saveCustomers,
  saveOrders,
  setProducts,
  setCustomers,
  setOrders,
  generateNextId,
  formatCurrency
} from "./storage.js";
import { fetchUsdExchangeRate, getReceiptQrUrl } from "./api.js";

// ==================== CONSTANTS & STATE ====================
// Bootstrap Icon mapping per product category
const CATEGORY_ICONS = {
  Groceries: "bi-basket2",
  Beverages: "bi-cup-straw",
  Snacks: "bi-cookie",
  Household: "bi-house-heart"
};

// Runtime billing & UI state for the POS session
const state = {
  cart: [],
  selectedCategory: "All",
  searchQuery: "",
  subtotal: 0,
  taxAmount: 0,
  grandTotal: 0,
  usdRate: 0.0033
};

// ==================== CACHED DOM ELEMENTS ====================
const $ = (id) => document.getElementById(id);

// Cache all DOM nodes once on startup for fast access across handlers
const dom = {
  navBtns: document.querySelectorAll(".nav-btn"),
  views: document.querySelectorAll(".view-section"),
  productGrid: $("product-grid"),
  searchInput: $("search-input"),
  categoryBar: $("category-bar"),
  catBtns: document.querySelectorAll(".cat-btn"),
  cartItems: $("cart-items"),
  subtotal: $("subtotal"),
  taxInput: $("tax-input"),
  taxAmount: $("tax-amount"),
  discountInput: $("discount-input"),
  grandTotal: $("grand-total"),
  usdTotal: $("usd-total"),
  exchangeRateBadge: $("exchange-rate-badge"),
  cashReceived: $("cash-received"),
  balanceAmount: $("balance-amount"),
  billingCustomer: $("billing-customer"),
  clearCartBtn: $("clear-cart-btn"),
  completeSaleBtn: $("complete-sale-btn"),

  productForm: $("product-crud-form"),
  productFormTitle: $("product-form-title"),
  saveProductBtn: $("save-product-btn"),
  cancelProdEditBtn: $("cancel-product-edit"),
  editProductId: $("edit-product-id"),
  prodCode: $("prod-code"),
  prodName: $("prod-name"),
  prodCategory: $("prod-category"),
  prodPrice: $("prod-price"),
  prodStock: $("prod-stock"),
  generateProductIdBtn: $("generate-product-id-btn"),
  prodIdHint: $("prod-id-hint"),
  productsTableBody: $("products-table-body"),

  customerForm: $("customer-crud-form"),
  customerFormTitle: $("customer-form-title"),
  saveCustomerBtn: $("save-customer-btn"),
  cancelCustEditBtn: $("cancel-customer-edit"),
  editCustomerId: $("edit-customer-id"),
  custId: $("cust-id"),
  generateCustomerIdBtn: $("generate-customer-id-btn"),
  custIdHint: $("cust-id-hint"),
  custName: $("cust-name"),
  custPhone: $("cust-phone"),
  custCity: $("cust-city"),
  customersTableBody: $("customers-table-body"),

  orderEditCard: $("order-edit-card"),
  orderForm: $("order-crud-form"),
  editOrderId: $("edit-order-id"),
  displayOrderId: $("display-order-id"),
  editOrderCustomer: $("edit-order-customer"),
  editOrderStatus: $("edit-order-status"),
  editOrderDiscount: $("edit-order-discount"),
  cancelOrderEditBtn: $("cancel-order-edit"),
  ordersTableBody: $("orders-table-body"),

  receiptModal: $("receipt-modal"),
  recOrderId: $("rec-order-id"),
  recDate: $("rec-date"),
  recCustomer: $("rec-customer"),
  recItemsBody: $("rec-items-body"),
  recTotals: $("rec-totals"),
  recQrImg: $("rec-qr-img"),
  closeReceiptBtn: $("close-receipt-btn")
};

// ==================== HELPERS ====================
// LOGIC: Escape HTML characters before inserting user values into innerHTML
const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const getCategoryIcon = (category) => CATEGORY_ICONS[category] || "bi-box-seam";

// LOGIC: Toggle Product/Customer form headings and buttons between Add and Edit modes
const setFormMode = (titleEl, btnEl, cancelBtn, isEdit, label, createIcon) => {
  const icon = isEdit ? "bi-pencil-square" : createIcon;
  const prefix = isEdit ? "Update" : "Add New";
  const btnText = isEdit ? `Update ${label}` : `Save ${label}`;
  titleEl.innerHTML = `<i class="bi ${icon}"></i> ${prefix} ${label}`;
  btnEl.innerHTML = `<i class="bi bi-check2-circle"></i> ${btnText}`;
  cancelBtn.classList.toggle("hidden", !isEdit);
};

// ==================== POS BILLING & CART ====================
// LOGIC: Compute change/balance from cash received and highlight negative vs positive balance
const calculateBalance = () => {
  const cash = parseFloat(dom.cashReceived.value) || 0;
  const balance = cash - state.grandTotal;
  dom.balanceAmount.textContent = formatCurrency(balance);
  dom.balanceAmount.style.color = balance < 0 ? "#fb7185" : "#34d399";
};

// LOGIC: Calculate subtotal, tax amount, capped discount, final bill (LKR & USD), and cash balance
const updateTotals = () => {
  state.subtotal = state.cart.reduce((sum, item) => sum + item.price * item.qty, 0);

  const taxRate = Math.max(0, parseFloat(dom.taxInput.value) || 0);
  state.taxAmount = (state.subtotal * taxRate) / 100;

  const maxDiscount = state.subtotal + state.taxAmount;
  const discount = Math.min(maxDiscount, Math.max(0, parseFloat(dom.discountInput.value) || 0));

  state.grandTotal = maxDiscount - discount;

  dom.subtotal.textContent = formatCurrency(state.subtotal);
  dom.taxAmount.textContent = formatCurrency(state.taxAmount);
  dom.grandTotal.textContent = formatCurrency(state.grandTotal);
  dom.usdTotal.textContent = `$ ${(state.grandTotal * state.usdRate).toFixed(2)}`;

  calculateBalance();
};

// LOGIC: Filter products by category & search (name or ID), subtract cart qty, and render cards
const renderProducts = () => {
  const query = state.searchQuery.toLowerCase();
  const filtered = products.filter((p) => {
    const matchesCat = state.selectedCategory === "All" || p.category === state.selectedCategory;
    const matchesSearch =
      !query || p.name.toLowerCase().includes(query) || String(p.code).toLowerCase().includes(query);
    return matchesCat && matchesSearch;
  });

  if (filtered.length === 0) {
    dom.productGrid.innerHTML = `<p class="empty-msg">No matching products found.</p>`;
    return;
  }

  const cartQtyById = new Map(state.cart.map((item) => [String(item.id), item.qty]));
  const fragment = document.createDocumentFragment();

  for (const product of filtered) {
    const availableStock = product.stock - (cartQtyById.get(String(product.id)) || 0);
    let stockClass = "product-stock";
    let stockLabel = `In Stock: ${availableStock}`;

    if (availableStock <= 0) {
      stockClass += " no-stock-text";
      stockLabel = "Out of Stock";
    } else if (availableStock <= 5) {
      stockClass += " low-stock-text";
      stockLabel = `Low Stock: ${availableStock}`;
    }

    const card = document.createElement("div");
    card.className = `product-card ${availableStock <= 0 ? "out-of-stock" : ""}`;
    if (availableStock > 0) card.dataset.productId = product.id;

    card.innerHTML = `
      <div>
        <div class="card-icon-badge">
          <i class="bi ${getCategoryIcon(product.category)}"></i>
        </div>
        <h3>${escapeHtml(product.name)}</h3>
        <span class="product-stock">ID: ${escapeHtml(product.code)}</span>
      </div>
      <div>
        <div class="product-price">${formatCurrency(product.price)}</div>
        <div class="${stockClass}">${stockLabel}</div>
      </div>
    `;
    fragment.appendChild(card);
  }

  dom.productGrid.replaceChildren(fragment);
};

// LOGIC: Render current bill cart rows using DocumentFragment
const renderCart = () => {
  if (state.cart.length === 0) {
    dom.cartItems.innerHTML = `<p class="empty-msg">No items in cart</p>`;
    updateTotals();
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const item of state.cart) {
    const row = document.createElement("div");
    row.className = "cart-item";
    row.innerHTML = `
      <div class="cart-item-info">
        <h4>${escapeHtml(item.name)}</h4>
        <span>${formatCurrency(item.price)} x ${item.qty} = <strong>${formatCurrency(item.price * item.qty)}</strong></span>
      </div>
      <div class="qty-controls">
        <button class="qty-btn" data-action="dec" data-id="${escapeHtml(item.id)}">-</button>
        <span>${item.qty}</span>
        <button class="qty-btn" data-action="inc" data-id="${escapeHtml(item.id)}">+</button>
        <button class="remove-btn" data-action="remove" data-id="${escapeHtml(item.id)}" title="Remove">
          <i class="bi bi-trash3"></i>
        </button>
      </div>
    `;
    fragment.appendChild(row);
  }

  dom.cartItems.replaceChildren(fragment);
  updateTotals();
};

// LOGIC: Remove item from cart and refresh cart + product stock display
const removeFromCart = (productId) => {
  state.cart = state.cart.filter((i) => String(i.id) !== String(productId));
  renderCart();
  renderProducts();
};

// LOGIC: Add product to cart (or increment quantity) while enforcing available stock limits
const addToCart = (productId) => {
  const product = products.find((p) => String(p.id) === String(productId));
  if (!product || product.stock <= 0) return;

  const existing = state.cart.find((item) => String(item.id) === String(productId));
  if (existing) {
    if (existing.qty >= product.stock) {
      alert(`Only ${product.stock} units available!`);
      return;
    }
    existing.qty += 1;
  } else {
    state.cart.push({ id: product.id, name: product.name, price: product.price, qty: 1 });
  }

  renderCart();
  renderProducts();
};

// LOGIC: Increment/decrement cart item quantity (+1 / -1) or remove if quantity reaches 0
const updateQty = (productId, delta) => {
  const item = state.cart.find((i) => String(i.id) === String(productId));
  const product = products.find((p) => String(p.id) === String(productId));
  if (!item || !product) return;

  const nextQty = item.qty + delta;
  if (nextQty <= 0) {
    removeFromCart(productId);
  } else if (nextQty <= product.stock) {
    item.qty = nextQty;
    renderCart();
    renderProducts();
  } else {
    alert(`Maximum available stock is ${product.stock}.`);
  }
};

const clearCartState = () => {
  state.cart = [];
  dom.discountInput.value = 0;
  dom.cashReceived.value = "";
  renderCart();
  renderProducts();
};

// ==================== PRODUCTS CRUD + AUTO ID ====================
// LOGIC: Auto-generate next sequential Product ID (PRD-001, PRD-002...)
const fillNextProductId = () => {
  const nextId = generateNextId(products, "PRD", "code");
  dom.prodCode.value = nextId;
  dom.prodIdHint.textContent = `Auto-generated Product ID (${nextId})`;
  dom.prodIdHint.style.color = "#5eead4";
};

// LOGIC: Render Products CRUD table rows
const renderProductsTable = () => {
  const fragment = document.createDocumentFragment();
  for (const p of products) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${escapeHtml(p.code)}</strong></td>
      <td>${escapeHtml(p.name)}</td>
      <td>${escapeHtml(p.category)}</td>
      <td>${formatCurrency(p.price)}</td>
      <td>${p.stock}</td>
      <td>
        <button class="action-btn edit-btn" data-action="edit" data-id="${escapeHtml(p.id)}"><i class="bi bi-pencil-square"></i> Edit</button>
        <button class="action-btn del-btn" data-action="delete" data-id="${escapeHtml(p.id)}"><i class="bi bi-trash3"></i> Delete</button>
      </td>
    `;
    fragment.appendChild(tr);
  }
  dom.productsTableBody.replaceChildren(fragment);
};

const resetProductForm = () => {
  dom.productForm.reset();
  dom.editProductId.value = "";
  setFormMode(dom.productFormTitle, dom.saveProductBtn, dom.cancelProdEditBtn, false, "Product", "bi-plus-circle");
  fillNextProductId();
};

// LOGIC: Populate Product form for editing an existing product
const editProduct = (id) => {
  const p = products.find((item) => String(item.id) === String(id));
  if (!p) return;

  dom.editProductId.value = p.id;
  dom.prodCode.value = p.code;
  dom.prodName.value = p.name;
  dom.prodCategory.value = p.category;
  dom.prodPrice.value = p.price;
  dom.prodStock.value = p.stock;
  dom.prodIdHint.textContent = `Editing Product ID (${p.code})`;
  dom.prodIdHint.style.color = "#94a3b8";

  setFormMode(dom.productFormTitle, dom.saveProductBtn, dom.cancelProdEditBtn, true, "Product", "bi-plus-circle");
};

// LOGIC: Delete product and remove it from active cart if present
const deleteProduct = (id) => {
  if (!confirm("Delete this product?")) return;
  setProducts(products.filter((p) => String(p.id) !== String(id)));
  state.cart = state.cart.filter((item) => String(item.id) !== String(id));
  if (!dom.editProductId.value) fillNextProductId();
  renderCart();
  renderProductsTable();
  renderProducts();
};

// ==================== CUSTOMERS CRUD + AUTO ID ====================
// LOGIC: Auto-generate next sequential Customer ID (CUS-001, CUS-002...)
const fillNextCustomerId = () => {
  const nextId = generateNextId(customers, "CUS", "id");
  dom.custId.value = nextId;
  dom.custIdHint.textContent = `Auto-generated Customer ID (${nextId})`;
  dom.custIdHint.style.color = "#5eead4";
};

// LOGIC: Populate POS billing customer selector while preserving current selection if still valid
const populateCustomerDropdown = () => {
  const currentVal = dom.billingCustomer.value;
  const fragment = document.createDocumentFragment();

  const walkInOpt = document.createElement("option");
  walkInOpt.value = "Customer";
  walkInOpt.textContent = "Customer";
  fragment.appendChild(walkInOpt);

  for (const c of customers) {
    const opt = document.createElement("option");
    opt.value = `${c.name} (${c.phone})`;
    opt.textContent = `${c.id} - ${c.name} (${c.phone})`;
    fragment.appendChild(opt);
  }

  dom.billingCustomer.replaceChildren(fragment);
  const stillExists = Array.from(dom.billingCustomer.options).some((o) => o.value === currentVal);
  dom.billingCustomer.value = stillExists ? currentVal : "Walk-in Customer";
};

// LOGIC: Render Customers CRUD table rows
const renderCustomersTable = () => {
  const fragment = document.createDocumentFragment();
  for (const c of customers) {
    const safeId = escapeHtml(c.id);
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${safeId}</strong></td>
      <td>${escapeHtml(c.name)}</td>
      <td>${escapeHtml(c.phone)}</td>
      <td>${escapeHtml(c.city)}</td>
      <td>
        <button class="action-btn edit-btn" data-action="edit" data-id="${safeId}"><i class="bi bi-pencil-square"></i> Edit</button>
        <button class="action-btn del-btn" data-action="delete" data-id="${safeId}"><i class="bi bi-trash3"></i> Delete</button>
      </td>
    `;
    fragment.appendChild(tr);
  }
  dom.customersTableBody.replaceChildren(fragment);
};

const resetCustomerForm = () => {
  dom.customerForm.reset();
  dom.editCustomerId.value = "";
  setFormMode(dom.customerFormTitle, dom.saveCustomerBtn, dom.cancelCustEditBtn, false, "Customer", "bi-person-plus");
  fillNextCustomerId();
};

// LOGIC: Populate Customer form for editing an existing customer
const editCustomer = (id) => {
  const c = customers.find((item) => String(item.id) === String(id));
  if (!c) return;

  dom.editCustomerId.value = c.id;
  dom.custId.value = c.id;
  dom.custName.value = c.name;
  dom.custPhone.value = c.phone;
  dom.custCity.value = c.city;
  dom.custIdHint.textContent = `Editing Customer ID (${c.id})`;
  dom.custIdHint.style.color = "#94a3b8";

  setFormMode(dom.customerFormTitle, dom.saveCustomerBtn, dom.cancelCustEditBtn, true, "Customer", "bi-person-plus");
};

// LOGIC: Delete customer and refresh table + POS customer dropdown
const deleteCustomer = (id) => {
  if (!confirm("Delete this customer?")) return;
  setCustomers(customers.filter((c) => String(c.id) !== String(id)));
  if (!dom.editCustomerId.value) fillNextCustomerId();
  renderCustomersTable();
  populateCustomerDropdown();
};

// ==================== ORDERS CRUD & RECEIPT QR MODAL ====================
// LOGIC: Populate printable receipt modal with order items, totals, and QR verification image
const showReceipt = (order) => {
  dom.recOrderId.textContent = `Order ID: ${order.orderId}`;
  dom.recDate.textContent = `Date: ${order.date}`;
  dom.recCustomer.textContent = `Customer: ${order.customer}`;

  const fragment = document.createDocumentFragment();
  for (const item of order.items) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(item.name)}</td>
      <td>${item.qty}</td>
      <td>${(item.price * item.qty).toFixed(2)}</td>
    `;
    fragment.appendChild(tr);
  }
  dom.recItemsBody.replaceChildren(fragment);

  dom.recTotals.innerHTML = `
    <div>Subtotal: <strong>${formatCurrency(order.subtotal)}</strong></div>
    <div>Tax: <strong>${formatCurrency(order.tax)}</strong></div>
    <div>Discount: <strong>-${formatCurrency(order.discount)}</strong></div>
    <div>Final Bill: <strong>${formatCurrency(order.total)}</strong></div>
    <div>Cash Paid: <strong>${formatCurrency(order.cashReceived)}</strong></div>
    <div>Balance: <strong>${formatCurrency(order.balance)}</strong></div>
  `;

  dom.recQrImg.src = getReceiptQrUrl(order);
  dom.receiptModal.classList.remove("hidden");
};

// LOGIC: Render Order History table rows
const renderOrdersTable = () => {
  if (orders.length === 0) {
    dom.ordersTableBody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:#94a3b8;">No orders recorded yet.</td></tr>`;
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const o of orders) {
    const itemSummary = o.items.map((i) => `${escapeHtml(i.name)} (x${i.qty})`).join(", ");
    const safeOrderId = escapeHtml(o.orderId);
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${safeOrderId}</strong></td>
      <td>${escapeHtml(o.date)}</td>
      <td>${escapeHtml(o.customer)}</td>
      <td>${itemSummary}</td>
      <td>${formatCurrency(o.total)}</td>
      <td><span class="status-badge">${escapeHtml(o.status)}</span></td>
      <td>
        <button class="action-btn view-rec-btn" data-action="receipt" data-id="${safeOrderId}"><i class="bi bi-receipt"></i> Receipt</button>
        <button class="action-btn edit-btn" data-action="edit" data-id="${safeOrderId}"><i class="bi bi-pencil-square"></i> Edit</button>
        <button class="action-btn del-btn" data-action="delete" data-id="${safeOrderId}"><i class="bi bi-trash3"></i> Delete</button>
      </td>
    `;
    fragment.appendChild(tr);
  }
  dom.ordersTableBody.replaceChildren(fragment);
};

const viewOrderReceipt = (orderId) => {
  const order = orders.find((o) => o.orderId === orderId);
  if (order) showReceipt(order);
};

// LOGIC: Open Order Edit card with selected order's details
const editOrder = (orderId) => {
  const order = orders.find((o) => o.orderId === orderId);
  if (!order) return;

  dom.editOrderId.value = order.orderId;
  dom.displayOrderId.value = order.orderId;
  dom.editOrderCustomer.value = order.customer;
  dom.editOrderStatus.value = order.status;
  dom.editOrderDiscount.value = order.discount;

  dom.orderEditCard.classList.remove("hidden");
  dom.orderEditCard.scrollIntoView({ behavior: "smooth" });
};

const deleteOrder = (orderId) => {
  if (!confirm("Delete this order record?")) return;
  setOrders(orders.filter((o) => o.orderId !== orderId));
  renderOrdersTable();
};

// ==================== NAVIGATION & EVENT LISTENERS ====================
// LOGIC: Map each tab view ID to the render/init function needed when opened
const VIEW_RENDERERS = {
  "pos-view": () => {
    populateCustomerDropdown();
    renderProducts();
  },
  "products-view": () => {
    if (!dom.editProductId.value && !dom.prodCode.value.trim()) fillNextProductId();
    renderProductsTable();
  },
  "customers-view": () => {
    if (!dom.editCustomerId.value && !dom.custId.value.trim()) fillNextCustomerId();
    renderCustomersTable();
  },
  "orders-view": renderOrdersTable
};

// LOGIC: Switch active view tab and render only the selected view
dom.navBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const viewId = btn.dataset.view;
    dom.navBtns.forEach((b) => b.classList.toggle("active", b === btn));
    dom.views.forEach((s) => s.classList.toggle("active-view", s.id === viewId));
    VIEW_RENDERERS[viewId]?.();
  });
});

// LOGIC: Event delegation for clicking product cards to add items to cart
dom.productGrid.addEventListener("click", (e) => {
  const card = e.target.closest(".product-card[data-product-id]");
  if (card) addToCart(card.dataset.productId);
});

// LOGIC: Event delegation for cart +, -, and remove buttons
dom.cartItems.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const { id, action } = btn.dataset;

  if (action === "inc") updateQty(id, 1);
  else if (action === "dec") updateQty(id, -1);
  else if (action === "remove") removeFromCart(id);
});

// LOGIC: Live search & category filter listeners
dom.searchInput.addEventListener("input", (e) => {
  state.searchQuery = e.target.value.trim();
  renderProducts();
});

dom.categoryBar.addEventListener("click", (e) => {
  const btn = e.target.closest(".cat-btn");
  if (!btn) return;
  dom.catBtns.forEach((b) => b.classList.toggle("active", b === btn));
  state.selectedCategory = btn.dataset.category;
  renderProducts();
});

dom.taxInput.addEventListener("input", updateTotals);
dom.discountInput.addEventListener("input", updateTotals);
dom.cashReceived.addEventListener("input", calculateBalance);
dom.clearCartBtn.addEventListener("click", clearCartState);

// LOGIC: Complete Sale -> validate cash, create Order, deduct product stock, save to localStorage, show receipt
dom.completeSaleBtn.addEventListener("click", () => {
  if (state.cart.length === 0) {
    alert("Cart is empty!");
    return;
  }

  const cashReceived = parseFloat(dom.cashReceived.value) || 0;
  if (cashReceived < state.grandTotal) {
    alert("Insufficient cash received!");
    return;
  }

  const productById = new Map(products.map((p) => [String(p.id), p]));
  const newOrder = new Order(
    `ORD-${Date.now().toString().slice(-6)}`,
    new Date().toLocaleString(),
    dom.billingCustomer.value,
    state.cart.map((item) => ({ ...item })),
    state.subtotal,
    state.taxAmount,
    parseFloat(dom.discountInput.value) || 0,
    state.grandTotal,
    cashReceived,
    cashReceived - state.grandTotal,
    "Completed"
  );

  orders.unshift(newOrder);

  for (const cartItem of state.cart) {
    const product = productById.get(String(cartItem.id));
    if (product) product.stock = Math.max(0, product.stock - cartItem.qty);
  }

  saveProducts();
  saveOrders();
  showReceipt(newOrder);

  clearCartState();
  renderProductsTable();
  renderOrdersTable();
});

dom.generateProductIdBtn.addEventListener("click", fillNextProductId);
dom.cancelProdEditBtn.addEventListener("click", resetProductForm);

// LOGIC: Event delegation for Product table Edit & Delete buttons
dom.productsTableBody.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  if (btn.dataset.action === "edit") editProduct(btn.dataset.id);
  else if (btn.dataset.action === "delete") deleteProduct(btn.dataset.id);
});

// LOGIC: Create or update product on form submit (with duplicate Product ID check)
dom.productForm.addEventListener("submit", (e) => {
  e.preventDefault();

  const editId = dom.editProductId.value;
  const code = dom.prodCode.value.trim().toUpperCase();
  const name = dom.prodName.value.trim();
  const category = dom.prodCategory.value;
  const price = parseFloat(dom.prodPrice.value);
  const stock = parseInt(dom.prodStock.value, 10);

  const duplicate = products.some(
    (p) => String(p.code).toUpperCase() === code && String(p.id) !== String(editId)
  );
  if (duplicate) {
    alert("Product ID already exists!");
    return;
  }

  if (editId) {
    const product = products.find((p) => String(p.id) === String(editId));
    if (product) {
      product.code = code;
      product.name = name;
      product.category = category;
      product.price = price;
      product.stock = stock;
    }
  } else {
    products.push(new Product(Date.now(), code, name, category, price, stock));
  }

  resetProductForm();
  saveProducts();
  renderProductsTable();
  renderProducts();
});

dom.generateCustomerIdBtn.addEventListener("click", fillNextCustomerId);
dom.cancelCustEditBtn.addEventListener("click", resetCustomerForm);

// LOGIC: Event delegation for Customer table Edit & Delete buttons
dom.customersTableBody.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  if (btn.dataset.action === "edit") editCustomer(btn.dataset.id);
  else if (btn.dataset.action === "delete") deleteCustomer(btn.dataset.id);
});

// LOGIC: Create or update customer on form submit (with duplicate Customer ID check)
dom.customerForm.addEventListener("submit", (e) => {
  e.preventDefault();

  const editId = dom.editCustomerId.value;
  const custId = dom.custId.value.trim().toUpperCase();
  const name = dom.custName.value.trim();
  const phone = dom.custPhone.value.trim();
  const city = dom.custCity.value.trim();

  const duplicate = customers.some(
    (c) => String(c.id).toUpperCase() === custId && String(c.id) !== String(editId)
  );
  if (duplicate) {
    alert("Customer ID already exists!");
    return;
  }

  if (editId) {
    const cust = customers.find((c) => String(c.id) === String(editId));
    if (cust) {
      cust.id = custId;
      cust.name = name;
      cust.phone = phone;
      cust.city = city;
    }
  } else {
    customers.push(new Customer(custId, name, phone, city));
  }

  resetCustomerForm();
  saveCustomers();
  renderCustomersTable();
  populateCustomerDropdown();
});

dom.closeReceiptBtn.addEventListener("click", () => {
  dom.receiptModal.classList.add("hidden");
});

// LOGIC: Event delegation for Order table Receipt, Edit, and Delete buttons
dom.ordersTableBody.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const { id, action } = btn.dataset;

  if (action === "receipt") viewOrderReceipt(id);
  else if (action === "edit") editOrder(id);
  else if (action === "delete") deleteOrder(id);
});

// LOGIC: Update order customer/status/discount and recalculate total & balance
dom.orderForm.addEventListener("submit", (e) => {
  e.preventDefault();

  const orderId = dom.editOrderId.value;
  const order = orders.find((o) => o.orderId === orderId);
  if (!order) return;

  const newDiscount = Math.max(0, parseFloat(dom.editOrderDiscount.value) || 0);
  order.customer = dom.editOrderCustomer.value.trim();
  order.status = dom.editOrderStatus.value;
  order.discount = newDiscount;
  order.total = Math.max(0, order.subtotal + order.tax - newDiscount);
  order.balance = order.cashReceived - order.total;

  saveOrders();
  renderOrdersTable();
  dom.orderEditCard.classList.add("hidden");
});

dom.cancelOrderEditBtn.addEventListener("click", () => {
  dom.orderEditCard.classList.add("hidden");
});

// ==================== KEYBOARD SHORTCUTS & STARTUP ====================
// LOGIC: Global POS shortcuts (F2 = focus search, F9 = complete sale)
document.addEventListener("keydown", (e) => {
  if (e.key === "F2") {
    e.preventDefault();
    dom.searchInput.focus();
  } else if (e.key === "F9") {
    e.preventDefault();
    dom.completeSaleBtn.click();
  }
});

// LOGIC: Fetch live LKR -> USD rate on startup and update POS totals
fetchUsdExchangeRate((rate) => {
  state.usdRate = rate;
  dom.exchangeRateBadge.textContent = `(1 LKR = $${rate.toFixed(5)})`;
  updateTotals();
});

// LOGIC: Initial startup population for IDs, dropdowns, product grid, and CRUD tables
fillNextProductId();
fillNextCustomerId();
populateCustomerDropdown();
renderProducts();
renderProductsTable();
renderCustomersTable();
renderOrdersTable();
