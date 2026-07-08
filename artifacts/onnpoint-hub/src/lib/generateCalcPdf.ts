import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const RED: [number, number, number] = [185, 28, 28];
const DARK: [number, number, number] = [15, 23, 42];
const MID: [number, number, number] = [71, 85, 105];
const LIGHT: [number, number, number] = [241, 245, 249];
const WHITE: [number, number, number] = [255, 255, 255];

export interface CalcPdfData {
  calculatorTitle: string;
  calculatorSubtitle: string;
  projectName?: string;
  siteAddress?: string;
  postcode?: string;
  projectRef?: string;
  notes?: string;
  inputs: { label: string; value: string; unit?: string }[];
  resultSections: {
    title: string;
    rows: { label: string; value: string; unit?: string; highlight?: boolean }[];
  }[];
  formula?: string;
  disclaimer?: string;
  logoDataUrl?: string;
  companyName?: string;
  companyAddress?: string;
  companyPhone?: string;
  companyEmail?: string;
}

export function generateCalcPdf(data: CalcPdfData): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210;
  const margin = 18;
  const cW = W - margin * 2;
  let y = 0;

  // ── Header band ──────────────────────────────────────────────────────────
  doc.setFillColor(...RED);
  doc.rect(0, 0, W, 38, "F");

  if (data.logoDataUrl) {
    try { doc.addImage(data.logoDataUrl, "PNG", margin, 6, 28, 28); } catch {}
    const tx = margin + 32;
    doc.setTextColor(...WHITE);
    doc.setFontSize(13);
    doc.setFont("helvetica", "bold");
    doc.text(data.companyName ?? "Onn Point Civil Engineering", tx, 14);
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.text("Civil Engineering Design Consultancy", tx, 20);
    if (data.companyAddress) doc.text(data.companyAddress, tx, 26);
    if (data.companyPhone || data.companyEmail) {
      const contact = [data.companyPhone, data.companyEmail].filter(Boolean).join("  |  ");
      doc.text(contact, tx, 32);
    }
  } else {
    doc.setTextColor(...WHITE);
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text(data.companyName ?? "Onn Point Civil Engineering", margin, 16);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text("Civil Engineering Design Consultancy", margin, 23);
    if (data.companyAddress) doc.text(data.companyAddress, margin, 30);
  }

  // Right-side date + ref
  doc.setTextColor(...WHITE);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  const now = new Date();
  const dateStr = now.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" });
  doc.text(`Date: ${dateStr}`, W - margin, 14, { align: "right" });
  if (data.projectRef) doc.text(`Ref: ${data.projectRef}`, W - margin, 20, { align: "right" });
  doc.text("Drainage Calculation Report", W - margin, 26, { align: "right" });

  y = 44;

  // ── Calculator title ──────────────────────────────────────────────────────
  doc.setFillColor(...LIGHT);
  doc.rect(margin, y, cW, 14, "F");
  doc.setTextColor(...RED);
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text(data.calculatorTitle, margin + 4, y + 6.5);
  doc.setTextColor(...MID);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text(data.calculatorSubtitle, margin + 4, y + 12);
  y += 18;

  // ── Project details ───────────────────────────────────────────────────────
  if (data.projectName || data.siteAddress) {
    const details: string[][] = [];
    if (data.projectName) details.push(["Project", data.projectName]);
    if (data.siteAddress) details.push(["Site Address", `${data.siteAddress}${data.postcode ? ", " + data.postcode : ""}`]);
    if (data.notes) details.push(["Notes", data.notes]);

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [["Project Details", ""]],
      body: details,
      theme: "plain",
      headStyles: { fillColor: DARK, textColor: WHITE, fontSize: 8, fontStyle: "bold", cellPadding: 3 },
      bodyStyles: { fontSize: 8, textColor: DARK, cellPadding: 2.5 },
      columnStyles: { 0: { cellWidth: 36, fontStyle: "bold", textColor: MID }, 1: { cellWidth: cW - 36 } },
    });
    y = (doc as any).lastAutoTable.finalY + 6;
  }

  // ── Inputs ────────────────────────────────────────────────────────────────
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [["Input Parameter", "Value", "Unit"]],
    body: data.inputs.map(i => [i.label, i.value, i.unit ?? ""]),
    theme: "grid",
    headStyles: { fillColor: DARK, textColor: WHITE, fontSize: 8, fontStyle: "bold", cellPadding: 3 },
    bodyStyles: { fontSize: 8, textColor: DARK, cellPadding: 2.5 },
    columnStyles: { 0: { cellWidth: 90 }, 1: { cellWidth: 50 }, 2: { cellWidth: cW - 140 } },
  });
  y = (doc as any).lastAutoTable.finalY + 6;

  // ── Formula note ──────────────────────────────────────────────────────────
  if (data.formula) {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(...RED);
    doc.roundedRect(margin, y, cW, 10, 1.5, 1.5, "FD");
    doc.setTextColor(...RED);
    doc.setFontSize(7.5);
    doc.setFont("helvetica", "bold");
    doc.text("Method: ", margin + 3, y + 6.5);
    doc.setFont("helvetica", "normal");
    doc.text(data.formula, margin + 17, y + 6.5);
    y += 14;
  }

  // ── Results sections ──────────────────────────────────────────────────────
  for (const section of data.resultSections) {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [[section.title, "Value", "Unit"]],
      body: section.rows.map(r => [r.label, r.value, r.unit ?? ""]),
      theme: "grid",
      headStyles: { fillColor: RED, textColor: WHITE, fontSize: 8, fontStyle: "bold", cellPadding: 3 },
      bodyStyles: { fontSize: 8, textColor: DARK, cellPadding: 3 },
      columnStyles: { 0: { cellWidth: 90 }, 1: { cellWidth: 50, fontStyle: "bold" }, 2: { cellWidth: cW - 140 } },
      didParseCell: (hookData) => {
        if (hookData.section === "body") {
          const row = section.rows[hookData.row.index];
          if (row?.highlight) {
            hookData.cell.styles.fillColor = [254, 242, 242];
            hookData.cell.styles.textColor = RED;
          }
        }
      },
    });
    y = (doc as any).lastAutoTable.finalY + 5;
  }

  // ── Disclaimer / footer ───────────────────────────────────────────────────
  const disclaimer = data.disclaimer ??
    "This calculation has been produced using standard UK engineering methods and is intended for indicative design purposes. " +
    "Results should be verified by a qualified engineer before use in design or planning submissions. " +
    "© Onn Point Civil Engineering Design Consultancy.";

  const lines = doc.splitTextToSize(disclaimer, cW);
  const dh = lines.length * 4 + 8;
  const pageH = 297;
  const footerY = Math.max(y + 4, pageH - dh - 12);

  doc.setDrawColor(220, 220, 220);
  doc.line(margin, footerY - 2, W - margin, footerY - 2);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "italic");
  doc.setTextColor(...MID);
  doc.text(lines, margin, footerY + 4);

  return doc;
}

export async function loadLogoAsDataUrl(publicPath = "/logo-onn-point.png"): Promise<string | undefined> {
  try {
    const resp = await fetch(publicPath);
    if (!resp.ok) return undefined;
    const blob = await resp.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch { return undefined; }
}
