// Data model representing a completed or updated POS order
export default class Order {
  orderId; // Generated Order ID (e.g. ORD-123456)
  date;
  customer;
  items;
  subtotal;
  tax;
  discount;
  total;
  cashReceived;
  balance;
  status;

  constructor(orderId, date, customer, items, subtotal, tax, discount, total, cashReceived, balance, status = "Completed") {
    this.orderId = orderId;
    this.date = date;
    this.customer = customer;
    this.items = items;
    this.subtotal = Number(subtotal);
    this.tax = Number(tax);
    this.discount = Number(discount);
    this.total = Number(total);
    this.cashReceived = Number(cashReceived);
    this.balance = Number(balance);
    this.status = status;
  }
}
