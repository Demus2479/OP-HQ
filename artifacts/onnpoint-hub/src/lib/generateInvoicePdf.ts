import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export interface InvoiceLineItem {
  description: string;
  subDescription?: string;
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
  amountPaid?: number;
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
  const PH = 297;
  const margin = 20;
  const contentW = W - margin * 2;
  let y = 0;

  const red = [185, 28, 28] as [number, number, number];
  const slate900 = [15, 23, 42] as [number, number, number];
  const slate600 = [71, 85, 105] as [number, number, number];
  const slate400 = [148, 163, 184] as [number, number, number];
  const slate200 = [226, 232, 240] as [number, number, number];
  const white = [255, 255, 255] as [number, number, number];

  const FOOTER_H = 20;

  function checkY(needed = 20) {
    if (y + needed > PH - FOOTER_H) {
      doc.addPage();
      y = 18;
    }
  }

  function drawFooter(pageNum: number, totalPages: number) {
    const lineY = PH - 18;
    doc.setDrawColor(...red);
    doc.setLineWidth(0.7);
    doc.line(margin, lineY, W - margin, lineY);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...slate600);

    const line1 = [
      data.companyPhone,
      data.companyAddress?.split(/[,\n]/).map(p => p.trim()).filter(Boolean).join(", "),
      data.companyWebsite,
    ].filter(Boolean).join("   -   ");
    if (line1) doc.text(line1, W / 2, lineY + 4.5, { align: "center" });

    const line2Left = [
      data.legalEntityName || data.companyName,
      data.vatNumber ? `VAT No: ${data.vatNumber}` : null,
    ].filter(Boolean).join("   -   ");
    if (line2Left) doc.text(line2Left, W / 2, lineY + 8.5, { align: "center" });
    doc.text(`Page ${pageNum} of ${totalPages}`, W - margin, lineY + 8.5, { align: "right" });
  }

  // === HEADER ===
  doc.setFillColor(...white);
  doc.rect(0, 0, W, 50, "F");
  doc.setFillColor(...red);
  doc.rect(0, 47, W, 3, "F");

  if (data.logoDataUrl) {
    try {
      doc.addImage(data.logoDataUrl, "PNG", margin, 7, 0, 34, undefined, "FAST");
    } catch {
      doc.setTextColor(...slate900);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.text(data.companyName || "Onn Point Civil Engineering", margin, 22);
    }
  } else {
    doc.setTextColor(...slate900);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text(data.companyName || "Onn Point Civil Engineering", margin, 22);
  }

  // Company details — right aligned
  let cy = 10;
  if (data.companyPhone) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...slate600);
    doc.text(data.companyPhone, W - margin, cy, { align: "right" }); cy += 4.2;
  }
  if (data.companyAddress) {
    const parts = data.companyAddress.split(/[,\n]/).map(p => p.trim()).filter(Boolean);
    doc.setFontSize(8.5);
    doc.setTextColor(...slate600);
    parts.forEach(part => { doc.text(part, W - margin, cy, { align: "right" }); cy += 4.2; });
  }
  if (data.vatNumber) {
    doc.setFontSize(8);
    doc.setTextColor(...slate400);
    doc.text(`Vat No: ${data.vatNumber}`, W - margin, cy, { align: "right" });
  }

  y = 60;

  // === BILLED TO + INVOICE DETAILS ===
  const col2X = W - margin - 120;
  const col3X = W - margin - 78;
  const col4X = W - margin;

  const amountPaid = data.amountPaid ?? 0;
  const amountDue = data.total - amountPaid;

  // Column labels
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...slate400);
  doc.text("Billed To", margin, y);
  doc.text("Date of Issue", col2X, y);
  doc.text("Invoice Number", col3X, y);
  doc.text("Amount Due (GBP)", col4X, y, { align: "right" });
  y += 5;

  // Client block (left)
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...slate900);
  let clientY = y;
  if (data.clientName) { doc.text(data.clientName, margin, clientY); clientY += 5; }
  if (data.clientCompany) { doc.text(data.clientCompany, margin, clientY); clientY += 5; }
  if (data.clientAddress) {
    const addrLines = doc.splitTextToSize(data.clientAddress, contentW * 0.36);
    doc.text(addrLines, margin, clientY); clientY += addrLines.length * 4.5;
  }

  // Date of Issue
  const issueDateStr = data.issueDate
    ? new Date(data.issueDate).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" })
    : new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });

  doc.setFontSize(9.5);
  doc.setTextColor(...slate900);
  doc.text(issueDateStr, col2X, y);

  // Invoice Number + Amount Due
  doc.text(data.invoiceNumber, col3X, y);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(`£${amountDue.toLocaleString("en-GB", { minimumFractionDigits: 2 })}`, col4X, y, { align: "right" });

  // Due Date + Reference labels (second row)
  let refY = y + 10;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...slate400);
  doc.text("Due Date", col2X, refY);
  const refVal = data.siteAddress || data.projectTitle;
  if (refVal) doc.text("Reference", col3X, refY);
  refY += 5;

  // Due Date value
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...slate900);
  if (data.dueDate) {
    const dueDateStr = new Date(data.dueDate).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
    doc.text(dueDateStr, col2X, refY);
  }

  // Reference value
  if (refVal) {
    const refLines = doc.splitTextToSize(refVal, 68);
    doc.text(refLines, col3X, refY); refY += refLines.length * 4.5;
  }

  y = Math.max(clientY, refY) + 8;

  doc.setDrawColor(...slate200);
  doc.setLineWidth(0.3);
  doc.line(margin, y, W - margin, y);
  y += 8;

  // === LINE ITEMS TABLE ===
  if (data.lineItems.length > 0) {
    const vatRate = data.vatRate ?? 20;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [["Description", "Rate", "Qty", "Line Total"]],
      body: data.lineItems.map(li => [
        li.subDescription
          ? `${li.description}\n${li.subDescription}`
          : li.description,
        {
          content: `£${Number(li.unitPrice).toLocaleString("en-GB", { minimumFractionDigits: 2 })}\n+Vat`,
          styles: { halign: "right" as const },
        },
        { content: li.qty.toString(), styles: { halign: "center" as const } },
        {
          content: `£${Number(li.lineTotal).toLocaleString("en-GB", { minimumFractionDigits: 2 })}`,
          styles: { halign: "right" as const },
        },
      ]),
      headStyles: { fillColor: [248, 250, 252], textColor: slate600, fontStyle: "bold", fontSize: 8.5 },
      bodyStyles: { fontSize: 9, textColor: slate900 },
      columnStyles: {
        0: { cellWidth: contentW * 0.48 },
        1: { cellWidth: contentW * 0.2 },
        2: { cellWidth: contentW * 0.12 },
        3: { cellWidth: contentW * 0.2 },
      },
      theme: "plain",
      tableLineColor: slate200,
      tableLineWidth: 0.2,
    });

    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;

    // === TOTALS ===
    checkY(40);
    const totX = W - margin - 68;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...slate600);

    doc.text("Subtotal", totX, y);
    doc.text(Number(data.subtotal).toLocaleString("en-GB", { minimumFractionDigits: 2 }), W - margin, y, { align: "right" }); y += 5;

    doc.text(`Vat (${vatRate}%)`, totX, y);
    doc.text(Number(data.vatAmount).toLocaleString("en-GB", { minimumFractionDigits: 2 }), W - margin, y, { align: "right" }); y += 7;

    doc.setDrawColor(...slate200);
    doc.setLineWidth(0.2);
    doc.line(totX, y, W - margin, y); y += 4;

    doc.text("Total", totX, y);
    doc.text(Number(data.total).toLocaleString("en-GB", { minimumFractionDigits: 2 }), W - margin, y, { align: "right" }); y += 5;

    doc.text("Amount Paid", totX, y);
    doc.text(amountPaid.toLocaleString("en-GB", { minimumFractionDigits: 2 }), W - margin, y, { align: "right" }); y += 5;

    doc.setDrawColor(...slate200);
    doc.line(totX, y, W - margin, y); y += 4;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...slate900);
    doc.text("Amount Due (GBP)", totX, y);
    doc.text(`£${amountDue.toLocaleString("en-GB", { minimumFractionDigits: 2 })}`, W - margin, y, { align: "right" });
    y += 12;
  }

  // === NOTES ===
  if (data.notes) {
    checkY(16);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...slate900);
    doc.text("Notes", margin, y); y += 5;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...slate600);
    const nlines = doc.splitTextToSize(data.notes, contentW);
    doc.text(nlines, margin, y); y += nlines.length * 4 + 6;
  }

  // === TERMS / BANK DETAILS ===
  checkY(20);
  doc.setDrawColor(...slate200);
  doc.setLineWidth(0.3);
  doc.line(margin, y, W - margin, y); y += 6;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...slate900);
  doc.text("Terms", margin, y); y += 5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...slate600);

  if (data.legalEntityName) {
    doc.text(data.legalEntityName, margin, y); y += 5;
  }

  if (data.paymentTerms) {
    const tlines = doc.splitTextToSize(data.paymentTerms, contentW);
    doc.text(tlines, margin, y); y += tlines.length * 4 + 4;
  }

  if (data.bankDetails) {
    y += 2;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...slate900);
    doc.text("BANK DETAILS:", margin, y); y += 5;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...slate600);
    const blines = doc.splitTextToSize(data.bankDetails, contentW);
    doc.text(blines, margin, y); y += blines.length * 4 + 4;
  }

  // === FOOTER — stamp every page ===
  const totalPages = (doc as unknown as { internal: { getNumberOfPages: () => number } }).internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawFooter(p, totalPages);
  }

  return doc;
}
