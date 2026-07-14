import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export interface InvoiceLineItem {
  description: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

export interface InvoicePdfData {
  invoiceNumber: string;
  issueDate?: string;
  dueDate?: string;
  clientName?: string;
  clientCompany?: string;
  clientEmail?: string;
  clientAddress?: string;
  projectTitle?: string;
  siteAddress?: string;
  lineItems: InvoiceLineItem[];
  notes?: string;
  paymentTerms?: string;
  vatRate?: number;
  subtotal: number;
  vatAmount: number;
  total: number;
  companyName?: string;
  tagline?: string;
  legalEntityName?: string;
  companyAddress?: string;
  companyPhone?: string;
  companyEmail?: string;
  companyWebsite?: string;
  vatNumber?: string;
  bankDetails?: string;
  logoDataUrl?: string;
}

export function generateInvoicePdf(data: InvoicePdfData): jsPDF {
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

  // Logo or company name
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

  // Title + metadata
  doc.setTextColor(...slate900);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("INVOICE", W - margin, 17, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...slate500);
  doc.text(data.invoiceNumber, W - margin, 24, { align: "right" });
  const issueDateStr = data.issueDate
    ? new Date(data.issueDate).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  doc.text(`Date: ${issueDateStr}`, W - margin, 30, { align: "right" });
  if (data.dueDate) {
    const dueDateStr = new Date(data.dueDate).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    doc.text(`Due: ${dueDateStr}`, W - margin, 36, { align: "right" });
  }

  y = 54;

  // Bill To
  doc.setTextColor(...slate900);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("BILL TO", margin, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  y += 6;
  if (data.clientName) { doc.text(data.clientName, margin, y); y += 5; }
  if (data.clientCompany) {
    doc.setFontSize(9);
    doc.setTextColor(...slate500);
    doc.text(data.clientCompany, margin, y);
    doc.setTextColor(...slate900);
    doc.setFontSize(10);
    y += 5;
  }
  if (data.clientEmail) {
    doc.setFontSize(9);
    doc.setTextColor(...slate500);
    doc.text(data.clientEmail, margin, y);
    doc.setTextColor(...slate900);
    doc.setFontSize(10);
    y += 5;
  }
  if (data.clientAddress) {
    doc.setFontSize(9);
    doc.setTextColor(...slate500);
    const addrLines = doc.splitTextToSize(data.clientAddress, 80);
    doc.text(addrLines, margin, y);
    y += addrLines.length * 4.5;
    doc.setTextColor(...slate900);
    doc.setFontSize(10);
  }

  // Project info (right column)
  if (data.projectTitle) {
    const rightCol = margin + contentW / 2;
    let ry = 54;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...slate900);
    doc.text("PROJECT DETAILS", rightCol, ry); ry += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(data.projectTitle, rightCol, ry); ry += 5;
    doc.setFontSize(9);
    doc.setTextColor(...slate500);
    doc.text(`Ref No: ${data.invoiceNumber}`, rightCol, ry); ry += 5;
    if (data.siteAddress) {
      doc.text("Site:", rightCol, ry); ry += 4.5;
      const slines = doc.splitTextToSize(data.siteAddress, 80);
      doc.text(slines, rightCol, ry); ry += slines.length * 4.5;
    }
    doc.setTextColor(...slate900);
    doc.setFontSize(10);
    y = Math.max(y, ry + 5);
  }

  y += 4;

  doc.setDrawColor(...slate200);
  doc.setLineWidth(0.3);
  doc.line(margin, y, W - margin, y);
  y += 10;

  // Line items table
  if (data.lineItems.length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...slate900);
    doc.text("SERVICES", margin, y); y += 4;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [["Description", "Qty", "Unit Price", "Total"]],
      body: data.lineItems.map(li => [
        li.description,
        String(li.qty),
        `£${Number(li.unitPrice).toLocaleString("en-GB", { minimumFractionDigits: 2 })}`,
        `£${Number(li.lineTotal).toLocaleString("en-GB", { minimumFractionDigits: 2 })}`,
      ]),
      headStyles: { fillColor: red, textColor: white, fontStyle: "bold", fontSize: 9 },
      bodyStyles: { fontSize: 9, textColor: slate900 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: contentW * 0.52 },
        1: { cellWidth: contentW * 0.1, halign: "center" },
        2: { cellWidth: contentW * 0.19, halign: "right" },
        3: { cellWidth: contentW * 0.19, halign: "right" },
      },
      theme: "plain",
      tableLineColor: slate200,
      tableLineWidth: 0.2,
    });

    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;

    // Totals block
    const vatRate = data.vatRate ?? 20;

    // Subtotal
    doc.setFillColor(248, 250, 252);
    doc.rect(W - margin - 70, y, 70, 8, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...slate900);
    doc.text("Subtotal (ex. VAT)", W - margin - 68, y + 5.5);
    doc.text(`£${Number(data.subtotal).toLocaleString("en-GB", { minimumFractionDigits: 2 })}`, W - margin - 2, y + 5.5, { align: "right" });
    y += 8;

    // VAT
    doc.setFillColor(...red);
    doc.rect(W - margin - 70, y, 70, 9, "F");
    doc.setTextColor(...white);
    doc.setFontSize(10);
    doc.text(`VAT (${vatRate}%)`, W - margin - 68, y + 6);
    doc.text(`£${Number(data.vatAmount).toLocaleString("en-GB", { minimumFractionDigits: 2 })}`, W - margin - 2, y + 6, { align: "right" });
    y += 9;

    // Total
    doc.setFillColor(...slate900);
    doc.rect(W - margin - 70, y, 70, 10, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("Total inc. VAT", W - margin - 68, y + 6.5);
    doc.text(`£${Number(data.total).toLocaleString("en-GB", { minimumFractionDigits: 2 })}`, W - margin - 2, y + 6.5, { align: "right" });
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

  // Bank details / payment info
  if (data.bankDetails) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...slate900);
    doc.text("PAYMENT DETAILS", margin, y); y += 5;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...slate500);
    const blines = doc.splitTextToSize(data.bankDetails, contentW);
    doc.text(blines, margin, y); y += blines.length * 4.5 + 6;
  }

  const termsY = 240;
  if (y < termsY) y = termsY;

  doc.setDrawColor(...slate200);
  doc.setLineWidth(0.3);
  doc.line(margin, y, W - margin, y); y += 6;

  if (data.paymentTerms) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...slate900);
    doc.text("PAYMENT TERMS", margin, y); y += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...slate500);
    const tlines = doc.splitTextToSize(data.paymentTerms, contentW);
    doc.text(tlines, margin, y);
  }

  // Footer
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  if (data.vatNumber) {
    doc.setTextColor(...slate500);
    doc.text(`VAT No: ${data.vatNumber}`, margin, 283);
  }
  const legalSuffix = data.legalEntityName ? ` · Trading name of ${data.legalEntityName}` : "";
  const footer = [data.companyName, data.companyAddress, data.companyPhone, data.companyEmail, data.companyWebsite]
    .filter(Boolean).join(" · ") + legalSuffix;
  doc.setTextColor(...slate500);
  const flines = doc.splitTextToSize(footer, contentW);
  doc.text(flines, W / 2, 290, { align: "center" });

  return doc;
}
