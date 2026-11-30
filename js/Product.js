// Data model representing a store product item (used by storage.js and app.js)
export default class Product {
  id;
  code; // Generated Product ID (e.g. PRD-001)
  name;
  category;
  price;
  stock;

  constructor(id, code, name, category, price, stock) {
    this.id = id;
    this.code = code;
    this.name = name;
    this.category = category;
    this.price = Number(price);
    this.stock = Number(stock);
  }
}
