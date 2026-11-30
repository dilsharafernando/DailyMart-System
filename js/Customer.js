// Data model representing a registered customer (used by storage.js and app.js)
export default class Customer {
  id; // Generated Customer ID (e.g. CUS-001)
  name;
  phone;
  city;

  constructor(id, name, phone, city) {
    this.id = id;
    this.name = name;
    this.phone = phone;
    this.city = city;
  }
}
