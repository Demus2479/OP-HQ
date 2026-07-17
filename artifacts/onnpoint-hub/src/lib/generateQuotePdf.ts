import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

interface QuoteService {
  name: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  requirements?: string[];
}

interface QuotePdfData {
  quoteRef?: string;
  projectTitle: string;
  clientName?: string;
  clientCompany?: string;
  clientEmail?: string;
  clientAddress?: string;
  siteAddress?: string;
  planningRef?: string;
  dueDate?: string;
  overview?: string;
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

  const FOOTER_H = 20; // mm reserved at bottom for footer

  function checkY(needed = 20) {
    if (y + needed > PH - FOOTER_H) {
      doc.addPage();
      y = 18;
    }
  }

  function drawFooter(pageNum: number, totalPages: number) {
    const lineY = PH - 18;
    // Red rule
    doc.setDrawColor(...red);
    doc.setLineWidth(0.7);
    doc.line(margin, lineY, W - margin, lineY);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...slate600);

    // Line 1 (centred): Phone  -  Address  -  Website
    const line1 = [
      data.companyPhone,
      data.companyAddress?.split(/[,\n]/).map(p => p.trim()).filter(Boolean).join(", "),
      data.companyWebsite,
    ].filter(Boolean).join("   -   ");
    doc.text(line1, W / 2, lineY + 4.5, { align: "center" });

    // Line 2: Company name + VAT (left/centre) | Page number (right)
    const line2Left = [
      data.legalEntityName || data.companyName,
      data.vatNumber ? `VAT No: ${data.vatNumber}` : null,
    ].filter(Boolean).join("   -   ");
    doc.text(line2Left, W / 2, lineY + 8.5, { align: "center" });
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

  // Top-right: "FEE PROPOSAL" rubber-stamp effect
  {
    const stampAngleDeg = 10;
    const stampAngleRad = (stampAngleDeg * Math.PI) / 180;
    const stampFontSize = 16;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(stampFontSize);

    const stampText = "FEE PROPOSAL";
    const tW = doc.getTextWidth(stampText);
    const tH = stampFontSize * 0.3528 * 1.2; // approx line height in mm

    // Stamp centre (top-right of header area)
    const stampCX = W - margin - tW / 2 - 3;
    const stampCY = 24;

    const padX = 4;
    const padY = 3;

    // Rotate a point relative to stamp centre
    const rotPt = (ox: number, oy: number): [number, number] => [
      stampCX + ox * Math.cos(stampAngleRad) - oy * Math.sin(stampAngleRad),
      stampCY + ox * Math.sin(stampAngleRad) + oy * Math.cos(stampAngleRad),
    ];

    const bx = tW / 2 + padX;
    const by = tH / 2 + padY;
    const corners: [number, number][] = [
      rotPt(-bx, -by), rotPt(bx, -by), rotPt(bx, by), rotPt(-bx, by),
    ];

    // Border box
    doc.setDrawColor(...red);
    doc.setLineWidth(1.5);
    for (let i = 0; i < 4; i++) {
      const [x1, y1] = corners[i];
      const [x2, y2] = corners[(i + 1) % 4];
      doc.line(x1, y1, x2, y2);
    }

    // Stroke-only text (classic rubber stamp outline)
    doc.setTextColor(...red);
    doc.setDrawColor(...red);
    doc.setLineWidth(0.3);
    doc.text(stampText, stampCX, stampCY + tH * 0.35, {
      align: "center",
      angle: stampAngleDeg,
      renderingMode: "stroke",
    });

    // Reset state
    doc.setLineWidth(0.3);
    doc.setDrawColor(...slate200);
  }

  y = 60;

  // === PREPARED FOR + PROPOSAL DETAILS ===
  const midX = W - margin - 80;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...slate400);
  doc.text("Prepared For", margin, y);
  doc.text("Proposal Date", midX, y);
  doc.text("Proposal Number", W - margin, y, { align: "right" });
  y += 5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...slate900);

  let clientY = y;

  if (data.clientName) {
    doc.text(data.clientName, margin, clientY); clientY += 5;
  }
  if (data.clientCompany) {
    doc.text(data.clientCompany, margin, clientY); clientY += 5;
  }
  if (data.clientAddress) {
    const addrLines = doc.splitTextToSize(data.clientAddress, contentW * 0.45);
    doc.text(addrLines, margin, clientY); clientY += addrLines.length * 4.5;
  }

  const today = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
  doc.setFontSize(9.5);
  doc.setTextColor(...slate900);
  doc.text(today, midX, y);
  doc.text(data.quoteRef || "", W - margin, y, { align: "right" });

  let refY = y + 10;
  const refVal = data.siteAddress || data.planningRef;
  if (refVal) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...slate400);
    doc.text("Reference", W - margin, refY, { align: "right" }); refY += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...slate900);
    const refLines = doc.splitTextToSize(refVal, 78);
    doc.text(refLines, W - margin, refY, { align: "right" }); refY += refLines.length * 4.5;
  }

  y = Math.max(clientY, refY) + 8;

  doc.setDrawColor(...slate200);
  doc.setLineWidth(0.3);
  doc.line(margin, y, W - margin, y);
  y += 8;

  // === OVERVIEW ===
  if (data.overview) {
    checkY(20);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...slate900);
    doc.text("Overview", margin, y); y += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...slate600);
    const ovLines = doc.splitTextToSize(data.overview, contentW);
    doc.text(ovLines, margin, y); y += ovLines.length * 4.5 + 7;
  }

  // === SCOPE OF WORK ===
  if (data.description) {
    checkY(20);
    const firstService = data.services[0]?.name;
    const scopeTitle = firstService ? `Scope of Work - ${firstService}` : "Scope of Work";
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...slate900);
    doc.text(scopeTitle, margin, y); y += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...slate600);
    const dlines = doc.splitTextToSize(data.description, contentW);
    doc.text(dlines, margin, y); y += dlines.length * 4.5 + 7;
  }

  // === INTRODUCTION (fallback when no custom overview provided) ===
  if (!data.overview) {
    checkY(20);
    const introText = "Thank you for inviting us to quote for providing civil engineering services for your development project. This fee proposal sets out the scope of the work that Onn Point Civil Engineering would undertake on your behalf, and when invoices will be issued.";
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...slate600);
    const introLines = doc.splitTextToSize(introText, contentW);
    doc.text(introLines, margin, y); y += introLines.length * 4.5 + 8;
  }

  // === PRICING ===
  const hasFeeTable = data.services.length > 0;
  const vatRate = data.vatRate ?? 20;
  const totalFee = hasFeeTable
    ? data.services.reduce((s, r) => s + r.lineTotal, 0)
    : (data.valueGbp || 0);

  if (hasFeeTable) {
    checkY(30);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...slate900);
    doc.text("Pricing", margin, y); y += 4;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [["Description", "Rate", "Qty", "Line Total"]],
      body: data.services.map(s => [
        s.name,
        `£${s.unitPrice.toLocaleString("en-GB", { minimumFractionDigits: 2 })}`,
        s.qty.toString(),
        `£${s.lineTotal.toLocaleString("en-GB", { minimumFractionDigits: 2 })}`,
      ]),
      headStyles: { fillColor: [248, 250, 252], textColor: slate600, fontStyle: "bold", fontSize: 8.5 },
      bodyStyles: { fontSize: 9, textColor: slate900 },
      columnStyles: {
        0: { cellWidth: contentW * 0.48 },
        1: { cellWidth: contentW * 0.2, halign: "right" },
        2: { cellWidth: contentW * 0.12, halign: "center" },
        3: { cellWidth: contentW * 0.2, halign: "right" },
      },
      theme: "plain",
      tableLineColor: slate200,
      tableLineWidth: 0.2,
    });

    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;

    checkY(28);
    const totX = W - margin - 68;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...slate600);
    doc.text("Subtotal", totX, y);
    doc.text(totalFee.toLocaleString("en-GB", { minimumFractionDigits: 2 }), W - margin, y, { align: "right" }); y += 5;

    doc.text(`Vat (${vatRate}%)`, totX, y);
    doc.text((totalFee * vatRate / 100).toLocaleString("en-GB", { minimumFractionDigits: 2 }), W - margin, y, { align: "right" }); y += 5;

    doc.setDrawColor(...slate200);
    doc.setLineWidth(0.2);
    doc.line(totX, y, W - margin, y); y += 4;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...slate900);
    doc.text("Proposal Total (GBP)", totX, y);
    doc.text(`£${(totalFee * (1 + vatRate / 100)).toLocaleString("en-GB", { minimumFractionDigits: 2 })}`, W - margin, y, { align: "right" });
    y += 10;
  }

  // === FAQ SECTION ===
  checkY(20);
  doc.setDrawColor(...slate200);
  doc.setLineWidth(0.3);
  doc.line(margin, y, W - margin, y); y += 8;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...slate900);
  doc.text("FAQ's", margin, y); y += 8;

  function faqQ(q: string) {
    checkY(18);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...slate900);
    const lines = doc.splitTextToSize(q, contentW);
    doc.text(lines, margin, y); y += lines.length * 4.5 + 2;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...slate600);
  }

  function faqText(text: string) {
    const paras = text.split("\n");
    for (const para of paras) {
      if (!para.trim()) continue;
      const lines = doc.splitTextToSize(para, contentW);
      doc.text(lines, margin, y); y += lines.length * 4 + 1.5;
    }
    y += 3;
  }

  function faqBullet(text: string) {
    const lines = doc.splitTextToSize(text, contentW - 6);
    lines.forEach((line: string, i: number) => {
      doc.text(i === 0 ? `·  ${line}` : `   ${line}`, margin + 3, y); y += 4;
    });
    y += 0.5;
  }

  const allRequirements = data.services.flatMap(s => s.requirements ?? []).filter(Boolean);
  faqQ("What do I need to provide to enable you to start design works? (Where available)");
  if (allRequirements.length > 0) {
    for (const req of allRequirements) faqBullet(req);
  } else {
    faqBullet("Proposed site drawings in DWG format.          - Required");
    faqBullet("Topographical Survey in DWG format             - Required - If not available we can use Lidar data");
  }
  y += 3;

  checkY(35);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...slate900);
  doc.text("Exclusions:", margin, y); y += 5;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...slate600);
  faqBullet("Any fees payable to Statutory Authorities.");
  faqBullet("Costs for obtaining public sewer records, which are recharged at cost.");
  faqBullet("Survey work of any existing drains or sewers.");
  faqBullet("The fees and charges of specialist consultants/suppliers.");
  faqBullet("Ordnance Survey MasterMap license costs (if required).");
  faqBullet("Utility apparatus search and enquiry costs, such as the cost of obtaining public sewer records, which are recharged at cost.");
  faqBullet("Additional work instructed by you beyond the scope identified above.");
  y += 3;

  faqQ("When will I receive the design package?");
  faqText("On average our lead time is 4-5 weeks, from appointment.\nPlease note we won't be able to schedule your works in until we have all information required.");

  faqQ("Will I be kept up to date throughout the process?");
  faqText("We will keep in contact throughout the process, if we require any more information or if there are any issues, we will always let you know. Please refrain from chasing us for updates unless we go over the given time quoted on acceptance.");

  faqQ("Are there any additional charges?");
  faqText("Additional charges will only arise if there are changes to the layout and we are required to start over (Please ensure the layout is finalised prior to us starting our design) or if the relevant authority requests additional information not covered in the initial fee proposal.");

  faqQ("What is a percolation/infiltration test?");
  faqText("Percolation tests determine if infiltration techniques can be utilised on site in line with the SuD's hierarchy.");

  faqQ("Does the fee include any third-party fees?");
  faqText("Our fee proposals do not cover any third-party fees, these must be paid directly by the client.");

  checkY(12);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...slate900);
  doc.text("Applications:", margin, y); y += 5;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...slate600);
  doc.text("Should any applications be required, we charge £95 +vat p/h consultancy fee", margin, y); y += 8;

  // === TERMS ===
  checkY(12);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...slate900);
  doc.text("Terms", margin, y); y += 5;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...slate600);
  const terms = data.defaultPaymentTerms || "Payment required prior to release of design / Report";
  const tlines = doc.splitTextToSize(terms, contentW);
  doc.text(tlines, margin, y); y += tlines.length * 4 + 6;

  // === SIGNED SECTION ===
  if (data.signedByName) {
    checkY(45);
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
    doc.setTextColor(...slate400);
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
    doc.setTextColor(...slate400);
    doc.text("SIGNED BY", sigRightX, iry); iry += 4;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...slate900);
    doc.text(data.signedByName, sigRightX, iry); iry += 5;

    const signedDate = data.signedAt ?? new Date();
    doc.setFontSize(8);
    doc.setTextColor(...slate400);
    doc.text(signedDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), sigRightX, iry); iry += 7;

    if (data.invoicingName || data.invoicingCompany || data.invoicingEmail || data.invoicingAddress) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...slate400);
      doc.text("INVOICING DETAILS", sigRightX, iry); iry += 4;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(...slate900);
      if (data.invoicingName) { doc.text(data.invoicingName, sigRightX, iry); iry += 4; }
      if (data.invoicingCompany) { doc.text(data.invoicingCompany, sigRightX, iry); iry += 4; }
      if (data.invoicingEmail) { doc.setTextColor(...slate400); doc.text(data.invoicingEmail, sigRightX, iry); doc.setTextColor(...slate900); iry += 4; }
      if (data.invoicingPhone) { doc.setTextColor(...slate400); doc.text(data.invoicingPhone, sigRightX, iry); doc.setTextColor(...slate900); iry += 4; }
      if (data.invoicingAddress) {
        doc.setTextColor(...slate400);
        const alines = doc.splitTextToSize(data.invoicingAddress, sigColW);
        doc.text(alines, sigRightX, iry);
        doc.setTextColor(...slate900);
      }
    }
  }

  // === FOOTER — stamp every page ===
  const totalPages = (doc as unknown as { internal: { getNumberOfPages: () => number } }).internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawFooter(p, totalPages);
  }

  return doc;
}
