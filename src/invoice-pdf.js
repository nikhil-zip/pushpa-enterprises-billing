import { jsPDF } from "jspdf";
import { amountInWords, lineAmount, money } from "./invoice-calculations.js";

export function makeInvoicePdf(inv, company) {
  const doc = new jsPDF({ unit: "mm", format: "a4" }); const left = 17; const right = 193; let y = 18;
  const drawPageBorder = () => doc.rect(10, 10, 190, 277);
  drawPageBorder();
  doc.setFont("helvetica", "bold"); doc.setFontSize(16); doc.text("INVOICE", 105, y, { align: "center" }); y += 9;
  doc.setFontSize(13); doc.text(company.name, 105, y, { align: "center" }); y += 6; doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  [company.address, `Mob. No.: ${company.phone}`, `GSTIN: ${company.gstin}`].forEach(line => { doc.text(line, 105, y, { align: "center", maxWidth: 180 }); y += 5; });
  y += 4; doc.line(left, y, right, y); y += 8; doc.text(`Invoice No.: ${inv.invoice_no || "DRAFT"}`, left, y); doc.text(`Date: ${new Date(`${inv.date}T00:00:00`).toLocaleDateString("en-IN")}`, right, y, { align: "right" }); y += 9;
  doc.setFont("helvetica", "bold"); doc.text("Bill To:", left, y); doc.setFont("helvetica", "normal"); y += 5;
  const customer = doc.splitTextToSize(`${inv.customer_name || "Customer name"}${inv.customer_address ? `\n${inv.customer_address}` : ""}`, 175); doc.text(customer, left, y); y += customer.length * 4.5 + 5;
  const cols = [left, 29, 96, 122, 140, 160, right]; const widths = [12, 67, 26, 18, 20, 33];
  const drawHeader = () => { doc.setFont("helvetica", "bold"); doc.setFontSize(8); ["S.No.", "Description of Goods", "Size", "Qty.", "Rate (INR)", "Amount (INR)"].forEach((t, i) => doc.text(t, cols[i] + 1, y)); y += 3; doc.line(left, y, right, y); y += 5; doc.setFont("helvetica", "normal"); };
  drawHeader(); doc.setFontSize(8);
  (inv.items || []).forEach((it, i) => {
    const desc = doc.splitTextToSize(it.description || "—", widths[1] - 3); const size = doc.splitTextToSize(it.size || "—", widths[2] - 3); const height = Math.max(desc.length, size.length, 1) * 4 + 4;
    if (y + height > 265) { doc.addPage(); drawPageBorder(); y = 18; drawHeader(); }
    doc.text(String(i + 1), cols[0] + 2, y); doc.text(desc, cols[1] + 1, y); doc.text(size, cols[2] + 1, y); doc.text(`${it.qty || 0} ${it.unit || ""}`, cols[3] + 1, y); doc.text(money(it.rate), cols[4] + 1, y); doc.text(money(lineAmount(it.qty, it.rate)), cols[5] + 1, y);
    y += height; doc.line(left, y - 2, right, y - 2);
  });
  if (y + 80 > 277) { doc.addPage(); drawPageBorder(); y = 18; }
  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.text("TOTAL", 160, y + 5, { align: "right" }); doc.text(`INR ${money(inv.total)}`, right, y + 5, { align: "right" }); y += 14;
  doc.setFontSize(9); doc.text(`Total Amount: INR ${money(inv.total)}`, left, y); y += 6; doc.setFont("helvetica", "normal");
  const words = doc.splitTextToSize(`Amount in Words: ${amountInWords(inv.total)}`, 175); doc.text(words, left, y); y += words.length * 5 + 15;
  doc.setFont("helvetica", "bold"); doc.text(`For ${company.name}`, right, y, { align: "right" }); y += 22; doc.setFont("helvetica", "normal"); doc.text("Authorized Signatory", right, y, { align: "right" }); doc.text("(Sign & Stamp)", right, y + 5, { align: "right" });
  return doc;
}
