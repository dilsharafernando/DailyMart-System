import Product from "./Product.js";
import Customer from "./Customer.js";
import Order from "./Order.js";

// LocalStorage keys used to persist POS data in the browser
const KEYS = {
  products: "dm_products",
  customers: "dm_customers",
  orders: "dm_orders"
};

// Default seed products loaded when localStorage has no saved products
const DEFAULT_RAW_PRODUCTS = [
  { id: 1, code: "PRD-001", name: "Samba Rice 1kg", category: "Groceries", price: 240.00, stock: 25 },
  { id: 2, code: "PRD-002", name: "Red Dhal 500g", category: "Groceries", price: 190.00, stock: 18 },
  { id: 3, code: "PRD-003", name: "White Sugar 1kg", category: "Groceries", price: 260.00, stock: 30 },
  { id: 4, code: "PRD-004", name: "Anchor Milk Powder 400g", category: "Groceries", price: 1050.00, stock: 12 },
  { id: 5, code: "PRD-005", name: "Coca-Cola 500ml", category: "Beverages", price: 180.00, stock: 40 },
  { id: 6, code: "PRD-006", name: "Milo Packet 180ml", category: "Beverages", price: 130.00, stock: 35 },
  { id: 7, code: "PRD-007", name: "Mineral Water 1L", category: "Beverages", price: 100.00, stock: 50 },
  { id: 8, code: "PRD-008", name: "Cream Cracker", category: "Snacks", price: 160.00, stock: 20 },
  { id: 9, code: "PRD-009", name: "Chocolate Biscuit", category: "Snacks", price: 150.00, stock: 15 },
  { id: 10, code: "PRD-010", name: "Sunlight Soap 120g", category: "Household", price: 145.00, stock: 22 }
];

// Default seed customers loaded when localStorage has no saved customers
const DEFAULT_RAW_CUSTOMERS = [
  { id: "CUS-001", name: "Nimal Silva", phone: "0771122334", city: "Colombo" },
  { id: "CUS-002", name: "Saduni Perera", phone: "0719988776", city: "Kandy" }
];

// LOGIC: Safely read and parse JSON from localStorage (returns null on error or missing key)
const loadJson = (key) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

// LOGIC: Sequential ID generator (e.g. PRD-001, CUS-001) - finds highest existing number and increments without duplicates
export const generateNextId = (items, prefix, field = "id") => {
  const pattern = new RegExp(`^${prefix}-(\\d+)$`, "i");
  const used = new Set();
  let maxNum = 0;

  for (const item of items) {
    const val = String(item?.[field] ?? "").trim();
    if (!val) continue;
    used.add(val.toUpperCase());
    const match = val.match(pattern);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  }

  let next = maxNum + 1;
  while (used.has(`${prefix}-${String(next).padStart(3, "0")}`)) {
    next += 1;
  }
  return `${prefix}-${String(next).padStart(3, "0")}`;
};

// LOGIC: Shared normalizer that validates PREFIX-XXX IDs and upgrades missing/legacy IDs on startup
const normalizeWithIds = (rawList, prefix, field, createModel) => {
  let changed = false;
  const validPattern = new RegExp(`^${prefix}-\\d+$`, "i");
  const assigned = rawList
    .map((item) => String(item[field] || "").trim())
    .filter((val) => validPattern.test(val))
    .map((val) => ({ [field]: val.toUpperCase() }));

  const list = rawList.map((item, idx) => {
    const existing = String(item[field] || "").trim();
    if (validPattern.test(existing)) {
      return createModel(item, existing.toUpperCase(), idx);
    }
    changed = true;
    const nextId = generateNextId(assigned, prefix, field);
    assigned.push({ [field]: nextId });
    return createModel(item, nextId, idx);
  });

  return { list, changed };
};

// LOGIC: Hydrate application state from localStorage (or seed defaults on first run)
const savedProducts = loadJson(KEYS.products);
const savedCustomers = loadJson(KEYS.customers);
const savedOrders = loadJson(KEYS.orders);

const productInit = normalizeWithIds(
  savedProducts || DEFAULT_RAW_PRODUCTS,
  "PRD",
  "code",
  (p, code, idx) => new Product(p.id ?? idx + 1, code, p.name, p.category, p.price, p.stock)
);

const customerInit = normalizeWithIds(
  savedCustomers || DEFAULT_RAW_CUSTOMERS,
  "CUS",
  "id",
  (c, id) => new Customer(id, c.name, c.phone, c.city)
);

export let products = productInit.list;
export let customers = customerInit.list;

export let orders = (savedOrders || []).map(
  (o) =>
    new Order(
      o.orderId,
      o.date,
      o.customer,
      o.items,
      o.subtotal,
      o.tax,
      o.discount,
      o.total,
      o.cashReceived,
      o.balance,
      o.status
    )
);

// LOGIC: Save individual datasets to localStorage when modified
export const saveProducts = () => localStorage.setItem(KEYS.products, JSON.stringify(products));
export const saveCustomers = () => localStorage.setItem(KEYS.customers, JSON.stringify(customers));
export const saveOrders = () => localStorage.setItem(KEYS.orders, JSON.stringify(orders));

export const saveAllData = () => {
  saveProducts();
  saveCustomers();
  saveOrders();
};

// LOGIC: Replace products/customers/orders arrays (used on delete operations) and persist changes
export const setProducts = (updatedList) => {
  products = updatedList;
  saveProducts();
};

export const setCustomers = (updatedList) => {
  customers = updatedList;
  saveCustomers();
};

export const setOrders = (updatedList) => {
  orders = updatedList;
  saveOrders();
};

// LOGIC: Format numeric price/totals as Sri Lankan Rupees
export const formatCurrency = (amount) => `Rs. ${Number(amount).toFixed(2)}`;

// LOGIC: Persist initial defaults or migrated IDs on startup
if (!savedProducts || productInit.changed) saveProducts();
if (!savedCustomers || customerInit.changed) saveCustomers();
if (!savedOrders) saveOrders();
