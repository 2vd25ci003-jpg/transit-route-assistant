/**
 * Lightweight client-side PDF 1.4 receipt generator (no external dependencies).
 * Produces a valid single-page PDF document for Smart Fare & Pass receipts.
 */

function escapePdfText(input: string): string {
  return input
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

export function downloadPdfReceipt(receipt: {
  orderCode: string;
  itemLabel: string;
  amountInr: number;
  calculatedFareInr?: number;
  totalKm?: number;
  category?: string;
  passengers?: number;
  itinerarySummary?: string | null;
  paidAt: string;
  utrLast4: string;
  payeeName: string;
  passCode?: string;
}): void {
  const lines = [
    "TransitAI - Hubli-Dharwad Smart Fare & Pass Receipt",
    "----------------------------------------------------",
    `Order ID   : ${receipt.orderCode}`,
    `Item       : ${receipt.itemLabel}`,
    ...(receipt.itinerarySummary ? [`Route      : ${receipt.itinerarySummary}`] : []),
    ...(receipt.totalKm ? [`Distance   : ${receipt.totalKm} km`] : []),
    ...(receipt.category ? [`Category   : ${receipt.category} (${receipt.passengers ?? 1} pax)`] : []),
    ...(receipt.calculatedFareInr && receipt.calculatedFareInr !== receipt.amountInr
      ? [`Fare       : INR ${receipt.calculatedFareInr}.00 (Demo charge: INR ${receipt.amountInr}.00)`]
      : [`Amount     : INR ${receipt.amountInr}.00`]),
    `Payee      : ${receipt.payeeName}`,
    `Paid At    : ${receipt.paidAt}`,
    `UTR (Last4): ****${receipt.utrLast4}`,
    ...(receipt.passCode ? [`Pass Code  : ${receipt.passCode}`] : []),
    "----------------------------------------------------",
    "College Demo Project - Manual UPI Verification",
  ];

  const textOps = [
    "BT",
    "/F1 12 Tf",
    "50 750 Td",
    "18 TL",
    ...lines.map((line, i) =>
      i === 0 ? `(${escapePdfText(line)}) Tj` : `T* (${escapePdfText(line)}) Tj`
    ),
    "ET",
  ].join("\n");

  const objs = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${textOps.length} >>\nstream\n${textOps}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objs) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  const blob = new Blob([pdf], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `receipt-${receipt.orderCode}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}
