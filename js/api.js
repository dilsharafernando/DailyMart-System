const FALLBACK_USD_RATE = 0.0033;

// LOGIC: Fetch live LKR -> USD exchange rate on startup (falls back to static rate if offline)
export const fetchUsdExchangeRate = async (onRateLoaded) => {
  try {
    const response = await fetch("https://open.er-api.com/v6/latest/LKR");
    if (!response.ok) throw new Error("Exchange rate request failed");
    const result = await response.json();
    onRateLoaded(result?.rates?.USD || FALLBACK_USD_RATE);
  } catch {
    onRateLoaded(FALLBACK_USD_RATE);
  }
};

// LOGIC: Build QR code image URL containing order summary for receipt verification
export const getReceiptQrUrl = (order) => {
  const qrData = `DailyMart POS | ${order.orderId} | Customer: ${order.customer} | Total: Rs.${order.total.toFixed(2)}`;
  return `https://api.qrserver.com/v1/create-qr-code/?size=110x110&data=${encodeURIComponent(qrData)}`;
};
