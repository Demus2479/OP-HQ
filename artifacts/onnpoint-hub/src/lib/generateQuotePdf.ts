import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

interface QuoteService {
  name: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

interface QuotePdfData {
  quoteRef?: string;
  projectTitle: string;
  clientName?: string;
  clientEmail?: string;
  clientAddress?: string;
  siteAddress?: string;
  planningRef?: string;
  dueDate?: string;
  description?: string;
  notes?: string;
  services: QuoteService[];
  valueGbp?: number | null;
  vatRate?: number;
  companyName?: string;
  tagline?: string;
  legalEntityName?: string;
  companyAddress?: string;
  companyPhone?: string;
  companyEmail?: string;
  companyWebsite?: string;
  vatNumber?: string;
  defaultPaymentTerms?: string;
  expiresAt?: Date;
  logoDataUrl?: string;
  signedByName?: string;
  signedAt?: Date;
  signatureDataUrl?: string;
  invoicingName?: string;
  invoicingCompany?: string;
  invoicingEmail?: string;
  invoicingPhone?: string;
  invoicingAddress?: string;
}

export async function fetchLogoDataUrl(logoObjectPath: string, apiBase = ""): Promise<string | undefined> {
  try {
    const resp = await fetch(`${apiBase}/api/storage${logoObjectPath}`);
    if (!resp.ok) return undefined;
    const blob = await resp.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return undefined;
  }
}

export function generateQuotePdf(data: QuotePdfData): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210;
  const margin = 20;
  const contentW = W - margin * 2;
  let y = 0;

  const red = [185, 28, 28] as [number, number, number];
  const slate900 = [15, 23, 42] as [number, number, number];
  const slate500 = [100, 116, 139] as [number, number, number];
  const slate200 = [226, 232, 240] as [number, number, number];
  const white = [255, 255, 255] as [number, number, number];

  // White header with red accent strip at bottom
  doc.setFillColor(...white);
  doc.rect(0, 0, W, 42, "F");
  doc.setFillColor(...red);
  doc.rect(0, 39, W, 3, "F");

  if (data.logoDataUrl) {
    try {
      doc.addImage(data.logoDataUrl, "PNG", margin, 5, 0, 30, undefined, "FAST");
    } catch {
      doc.setTextColor(...slate900);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(20);
      doc.text(data.companyName || "Onn Point Civil Engineering", margin, 18);
      if (data.tagline) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(...slate500);
        doc.text(data.tagline, margin, 25);
      }
    }
  } else {
    doc.setTextColor(...slate900);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.text(data.companyName || "Onn Point Civil Engineering", margin, 18);
    if (data.tagline) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...slate500);
      doc.text(data.tagline, margin, 25);
    }
  }

  doc.setTextColor(...slate900);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("FEE PROPOSAL", W - margin, 17, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...slate500);
  if (data.quoteRef) doc.text(data.quoteRef, W - margin, 24, { align: "right" });
  const today = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  doc.text(`Date: ${today}`, W - margin, 30, { align: "right" });
  if (data.expiresAt) {
    doc.text(`Expires: ${data.expiresAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`, W - margin, 36, { align: "right" });
  }

  y = 54;

  doc.setTextColor(...slate900);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("PREPARED FOR", margin, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  y += 6;
  if (data.clientName) { doc.text(data.clientName, margin, y); y += 5; }
  if (data.clientEmail) { doc.setTextColor(...slate500); doc.setFontSize(9); doc.text(data.clientEmail, margin, y); doc.setTextColor(...slate900); doc.setFontSize(10); y += 5; }
  if (data.clientAddress) { doc.setTextColor(...slate500); doc.setFontSize(9); const lines = doc.splitTextToSize(data.clientAddress, 80); doc.text(lines, margin, y); y += lines.length * 4.5; }

  const rightCol = margin + contentW / 2;
  let ry = 54;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...slate900);
  doc.text("PROJECT DETAILS", rightCol, ry); ry += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(data.projectTitle, rightCol, ry); ry += 5;
  if (data.quoteRef) {
    doc.setFontSize(9);
    doc.setTextColor(...slate500);
    doc.text(`Ref No: ${data.quoteRef}`, rightCol, ry); ry += 5;
    doc.setTextColor(...slate900);
    doc.setFontSize(10);
  }
  if (data.siteAddress) {
    doc.setFontSize(9);
    doc.setTextColor(...slate500);
    doc.text("Site:", rightCol, ry); ry += 4.5;
    const slines = doc.splitTextToSize(data.siteAddress, 80);
    doc.text(slines, rightCol, ry); ry += slines.length * 4.5;
    doc.setTextColor(...slate900);
    doc.setFontSize(10);
  }
  if (data.planningRef) { doc.setFontSize(9); doc.setTextColor(...slate500); doc.text(`Planning Ref: ${data.planningRef}`, rightCol, ry); ry += 5; doc.setTextColor(...slate900); doc.setFontSize(10); }
  if (data.dueDate) { doc.setFontSize(9); doc.setTextColor(...slate500); doc.text(`Programme: ${new Date(data.dueDate).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`, rightCol, ry); }

  y = Math.max(y, ry) + 10;

  doc.setDrawColor(...slate200);
  doc.setLineWidth(0.3);
  doc.line(margin, y, W - margin, y);
  y += 10;

  if (data.description) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...slate900);
    doc.text("SCOPE OF SERVICES", margin, y); y += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...slate500);
    const dlines = doc.splitTextToSize(data.description, contentW);
    doc.text(dlines, margin, y); y += dlines.length * 4.5 + 8;
    doc.setTextColor(...slate900);
  }

  const hasFeeTable = data.services.length > 0;
  const vatRate = data.vatRate ?? 20;
  const totalFee = hasFeeTable
    ? data.services.reduce((s, r) => s + r.lineTotal, 0)
    : (data.valueGbp || 0);

  if (hasFeeTable) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...slate900);
    doc.text("FEE SCHEDULE", margin, y); y += 4;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [["Service", "Qty", "Unit Rate", "Total"]],
      body: data.services.map(s => [
        s.name,
        s.qty.toString(),
        `£${s.unitPrice.toLocaleString("en-GB", { minimumFractionDigits: 2 })}`,
        `£${s.lineTotal.toLocaleString("en-GB", { minimumFractionDigits: 2 })}`,
      ]),
      headStyles: { fillColor: red, textColor: white, fontStyle: "bold", fontSize: 9 },
      bodyStyles: { fontSize: 9, textColor: slate900 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: { 0: { cellWidth: contentW * 0.52 }, 1: { cellWidth: contentW * 0.1, halign: "center" }, 2: { cellWidth: contentW * 0.19, halign: "right" }, 3: { cellWidth: contentW * 0.19, halign: "right" } },
      theme: "plain",
      tableLineColor: slate200,
      tableLineWidth: 0.2,
    });

    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;

    doc.setFillColor(248, 250, 252);
    doc.rect(W - margin - 70, y, 70, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...slate900);
    doc.text("Total Fee (ex. VAT)", W - margin - 68, y + 5.5);
    doc.text(`£${totalFee.toLocaleString("en-GB", { minimumFractionDigits: 2 })}`, W - margin - 2, y + 5.5, { align: "right" });

    y += 8;

    doc.setFillColor(...red);
    doc.rect(W - margin - 70, y, 70, 9, "F");
    doc.setTextColor(...white);
    doc.setFontSize(10.5);
    doc.text(`VAT (${vatRate}%)`, W - margin - 68, y + 6);
    doc.text(`£${(totalFee * vatRate / 100).toLocaleString("en-GB", { minimumFractionDigits: 2 })}`, W - margin - 2, y + 6, { align: "right" });
    y += 9;

    doc.setFillColor(...slate900);
    doc.rect(W - margin - 70, y, 70, 10, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("Total inc. VAT", W - margin - 68, y + 6.5);
    doc.text(`£${(totalFee * (1 + vatRate / 100)).toLocaleString("en-GB", { minimumFractionDigits: 2 })}`, W - margin - 2, y + 6.5, { align: "right" });
    doc.setTextColor(...slate900);
    y += 18;
  }

  if (data.notes) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...slate900);
    doc.text("NOTES", margin, y); y += 5;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...slate500);
    const nlines = doc.splitTextToSize(data.notes, contentW);
    doc.text(nlines, margin, y); y += nlines.length * 4.5 + 6;
  }

  if (data.signedByName) {
    doc.setDrawColor(...slate200);
    doc.setLineWidth(0.3);
    doc.line(margin, y, W - margin, y); y += 8;

    doc.setFillColor(240, 253, 244);
    doc.roundedRect(margin, y, contentW, 6, 1, 1, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(22, 101, 52);
    doc.text("✓  SIGNED & ACCEPTED", margin + 4, y + 4); y += 10;

    const sigColW = contentW / 2 - 4;
    const sigRightX = margin + contentW / 2 + 4;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...slate500);
    doc.text("SIGNATURE", margin, y); y += 4;

    if (data.signatureDataUrl) {
      try {
        doc.addImage(data.signatureDataUrl, "PNG", margin, y, sigColW, 20, undefined, "FAST");
      } catch { /* ignore */ }
    }

    doc.setDrawColor(...slate200);
    doc.setLineWidth(0.2);
    doc.line(margin, y + 20, margin + sigColW, y + 20);

    let iry = y;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...slate500);
    doc.text("SIGNED BY", sigRightX, iry); iry += 4;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...slate900);
    doc.text(data.signedByName, sigRightX, iry); iry += 5;

    const signedDate = data.signedAt ?? new Date();
    doc.setFontSize(8);
    doc.setTextColor(...slate500);
    doc.text(signedDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), sigRightX, iry); iry += 7;

    if (data.invoicingName || data.invoicingCompany || data.invoicingEmail || data.invoicingAddress) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...slate500);
      doc.text("INVOICING DETAILS", sigRightX, iry); iry += 4;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(...slate900);
      if (data.invoicingName) { doc.text(data.invoicingName, sigRightX, iry); iry += 4; }
      if (data.invoicingCompany) { doc.text(data.invoicingCompany, sigRightX, iry); iry += 4; }
      if (data.invoicingEmail) { doc.setTextColor(...slate500); doc.text(data.invoicingEmail, sigRightX, iry); doc.setTextColor(...slate900); iry += 4; }
      if (data.invoicingPhone) { doc.setTextColor(...slate500); doc.text(data.invoicingPhone, sigRightX, iry); doc.setTextColor(...slate900); iry += 4; }
      if (data.invoicingAddress) {
        doc.setTextColor(...slate500);
        const alines = doc.splitTextToSize(data.invoicingAddress, sigColW);
        doc.text(alines, sigRightX, iry); iry += alines.length * 4;
        doc.setTextColor(...slate900);
      }
    }

    y = Math.max(y + 24, iry) + 8;
  }

  const termsY = 240;
  if (y < termsY) y = termsY;

  doc.setDrawColor(...slate200);
  doc.setLineWidth(0.3);
  doc.line(margin, y, W - margin, y); y += 6;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...slate900);
  doc.text("PAYMENT TERMS", margin, y); y += 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...slate500);
  const terms = data.defaultPaymentTerms || "Payment due within 30 days of invoice date.";
  const tlines = doc.splitTextToSize(terms, contentW);
  doc.text(tlines, margin, y); y += tlines.length * 4 + 4;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  const legalSuffix = data.legalEntityName ? ` · Trading name of ${data.legalEntityName}` : "";
  const footer = [data.companyName, data.companyAddress, data.companyPhone, data.companyEmail, data.companyWebsite]
    .filter(Boolean).join(" · ") + legalSuffix;
  if (data.vatNumber) {
    doc.text(`VAT No: ${data.vatNumber}`, margin, 283);
  }
  doc.setTextColor(...slate500);
  const flines = doc.splitTextToSize(footer.trim().replace(/\s*·\s*·\s*/g, " · "), contentW);
  doc.text(flines, W / 2, 290, { align: "center" });

  return doc;
}
