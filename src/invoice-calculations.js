export const money = n => Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const roundTo = (value, places) => { const n = Number(value || 0); const factor = 10 ** places; return Math.round((n + Math.sign(n) * Number.EPSILON * Math.max(1, Math.abs(n))) * factor) / factor; };
export const lineAmount = (qty, rate) => roundTo(roundTo(qty, 3) * roundTo(rate, 2), 2);

export function amountInWords(value) {
  const cents = Math.round(Math.abs(Number(value || 0)) * 100); const n = Math.floor(cents / 100); const paise = cents % 100;
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const two = x => x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ` ${ones[x % 10]}` : ""}`;
  const three = x => `${x >= 100 ? `${ones[Math.floor(x / 100)]} Hundred` : ""}${x % 100 ? `${x >= 100 ? " " : ""}${two(x % 100)}` : ""}`;
  let x = n; const parts = [];
  for (const [size, label] of [[1000000000, "Arab"], [10000000, "Crore"], [100000, "Lakh"], [1000, "Thousand"]]) if (x >= size) { parts.push(`${three(Math.floor(x / size))} ${label}`); x %= size; }
  if (x) parts.push(three(x));
  const rupees = parts.join(" ") || "Zero";
  const paiseText = paise ? ` and ${paise < 20 ? ones[paise] : `${tens[Math.floor(paise / 10)]}${paise % 10 ? ` ${ones[paise % 10]}` : ""}`} Paise` : "";
  return `${Number(value) < 0 ? "Minus " : ""}${rupees} Rupees${paiseText} Only`;
}
