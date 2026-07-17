import { Router } from "express";
import { db } from "@workspace/db";
import {
  quoteTokensTable, itemsTable, stagesTable, clientsTable,
  itemServicesTable, servicesTable, settingsTable, activityTable
} from "@workspace/db";
import { eq, and, desc, like, sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { ObjectStorageService } from "../lib/objectStorage";

const router = Router();

async function getSettings() {
  const [s] = await db.select().from(settingsTable);
  return s;
}

async function buildQuoteData(itemId: number) {
  const [item] = await db.select().from(itemsTable).where(eq(itemsTable.id, itemId));
  if (!item) return null;

  const [stage, client, settings] = await Promise.all([
    db.select().from(stagesTable).where(eq(stagesTable.id, item.stageId)).then(r => r[0]),
    item.clientId ? db.select().from(clientsTable).where(eq(clientsTable.id, item.clientId)).then(r => r[0]) : null,
    getSettings(),
  ]);

  const serviceRows = await db
    .select({ serviceId: itemServicesTable.serviceId, serviceName: servicesTable.name, qty: itemServicesTable.qty, unitPrice: itemServicesTable.unitPrice, requirements: servicesTable.requirements })
    .from(itemServicesTable)
    .leftJoin(servicesTable, eq(itemServicesTable.serviceId, servicesTable.id))
    .where(eq(itemServicesTable.itemId, itemId));

  const services = serviceRows.map(s => ({
    name: s.serviceName ?? "",
    qty: s.qty ? Number(s.qty) : 1,
    unitPrice: s.unitPrice ? Number(s.unitPrice) : 0,
    lineTotal: s.qty && s.unitPrice ? Number(s.qty) * Number(s.unitPrice) : 0,
    requirements: (s.requirements as string[] | null) ?? [],
  }));

  return { item, stage, client, settings, services };
}

async function resendPost(body: object) {
  const apiKey = process.env.ONNPOINT_RESEND_KEY;
  if (!apiKey) throw new Error("ONNPOINT_RESEND_KEY is not set");

  const resp = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Resend error ${resp.status}: ${text}`);
  }
  return resp.json();
}

const objectStorageService = new ObjectStorageService();

async function fetchObjectAsBase64(objectPath: string): Promise<{ base64: string; filename: string } | null> {
  try {
    const objectFile = await objectStorageService.getObjectEntityFile(objectPath);
    const response = await objectStorageService.downloadObject(objectFile);
    if (!response.body) return null;
    const chunks: Uint8Array[] = [];
    const reader = (response.body as ReadableStream<Uint8Array>).getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) chunks.push(value);
    }
    const buffer = Buffer.concat(chunks.map(c => Buffer.from(c)));
    const filename = objectPath.split("/").pop() ?? "terms-of-business.pdf";
    return { base64: buffer.toString("base64"), filename };
  } catch {
    return null;
  }
}

async function sendQuoteEmail(opts: {
  to: string;
  clientName: string;
  quoteRef: string;
  projectTitle: string;
  signingUrl: string;
  expiresAt: Date;
  fromEmail: string;
  companyName: string;
  logoUrl?: string;
  appBase?: string;
  termsOfBusinessUrl?: string;
  pdfBase64?: string;
  totalExVat?: number;
  vatRate?: number;
  totalIncVat?: number;
  services?: { name: string; qty: number; unitPrice: number; lineTotal: number }[];
  siteAddress?: string | null;
}) {
  const logoHtml = opts.logoUrl && opts.appBase
    ? `<img src="${opts.appBase}/api/storage${opts.logoUrl}" alt="${opts.companyName}" width="160" style="width:160px;height:auto;max-width:160px;display:block;" />`
    : `<span style="font-size:20px;font-weight:700;color:#0f172a;letter-spacing:-0.01em;">${opts.companyName}</span>`;

  const attachments: { filename: string; content: string }[] = [];
  if (opts.pdfBase64) {
    const safeAddr = opts.siteAddress ? ` - ${opts.siteAddress.replace(/[/\\:*?"<>|\n]/g, " ").trim()}` : "";
    attachments.push({ filename: `${opts.quoteRef}${safeAddr}.pdf`, content: opts.pdfBase64 });
  }
  if (opts.termsOfBusinessUrl) {
    const tob = await fetchObjectAsBase64(opts.termsOfBusinessUrl);
    if (tob) attachments.push({ filename: "Terms of Business.pdf", content: tob.base64 });
  }

  const hasTob = attachments.some(a => a.filename === "Terms of Business.pdf");
  const tobNote = hasTob
    ? `<p style="margin:0 0 16px;color:#475569;font-size:14px;">Our <strong>Terms of Business</strong> are attached to this email. Please read them before signing.</p>`
    : "";

  const servicesHtml = opts.services && opts.services.length > 0
    ? `<div style="margin:0 0 20px;">
        <p style="margin:0 0 8px;color:#0f172a;font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;">Services Included</p>
        <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:6px;overflow:hidden;">
          <tr style="background:#f8fafc;">
            <td style="padding:8px 14px;font-size:12px;font-weight:600;color:#64748b;text-transform:uppercase;letter-spacing:0.04em;">Service</td>
            <td style="padding:8px 14px;font-size:12px;font-weight:600;color:#64748b;text-transform:uppercase;letter-spacing:0.04em;text-align:center;width:40px;">Qty</td>
            <td style="padding:8px 14px;font-size:12px;font-weight:600;color:#64748b;text-transform:uppercase;letter-spacing:0.04em;text-align:right;width:90px;">Total</td>
          </tr>
          ${opts.services.map((s, i) => `
          <tr style="border-top:1px solid #e2e8f0;${i % 2 === 1 ? "background:#fafafa;" : ""}">
            <td style="padding:10px 14px;font-size:14px;color:#0f172a;">${s.name}</td>
            <td style="padding:10px 14px;font-size:14px;color:#475569;text-align:center;">${s.qty}</td>
            <td style="padding:10px 14px;font-size:14px;color:#0f172a;font-weight:600;text-align:right;">£${s.lineTotal.toLocaleString("en-GB", { minimumFractionDigits: 2 })}</td>
          </tr>`).join("")}
        </table>
      </div>`
    : "";

  const feeHtml = opts.totalExVat
    ? `<div style="background:#f8fafc;border-radius:8px;padding:16px;margin:0 0 24px;border:1px solid #e2e8f0;">
        <table width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td style="color:#475569;font-size:14px;padding-bottom:6px;">Subtotal (ex. VAT)</td>
            <td style="text-align:right;color:#0f172a;font-size:14px;font-weight:600;padding-bottom:6px;">£${opts.totalExVat.toLocaleString("en-GB", { minimumFractionDigits: 2 })}</td>
          </tr>
          <tr>
            <td style="color:#475569;font-size:14px;border-bottom:1px solid #e2e8f0;padding-bottom:10px;">VAT (${opts.vatRate ?? 20}%)</td>
            <td style="text-align:right;color:#0f172a;font-size:14px;border-bottom:1px solid #e2e8f0;padding-bottom:10px;">£${(opts.totalExVat * (opts.vatRate ?? 20) / 100).toLocaleString("en-GB", { minimumFractionDigits: 2 })}</td>
          </tr>
          <tr>
            <td style="color:#0f172a;font-size:16px;font-weight:700;padding-top:10px;">Total inc. VAT</td>
            <td style="text-align:right;color:#b91c1c;font-size:16px;font-weight:700;padding-top:10px;">£${opts.totalIncVat!.toLocaleString("en-GB", { minimumFractionDigits: 2 })}</td>
          </tr>
        </table>
      </div>`
    : "";

  return resendPost({
    from: `${opts.companyName} <${opts.fromEmail}>`,
    to: [opts.to],
    subject: `Fee Proposal - ${opts.quoteRef}${opts.siteAddress ? ` - ${opts.siteAddress}` : ""}`,
    attachments: attachments.length > 0 ? attachments : undefined,
    html: `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Helvetica Neue',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:36px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:4px;overflow:hidden;box-shadow:0 1px 6px rgba(0,0,0,0.07);">

        <!-- Red top stripe -->
        <tr><td style="background:#b91c1c;font-size:0;line-height:4px;height:4px;">&nbsp;</td></tr>

        <!-- White header with logo -->
        <tr><td style="background:#ffffff;padding:24px 40px 20px;border-bottom:1px solid #e2e8f0;">
          ${logoHtml}
        </td></tr>

        <!-- Body -->
        <tr><td style="padding:36px 40px 28px;">
          <p style="margin:0 0 20px;color:#334155;font-size:15px;line-height:1.6;">Dear ${opts.clientName},</p>
          <p style="margin:0 0 6px;color:#334155;font-size:15px;line-height:1.6;">Please find your fee proposal for the following project attached to this email:</p>
          <p style="margin:0 0 24px;color:#0f172a;font-size:16px;font-weight:600;line-height:1.4;">${opts.projectTitle}</p>

          <!-- Reference pill -->
          <table cellpadding="0" cellspacing="0" style="margin:0 0 28px;">
            <tr>
              <td style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:8px 16px;">
                <span style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.06em;display:block;margin-bottom:2px;">Reference</span>
                <span style="font-size:13px;color:#0f172a;font-weight:600;">${opts.quoteRef}</span>
              </td>
            </tr>
          </table>

          ${servicesHtml}
          ${feeHtml}

          <p style="margin:0 0 10px;color:#334155;font-size:15px;line-height:1.6;">To accept this proposal, click the button below. You will be asked to provide a digital signature to confirm your instruction.</p>
          ${tobNote}
          <p style="margin:0 0 28px;color:#94a3b8;font-size:13px;">This proposal expires on <strong style="color:#64748b;">${opts.expiresAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</strong>.</p>

          <!-- CTA button -->
          <table cellpadding="0" cellspacing="0" style="margin:0 0 32px;">
            <tr>
              <td style="background:#b91c1c;border-radius:4px;">
                <a href="${opts.signingUrl}" style="display:inline-block;color:#ffffff;padding:13px 28px;text-decoration:none;font-size:15px;font-weight:600;letter-spacing:0.01em;">Review &amp; Sign Fee Proposal</a>
              </td>
            </tr>
          </table>

          <p style="margin:0 0 4px;color:#94a3b8;font-size:12px;">Or copy this link into your browser:</p>
          <p style="margin:0;color:#64748b;font-size:12px;word-break:break-all;">${opts.signingUrl}</p>
        </td></tr>

        <!-- Footer -->
        <tr><td style="padding:18px 40px;border-top:1px solid #e2e8f0;background:#f8fafc;">
          <p style="margin:0;color:#94a3b8;font-size:12px;">${opts.companyName} &nbsp;·&nbsp; If you have any questions, please reply to this email.</p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

async function sendSignedNotification(opts: {
  to: string;
  clientName: string;
  signedByName: string;
  quoteRef: string;
  projectTitle: string;
  companyName: string;
  fromEmail: string;
}) {
  return resendPost({
    from: `${opts.companyName} <${opts.fromEmail}>`,
    to: [opts.to],
    subject: `Fee Proposal ${opts.quoteRef} Signed – ${opts.projectTitle}`,
    html: `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Helvetica Neue',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:36px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:4px;overflow:hidden;box-shadow:0 1px 6px rgba(0,0,0,0.07);">

        <!-- Red top stripe -->
        <tr><td style="background:#b91c1c;font-size:0;line-height:4px;height:4px;">&nbsp;</td></tr>

        <!-- Header -->
        <tr><td style="background:#ffffff;padding:24px 40px 20px;border-bottom:1px solid #e2e8f0;">
          <span style="font-size:20px;font-weight:700;color:#0f172a;letter-spacing:-0.01em;">${opts.companyName}</span>
        </td></tr>

        <!-- Body -->
        <tr><td style="padding:36px 40px 28px;">
          <p style="margin:0 0 6px;font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.06em;">Fee Proposal Signed</p>
          <p style="margin:0 0 24px;color:#0f172a;font-size:16px;font-weight:600;line-height:1.4;">${opts.projectTitle}</p>
          <p style="margin:0 0 16px;color:#334155;font-size:15px;line-height:1.6;"><strong>${opts.signedByName}</strong> has signed fee proposal <strong>${opts.quoteRef}</strong>.</p>
          <p style="margin:0 0 24px;color:#334155;font-size:15px;line-height:1.6;">The item has been moved to <strong>Approved Quotes</strong> and a new project has been created on the Live Projects board.</p>

          <!-- Reference pill -->
          <table cellpadding="0" cellspacing="0">
            <tr>
              <td style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:8px 16px;">
                <span style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.06em;display:block;margin-bottom:2px;">Reference</span>
                <span style="font-size:13px;color:#0f172a;font-weight:600;">${opts.quoteRef}</span>
              </td>
            </tr>
          </table>
        </td></tr>

        <!-- Footer -->
        <tr><td style="padding:18px 40px;border-top:1px solid #e2e8f0;background:#f8fafc;">
          <p style="margin:0;color:#94a3b8;font-size:12px;">${opts.companyName} &nbsp;·&nbsp; This is an automated notification.</p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

router.patch("/quotes/:token/signed-pdf", async (req, res) => {
  try {
    const { signedPdfPath } = req.body as { signedPdfPath: string };
    if (!signedPdfPath) return res.status(400).json({ error: "signedPdfPath is required" });
    const [qt] = await db.select().from(quoteTokensTable).where(eq(quoteTokensTable.token, req.params.token));
    if (!qt) return res.status(404).json({ error: "Quote not found" });
    await db.update(quoteTokensTable).set({ signedPdfPath }).where(eq(quoteTokensTable.id, qt.id));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Failed to save signed PDF path" });
  }
});

router.get("/items/:id/quote-token", async (req, res) => {
  try {
    const itemId = Number(req.params.id);
    // Try direct match first
    let [qt] = await db
      .select()
      .from(quoteTokensTable)
      .where(eq(quoteTokensTable.itemId, itemId))
      .orderBy(desc(quoteTokensTable.createdAt))
      .limit(1);

    // If not found, check if this item was created from a quote (live project scenario)
    if (!qt) {
      const [item] = await db.select().from(itemsTable).where(eq(itemsTable.id, itemId));
      if (item?.sourceItemId) {
        [qt] = await db
          .select()
          .from(quoteTokensTable)
          .where(eq(quoteTokensTable.itemId, item.sourceItemId))
          .orderBy(desc(quoteTokensTable.createdAt))
          .limit(1);
      }
    }

    res.json(qt ?? null);
  } catch {
    res.status(500).json({ error: "Failed to get quote token" });
  }
});

router.get("/items/:id/quotes", async (req, res) => {
  try {
    const quotes = await db
      .select()
      .from(quoteTokensTable)
      .where(eq(quoteTokensTable.itemId, Number(req.params.id)))
      .orderBy(desc(quoteTokensTable.createdAt));
    res.json(quotes);
  } catch {
    res.status(500).json({ error: "Failed to list quotes" });
  }
});

router.get("/items/:id/quote/preview-data", async (req, res) => {
  try {
    const itemId = Number(req.params.id);
    const data = await buildQuoteData(itemId);
    if (!data) return res.status(404).json({ error: "Item not found" });

    const existingQuotes = await db.select().from(quoteTokensTable)
      .where(eq(quoteTokensTable.itemId, itemId))
      .orderBy(desc(quoteTokensTable.createdAt));
    const quoteNumber = existingQuotes.length + 1;
    const proposedQuoteRef = `QTE-${String(itemId).padStart(3, "0")}-${String(quoteNumber).padStart(2, "0")}`;

    const settingsAny = data.settings as unknown as Record<string, unknown>;

    res.json({
      item: {
        id: data.item.id,
        title: data.item.title,
        siteAddress: data.item.siteAddress,
        planningRef: data.item.planningRef,
        dueDate: data.item.dueDate,
        description: data.item.description,
        notes: data.item.notes,
        valueGbp: data.item.valueGbp,
        customFields: data.item.customFields,
      },
      client: data.client ? {
        name: data.client.name,
        email: data.client.email,
        address: data.client.address,
      } : null,
      services: data.services,
      settings: data.settings ? {
        companyName: data.settings.companyName,
        tagline: settingsAny?.tagline,
        logoUrl: data.settings.logoUrl,
        address: data.settings.address,
        phone: data.settings.phone,
        email: data.settings.email,
        website: data.settings.website,
        vatNumber: data.settings.vatNumber,
        defaultPaymentTerms: settingsAny?.defaultPaymentTerms,
        defaultVatRate: Number(data.settings.defaultVatRate ?? 20),
        legalEntityName: settingsAny?.legalEntityName,
      } : null,
      proposedQuoteRef,
    });
  } catch {
    res.status(500).json({ error: "Failed to get quote preview data" });
  }
});

router.post("/items/:id/quote/send", async (req, res) => {
  try {
    const itemId = Number(req.params.id);
    const { clientEmail, clientName, fromEmail, pdfBase64 } = req.body as { clientEmail: string; clientName: string; fromEmail?: string; pdfBase64?: string };

    if (!clientEmail) return res.status(400).json({ error: "clientEmail is required" });

    const data = await buildQuoteData(itemId);
    if (!data) return res.status(404).json({ error: "Item not found" });

    const settings = data.settings;
    const token = randomUUID();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const existingQuotes = await db.select().from(quoteTokensTable)
      .where(eq(quoteTokensTable.itemId, itemId))
      .orderBy(desc(quoteTokensTable.createdAt));

    const quoteNumber = existingQuotes.length + 1;
    const quoteRef = `QTE-${String(itemId).padStart(3, "0")}-${String(quoteNumber).padStart(2, "0")}`;

    const [qt] = await db.insert(quoteTokensTable).values({
      itemId,
      token,
      status: "sent",
      quoteRef,
      clientEmail,
      clientName: clientName || data.client?.name || "Client",
      expiresAt,
    }).returning();

    const appBase = req.headers.origin || `https://${req.headers.host}`;
    const signingUrl = `${appBase}/sign/${token}`;
    const effectiveFromEmail = fromEmail || settings?.quoteFromEmail || settings?.email || "noreply@onn-point.co.uk";
    const companyName = settings?.companyName || "Onn Point";

    const vatRate = Number(settings?.defaultVatRate ?? 20);
    const totalExVat = data.services.reduce((s, r) => s + r.lineTotal, 0) || Number(data.item.valueGbp ?? 0);
    const totalIncVat = totalExVat * (1 + vatRate / 100);

    await sendQuoteEmail({
      to: clientEmail,
      clientName: qt.clientName!,
      quoteRef,
      projectTitle: data.item.title,
      signingUrl,
      expiresAt,
      fromEmail: effectiveFromEmail,
      companyName,
      logoUrl: settings?.logoUrl ?? undefined,
      appBase,
      termsOfBusinessUrl: settings?.termsOfBusinessUrl ?? undefined,
      pdfBase64: pdfBase64 ?? undefined,
      totalExVat: totalExVat > 0 ? totalExVat : undefined,
      vatRate,
      totalIncVat: totalExVat > 0 ? totalIncVat : undefined,
      services: data.services.length > 0 ? data.services : undefined,
      siteAddress: data.item.siteAddress ?? undefined,
    });

    // Move item to "Pending Client Approval" stage
    const allStages = await db.select().from(stagesTable).orderBy(stagesTable.order);
    const pendingStage = allStages.find(s =>
      s.boardType === "quotes" &&
      s.name.toLowerCase().includes("pending")
    );
    if (pendingStage) {
      await db.update(itemsTable)
        .set({ stageId: pendingStage.id, updatedAt: new Date() })
        .where(eq(itemsTable.id, itemId));
    }

    await db.insert(activityTable).values({
      type: "quote_sent",
      description: `Fee proposal ${quoteRef} sent to ${clientEmail}`,
      itemId,
    });

    res.json({ ...qt, signingUrl });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to send quote";
    res.status(500).json({ error: message });
  }
});

router.get("/quotes/:token", async (req, res) => {
  try {
    const [qt] = await db.select().from(quoteTokensTable).where(eq(quoteTokensTable.token, req.params.token));
    if (!qt) return res.status(404).json({ error: "Quote not found" });
    if (qt.expiresAt && qt.expiresAt < new Date()) return res.status(410).json({ error: "Quote has expired" });

    if (qt.status === "sent") {
      await db.update(quoteTokensTable).set({ status: "viewed", viewedAt: new Date() }).where(eq(quoteTokensTable.id, qt.id));
      await db.insert(activityTable).values({
        type: "quote_viewed",
        description: `Fee proposal ${qt.quoteRef} opened by client`,
        itemId: qt.itemId,
      });
    }

    const data = await buildQuoteData(qt.itemId);
    if (!data) return res.status(404).json({ error: "Item not found" });

    res.json({ quote: { ...qt, status: qt.status === "sent" ? "viewed" : qt.status }, ...data });
  } catch {
    res.status(500).json({ error: "Failed to load quote" });
  }
});

router.post("/quotes/:token/sign", async (req, res) => {
  try {
    const { signedByName, signatureData, invoicingDetails } = req.body as {
      signedByName: string;
      signatureData: string;
      invoicingDetails?: {
        name?: string;
        company?: string;
        address?: string;
        email?: string;
        phone?: string;
      };
    };
    if (!signedByName || !signatureData) return res.status(400).json({ error: "signedByName and signatureData are required" });

    const [qt] = await db.select().from(quoteTokensTable).where(eq(quoteTokensTable.token, req.params.token));
    if (!qt) return res.status(404).json({ error: "Quote not found" });
    if (qt.status === "signed") return res.status(409).json({ error: "Already signed" });
    if (qt.expiresAt && qt.expiresAt < new Date()) return res.status(410).json({ error: "Quote has expired" });

    const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0] || req.socket.remoteAddress || "";

    await db.update(quoteTokensTable).set({
      status: "signed",
      signedAt: new Date(),
      signedByName,
      signatureData,
      signedFromIp: ip,
    }).where(eq(quoteTokensTable.id, qt.id));

    const data = await buildQuoteData(qt.itemId);
    if (!data) return res.status(404).json({ error: "Item not found" });

    // Update client invoicing details — find or create the client if not already linked
    // Track the resolved clientId so the live project copy gets it too
    let resolvedClientId: number | null = data.client?.id ?? null;
    if (invoicingDetails) {
      let clientId = resolvedClientId;

      if (!clientId) {
        // Try to find an existing client by email
        const lookupEmail = invoicingDetails.email || qt.clientEmail;
        if (lookupEmail) {
          const [existing] = await db.select({ id: clientsTable.id })
            .from(clientsTable)
            .where(eq(clientsTable.email, lookupEmail));
          if (existing) clientId = existing.id;
        }

        // Still no client — create one from the invoicing details
        if (!clientId) {
          const clientName = invoicingDetails.name || qt.clientName;
          if (clientName) {
            const [created] = await db.insert(clientsTable).values({
              name: clientName,
              company: invoicingDetails.company || undefined,
              email: invoicingDetails.email || qt.clientEmail || undefined,
              phone: invoicingDetails.phone || undefined,
              address: invoicingDetails.address || undefined,
            }).returning({ id: clientsTable.id });
            clientId = created.id;
          }
        }

        // Link the found/created client to the quote item
        if (clientId) {
          await db.update(itemsTable)
            .set({ clientId, updatedAt: new Date() })
            .where(eq(itemsTable.id, qt.itemId));
          resolvedClientId = clientId;
        }
      }

      // Now update the client record with whatever the signer provided
      if (clientId) {
        await db.update(clientsTable).set({
          ...(invoicingDetails.name    ? { name:    invoicingDetails.name    } : {}),
          ...(invoicingDetails.company !== undefined ? { company: invoicingDetails.company } : {}),
          ...(invoicingDetails.address ? { address: invoicingDetails.address } : {}),
          ...(invoicingDetails.email   ? { email:   invoicingDetails.email   } : {}),
          ...(invoicingDetails.phone   ? { phone:   invoicingDetails.phone   } : {}),
          updatedAt: new Date(),
        }).where(eq(clientsTable.id, clientId));
        resolvedClientId = clientId;
      }
    }

    const allStages = await db.select().from(stagesTable).orderBy(stagesTable.order);
    // Find the "Approved" stage — exclude "Pending Client Approval" which also contains "approv"
    const approvedStage = allStages.find(s =>
      s.boardType === "quotes" &&
      s.name.toLowerCase().includes("approv") &&
      !s.name.toLowerCase().includes("pending")
    );
    const firstLiveStage = allStages.find(s => s.boardType === "live-projects");

    // Move to Approved Quotes stage first
    if (approvedStage) {
      await db.update(itemsTable).set({ stageId: approvedStage.id, updatedAt: new Date() }).where(eq(itemsTable.id, qt.itemId));
    }

    // Then create the Live Project
    if (firstLiveStage) {
      const { id, createdAt, updatedAt, sortOrder, refNumber: sourceRef, ...rest } = data.item;
      const now = new Date();
      const yy = now.getFullYear().toString().slice(-2);
      const mm = String(now.getMonth() + 1).padStart(2, "0");
      const pattern = `PRJ-${yy}${mm}-%`;
      const [{ count }] = await db.select({ count: sql<number>`count(*)::int` })
        .from(itemsTable)
        .where(like(itemsTable.refNumber, pattern));
      const seq = (Number(count) ?? 0) + 1;
      const prjRef = `PRJ-${yy}${mm}-${String(seq).padStart(3, "0")}`;
      const [newProject] = await db.insert(itemsTable).values({
        ...rest,
        clientId: resolvedClientId,
        refNumber: prjRef,
        stageId: firstLiveStage.id,
        sourceItemId: qt.itemId,
        notes: (rest.notes ? rest.notes + "\n\n" : "") + `Project ref: ${prjRef}${sourceRef ? ` | Enquiry ref: ${sourceRef}` : ""}\nCreated from approved quote ${qt.quoteRef} on ${new Date().toLocaleDateString("en-GB")}`,
        sortOrder: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      }).returning({ id: itemsTable.id });

      // Copy services (sub-items) from the quote item to the new live project
      if (newProject) {
        const sourceServices = await db
          .select({ serviceId: itemServicesTable.serviceId, qty: itemServicesTable.qty, unitPrice: itemServicesTable.unitPrice })
          .from(itemServicesTable)
          .where(eq(itemServicesTable.itemId, qt.itemId));

        if (sourceServices.length > 0) {
          await db.insert(itemServicesTable).values(
            sourceServices.map(s => ({
              itemId: newProject.id,
              serviceId: s.serviceId,
              qty: s.qty,
              unitPrice: s.unitPrice,
            }))
          );
        }
      }
    }

    await db.insert(activityTable).values({
      type: "quote_signed",
      description: `Fee proposal ${qt.quoteRef} signed by ${signedByName}`,
      itemId: qt.itemId,
    });

    const settings = data.settings;
    if (settings?.email) {
      await sendSignedNotification({
        to: settings.email,
        clientName: qt.clientName || "Client",
        signedByName,
        quoteRef: qt.quoteRef || "",
        projectTitle: data.item.title,
        companyName: settings.companyName,
        fromEmail: settings.email,
      }).catch(() => {});
    }

    res.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to sign quote";
    res.status(500).json({ error: message });
  }
});

export default router;
