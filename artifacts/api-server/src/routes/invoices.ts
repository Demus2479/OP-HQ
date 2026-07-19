import { Router } from "express";
import Stripe from "stripe";
import { db } from "@workspace/db";
import { invoicesTable, clientsTable, itemsTable, settingsTable, activityTable, invoicePaymentsTable } from "@workspace/db";
import { eq, desc, and, inArray, sum } from "drizzle-orm";
import { ObjectStorageService } from "../lib/objectStorage";

const router = Router();

async function resendPost(body: object) {
  const apiKey = process.env.ONNPOINT_RESEND_KEY;
  if (!apiKey) throw new Error("ONNPOINT_RESEND_KEY is not set");
  const resp = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Resend error ${resp.status}: ${text}`);
  }
  return resp.json();
}

const objectStorageService = new ObjectStorageService();

async function fetchObjectAsBase64(objectPath: string): Promise<string | null> {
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
    return Buffer.concat(chunks.map(c => Buffer.from(c))).toString("base64");
  } catch {
    return null;
  }
}

function enrichInvoice(inv: typeof invoicesTable.$inferSelect & Record<string, unknown>, siteAddress?: string | null) {
  return {
    ...inv,
    siteAddress: siteAddress ?? null,
    subtotal: inv.subtotal ? Number(inv.subtotal) : null,
    vatRate: inv.vatRate ? Number(inv.vatRate) : null,
    vatAmount: inv.vatAmount ? Number(inv.vatAmount) : null,
    total: inv.total ? Number(inv.total) : null,
    lineItems: inv.lineItems as object[] | null,
  };
}

async function getSiteAddressMap(invs: Array<{ itemId: number | null }>) {
  const itemIds = [...new Set(invs.filter(i => i.itemId).map(i => i.itemId!))] as number[];
  if (itemIds.length === 0) return {} as Record<number, string | null>;
  const items = await db.select({ id: itemsTable.id, siteAddress: itemsTable.siteAddress })
    .from(itemsTable).where(inArray(itemsTable.id, itemIds));
  return Object.fromEntries(items.map(i => [i.id, i.siteAddress])) as Record<number, string | null>;
}

// List all invoices (optional filters)
router.get("/invoices", async (req, res) => {
  try {
    const { status, clientId } = req.query as { status?: string; clientId?: string };
    const conditions = [];
    if (status) conditions.push(eq(invoicesTable.status, status));
    if (clientId) conditions.push(eq(invoicesTable.clientId, Number(clientId)));
    const invs = await (conditions.length
      ? db.select().from(invoicesTable).where(and(...conditions))
      : db.select().from(invoicesTable))
      .orderBy(desc(invoicesTable.createdAt));
    const saMap = await getSiteAddressMap(invs);
    res.json(invs.map(inv => enrichInvoice(inv as typeof inv & Record<string, unknown>, saMap[inv.itemId ?? 0])));
  } catch {
    res.status(500).json({ error: "Failed to list invoices" });
  }
});

// List invoices for a specific item
router.get("/items/:id/invoices", async (req, res) => {
  try {
    const invs = await db
      .select()
      .from(invoicesTable)
      .where(eq(invoicesTable.itemId, Number(req.params.id)))
      .orderBy(desc(invoicesTable.createdAt));
    const saMap = await getSiteAddressMap(invs);
    res.json(invs.map(inv => enrichInvoice(inv as typeof inv & Record<string, unknown>, saMap[inv.itemId ?? 0])));
  } catch {
    res.status(500).json({ error: "Failed to list invoices" });
  }
});

// Get single invoice
router.get("/invoices/:id", async (req, res) => {
  try {
    const [inv] = await db.select().from(invoicesTable).where(eq(invoicesTable.id, Number(req.params.id)));
    if (!inv) return res.status(404).json({ error: "Invoice not found" });
    const saMap = await getSiteAddressMap([inv]);
    res.json(enrichInvoice(inv as typeof inv & Record<string, unknown>, saMap[inv.itemId ?? 0]));
  } catch {
    res.status(500).json({ error: "Failed to get invoice" });
  }
});

// Create invoice
router.post("/invoices", async (req, res) => {
  try {
    const { itemId, lineItems, notes, issueDate, dueDate, vatRate, paymentTerms, billTo } = req.body as {
      itemId: number;
      lineItems: Array<{ description: string; qty: number; unitPrice: number; lineTotal: number }>;
      notes?: string;
      issueDate?: string;
      dueDate?: string;
      vatRate?: number;
      paymentTerms?: string;
      billTo?: { name?: string; company?: string; address?: string; email?: string; phone?: string };
    };

    const [settings] = await db.select().from(settingsTable);
    const prefix = settings?.invoicePrefix || "INV";
    const nextNum = settings?.invoiceNextNumber || 1001;
    const invoiceNumber = `${prefix}-${nextNum}`;

    let resolvedClientId: number | null = null;

    if (itemId) {
      let [item] = await db.select().from(itemsTable).where(eq(itemsTable.id, itemId));
      if (!item) return res.status(404).json({ error: "Item not found" });

      if (billTo && !item.clientId) {
        let cid: number | null = null;
        if (billTo.email) {
          const [existing] = await db.select({ id: clientsTable.id })
            .from(clientsTable).where(eq(clientsTable.email, billTo.email));
          if (existing) cid = existing.id;
        }
        if (!cid && billTo.name) {
          const [created] = await db.insert(clientsTable).values({
            name: billTo.name,
            company: billTo.company || undefined,
            email: billTo.email || undefined,
            phone: billTo.phone || undefined,
            address: billTo.address || undefined,
          }).returning({ id: clientsTable.id });
          cid = created.id;
        }
        if (cid) {
          await db.update(itemsTable).set({ clientId: cid, updatedAt: new Date() }).where(eq(itemsTable.id, itemId));
          item = { ...item, clientId: cid };
        }
      }
      if (billTo && item.clientId) {
        await db.update(clientsTable).set({
          ...(billTo.name    ? { name:    billTo.name    } : {}),
          ...(billTo.company !== undefined ? { company: billTo.company } : {}),
          ...(billTo.address ? { address: billTo.address } : {}),
          ...(billTo.email   ? { email:   billTo.email   } : {}),
          ...(billTo.phone   ? { phone:   billTo.phone   } : {}),
          updatedAt: new Date(),
        }).where(eq(clientsTable.id, item.clientId));
      }
      resolvedClientId = item.clientId;
    } else if (req.body.clientId) {
      resolvedClientId = Number(req.body.clientId);
    }

    const parsedLineItems = Array.isArray(lineItems) ? lineItems : [];
    const subtotal = Math.round(parsedLineItems.reduce((sum, li) => sum + (Number(li.lineTotal) || 0), 0) * 100) / 100;
    const effectiveVatRate = vatRate !== undefined ? vatRate : Number(settings?.defaultVatRate ?? 20);
    const vatAmount = Math.round(subtotal * effectiveVatRate) / 100;
    const total = Math.round((subtotal + vatAmount) * 100) / 100;

    const [inv] = await db.insert(invoicesTable).values({
      itemId: itemId || null,
      clientId: resolvedClientId,
      invoiceNumber,
      status: "draft",
      issueDate: issueDate || new Date().toISOString().split("T")[0],
      dueDate: dueDate || null,
      notes: notes || null,
      paymentTerms: paymentTerms || (settings as unknown as Record<string, string>)?.defaultPaymentTerms || null,
      lineItems: parsedLineItems,
      subtotal: String(subtotal),
      vatRate: String(effectiveVatRate),
      vatAmount: String(vatAmount),
      total: String(total),
    } as unknown as Parameters<typeof db.insert<typeof invoicesTable>>[0]).returning();

    if (settings?.id) {
      await db.update(settingsTable).set({ invoiceNextNumber: nextNum + 1 }).where(eq(settingsTable.id, settings.id));
    }

    await db.insert(activityTable).values({
      type: "invoice_created",
      description: `Invoice ${invoiceNumber} created`,
      itemId: itemId || null,
    });

    res.status(201).json(enrichInvoice(inv as typeof inv & Record<string, unknown>));
  } catch (e) {
    console.error("Create invoice error:", e);
    res.status(500).json({ error: "Failed to create invoice" });
  }
});

// Update invoice
router.patch("/invoices/:id", async (req, res) => {
  try {
    const body = { ...req.body, updatedAt: new Date() };
    if (body.lineItems) {
      const lineItems = body.lineItems as Array<{ qty: number; unitPrice: number; lineTotal?: number }>;
      const subtotal = Math.round(lineItems.reduce((sum, li) => sum + (Number(li.lineTotal) || li.qty * li.unitPrice), 0) * 100) / 100;
      const vatRate = Number(body.vatRate ?? 20);
      const vatAmount = Math.round(subtotal * vatRate) / 100;
      body.subtotal = String(subtotal);
      body.vatAmount = String(vatAmount);
      body.total = String(Math.round((subtotal + vatAmount) * 100) / 100);
    }
    const [inv] = await db.update(invoicesTable).set(body).where(eq(invoicesTable.id, Number(req.params.id))).returning();
    if (!inv) return res.status(404).json({ error: "Invoice not found" });
    res.json(enrichInvoice(inv as typeof inv & Record<string, unknown>));
  } catch {
    res.status(400).json({ error: "Failed to update invoice" });
  }
});

// Delete invoice
router.delete("/invoices/:id", async (req, res) => {
  try {
    await db.delete(invoicesTable).where(eq(invoicesTable.id, Number(req.params.id)));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Failed to delete invoice" });
  }
});

// Update invoice status (dedicated endpoint)
router.patch("/invoices/:id/status", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body as { status: string };
    if (!status) return res.status(400).json({ error: "status is required" });
    const update: Record<string, unknown> = { status, updatedAt: new Date() };
    if (status === "paid") update.paidAt = new Date();
    if (status === "sent") update.sentAt = new Date();
    if (status === "viewed") update.viewedAt = new Date();
    const [inv] = await db.update(invoicesTable).set(update).where(eq(invoicesTable.id, id)).returning();
    if (!inv) return res.status(404).json({ error: "Invoice not found" });
    if (inv.itemId) {
      await db.insert(activityTable).values({
        type: `invoice_${status}`,
        description: `Invoice ${inv.invoiceNumber} marked as ${status}`,
        itemId: inv.itemId,
      });
    }
    res.json(enrichInvoice(inv as typeof inv & Record<string, unknown>));
  } catch {
    res.status(500).json({ error: "Failed to update invoice status" });
  }
});

// Duplicate invoice
router.post("/invoices/:id/duplicate", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [src] = await db.select().from(invoicesTable).where(eq(invoicesTable.id, id));
    if (!src) return res.status(404).json({ error: "Invoice not found" });

    const [settings] = await db.select().from(settingsTable);
    const prefix = settings?.invoicePrefix || "INV";
    const nextNum = settings?.invoiceNextNumber || 1001;
    const invoiceNumber = `${prefix}-${nextNum}`;

    const [dup] = await db.insert(invoicesTable).values({
      itemId: src.itemId,
      clientId: src.clientId,
      invoiceNumber,
      status: "draft",
      issueDate: new Date().toISOString().split("T")[0],
      dueDate: src.dueDate,
      notes: src.notes,
      paymentTerms: src.paymentTerms,
      lineItems: src.lineItems,
      subtotal: src.subtotal,
      vatRate: src.vatRate,
      vatAmount: src.vatAmount,
      total: src.total,
    } as unknown as Parameters<typeof db.insert<typeof invoicesTable>>[0]).returning();

    if (settings?.id) {
      await db.update(settingsTable).set({ invoiceNextNumber: nextNum + 1 }).where(eq(settingsTable.id, settings.id));
    }

    res.status(201).json(enrichInvoice(dup as typeof dup & Record<string, unknown>));
  } catch (e) {
    console.error("Duplicate invoice error:", e);
    res.status(500).json({ error: "Failed to duplicate invoice" });
  }
});

// Mark invoice as paid
router.patch("/invoices/:id/mark-viewed", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [inv] = await db
      .update(invoicesTable)
      .set({ status: "viewed", viewedAt: new Date(), updatedAt: new Date() })
      .where(eq(invoicesTable.id, id))
      .returning();
    if (!inv) return res.status(404).json({ error: "Invoice not found" });
    if (inv.itemId) {
      await db.insert(activityTable).values({
        type: "invoice_viewed",
        description: `Invoice ${inv.invoiceNumber} marked as viewed`,
        itemId: inv.itemId,
      });
    }
    res.json(enrichInvoice(inv as typeof inv & Record<string, unknown>));
  } catch {
    res.status(500).json({ error: "Failed to mark invoice as viewed" });
  }
});

router.patch("/invoices/:id/mark-paid", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { paidAt, paymentMethod, paymentNotes } = req.body as {
      paidAt?: string;
      paymentMethod?: string;
      paymentNotes?: string;
    };
    const [inv] = await db
      .update(invoicesTable)
      .set({
        status: "paid",
        paidAt: paidAt ? new Date(paidAt) : new Date(),
        paymentMethod: paymentMethod ?? null,
        paymentNotes: paymentNotes ?? null,
        updatedAt: new Date(),
      })
      .where(eq(invoicesTable.id, id))
      .returning();
    if (!inv) return res.status(404).json({ error: "Invoice not found" });
    if (inv.itemId) {
      const methodNote = paymentMethod ? ` via ${paymentMethod}` : "";
      await db.insert(activityTable).values({
        type: "invoice_paid",
        description: `Invoice ${inv.invoiceNumber} marked as paid${methodNote}`,
        itemId: inv.itemId,
      });
    }
    res.json(enrichInvoice(inv as typeof inv & Record<string, unknown>));
  } catch {
    res.status(500).json({ error: "Failed to mark invoice as paid" });
  }
});

// GET payments for an invoice
router.get("/invoices/:id/payments", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [invoice] = await db.select().from(invoicesTable).where(eq(invoicesTable.id, id));
    if (!invoice) return res.status(404).json({ error: "Invoice not found" });
    const payments = await db
      .select()
      .from(invoicePaymentsTable)
      .where(eq(invoicePaymentsTable.invoiceId, id))
      .orderBy(desc(invoicePaymentsTable.paidAt));
    const totalPaid = payments.reduce((acc, p) => acc + Number(p.amount), 0);
    const remaining = Math.max(0, Number(invoice.total ?? 0) - totalPaid);
    res.json({ payments, totalPaid, remaining });
  } catch {
    res.status(500).json({ error: "Failed to fetch payments" });
  }
});

// POST add a payment to an invoice
router.post("/invoices/:id/payments", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { amount, paidAt, paymentMethod, paymentNotes } = req.body as {
      amount: number;
      paidAt?: string;
      paymentMethod?: string;
      paymentNotes?: string;
    };
    if (!amount || Number(amount) <= 0) return res.status(400).json({ error: "Amount must be greater than zero" });

    const [invoice] = await db.select().from(invoicesTable).where(eq(invoicesTable.id, id));
    if (!invoice) return res.status(404).json({ error: "Invoice not found" });

    const paymentDate = paidAt ? new Date(paidAt) : new Date();

    await db.insert(invoicePaymentsTable).values({
      invoiceId: id,
      amount: String(Number(amount).toFixed(2)),
      paidAt: paymentDate,
      paymentMethod: paymentMethod ?? null,
      paymentNotes: paymentNotes ?? null,
    });

    const allPayments = await db
      .select()
      .from(invoicePaymentsTable)
      .where(eq(invoicePaymentsTable.invoiceId, id))
      .orderBy(desc(invoicePaymentsTable.paidAt));

    const totalPaid = allPayments.reduce((acc, p) => acc + Number(p.amount), 0);
    const invoiceTotal = Number(invoice.total ?? 0);
    const remaining = Math.max(0, invoiceTotal - totalPaid);

    const newStatus = totalPaid >= invoiceTotal ? "paid" : "partially_paid";
    const methodNote = paymentMethod ? ` via ${paymentMethod}` : "";
    const amountFmt = `£${Number(amount).toLocaleString("en-GB", { minimumFractionDigits: 2 })}`;

    const [updatedInv] = await db
      .update(invoicesTable)
      .set({
        status: newStatus,
        paidAt: newStatus === "paid" ? paymentDate : invoice.paidAt,
        paymentMethod: paymentMethod ?? invoice.paymentMethod,
        paymentNotes: paymentNotes ?? invoice.paymentNotes,
        updatedAt: new Date(),
      })
      .where(eq(invoicesTable.id, id))
      .returning();

    if (invoice.itemId) {
      await db.insert(activityTable).values({
        type: "invoice_paid",
        description: `Payment of ${amountFmt} recorded on ${invoice.invoiceNumber}${methodNote}${remaining > 0 ? ` — £${remaining.toLocaleString("en-GB", { minimumFractionDigits: 2 })} remaining` : " — fully paid"}`,
        itemId: invoice.itemId,
      });
    }

    res.json({
      invoice: enrichInvoice(updatedInv as typeof updatedInv & Record<string, unknown>),
      payments: allPayments,
      totalPaid,
      remaining,
    });
  } catch {
    res.status(500).json({ error: "Failed to record payment" });
  }
});

// Send invoice email
router.post("/invoices/:id/send", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { pdfPath, pdfBase64 } = req.body as { pdfPath?: string; pdfBase64?: string };

    const [invoice] = await db.select().from(invoicesTable).where(eq(invoicesTable.id, id));
    if (!invoice) return res.status(404).json({ error: "Invoice not found" });
    if (!invoice.clientId) return res.status(400).json({ error: "Invoice has no client linked" });

    const linkedItem = invoice.itemId
      ? (await db.select({ siteAddress: itemsTable.siteAddress }).from(itemsTable).where(eq(itemsTable.id, invoice.itemId)))[0]
      : null;
    const siteAddress = linkedItem?.siteAddress ?? null;
    const safeAddr = siteAddress ? ` - ${siteAddress.replace(/[/\\:*?"<>|\n]/g, " ").trim()}` : "";

    const [client] = await db.select().from(clientsTable).where(eq(clientsTable.id, invoice.clientId));
    if (!client?.email) return res.status(400).json({ error: "Client has no email address" });

    const [settings] = await db.select().from(settingsTable);
    const settingsAny = settings as unknown as Record<string, string>;
    const companyName = settings?.companyName || "Onn Point Civil Engineering";
    const tagline = settingsAny?.tagline || "Civil Engineering Design Consultancy";
    const fromEmail = settingsAny?.quoteFromEmail || "noreply@onnpointcivil.co.uk";
    const logoUrl = settings?.logoUrl;

    const proto = req.headers["x-forwarded-proto"] as string || req.protocol;
    const host = req.get("host") || "";
    const appBase = `${proto}://${host}`;

    const logoHtml = logoUrl
      ? `<img src="${appBase}/api/storage${logoUrl}" alt="${companyName}" width="160" style="width:160px;height:auto;max-width:160px;display:block;" />`
      : `<span style="font-size:20px;font-weight:700;color:#0f172a;letter-spacing:-0.01em;">${companyName}</span>`;

    const attachments: { filename: string; content: string }[] = [];
    const pdfObjectPath = pdfPath || (invoice as unknown as Record<string, string>).pdfPath;
    if (pdfBase64) {
      attachments.push({ filename: `${invoice.invoiceNumber}${safeAddr}.pdf`, content: pdfBase64 });
    } else if (pdfObjectPath) {
      const b64 = await fetchObjectAsBase64(pdfObjectPath);
      if (b64) attachments.push({ filename: `${invoice.invoiceNumber}${safeAddr}.pdf`, content: b64 });
    }

    const totalFormatted = `£${Number(invoice.total || 0).toLocaleString("en-GB", { minimumFractionDigits: 2 })}`;
    const dueDateFormatted = invoice.dueDate
      ? new Date(invoice.dueDate).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
      : null;
    const issueDateFormatted = invoice.issueDate
      ? new Date(invoice.issueDate).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
      : "";

    const subtotalFormatted = `£${Number(invoice.subtotal || 0).toLocaleString("en-GB", { minimumFractionDigits: 2 })}`;
    const vatAmountFormatted = `£${Number(invoice.vatAmount || 0).toLocaleString("en-GB", { minimumFractionDigits: 2 })}`;
    const vatRate = Number(invoice.vatRate ?? 20);

    // Try to create a Stripe checkout session so we can embed a pay button
    let stripeCheckoutUrl: string | null = null;
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    const totalAmount = Number(invoice.total || 0);
    if (stripeKey && totalAmount > 0) {
      try {
        const stripe = new Stripe(stripeKey, { apiVersion: "2025-06-30.basil" });
        const totalPence = Math.round(totalAmount * 100);
        const description = [`Invoice ${invoice.invoiceNumber}`, siteAddress, invoice.paymentTerms].filter(Boolean).join(" — ");
        const session = await stripe.checkout.sessions.create({
          payment_method_types: ["card"],
          mode: "payment",
          customer_email: client.email,
          line_items: [{
            price_data: {
              currency: "gbp",
              unit_amount: totalPence,
              product_data: {
                name: `Invoice ${invoice.invoiceNumber}`,
                description: description.length > 500 ? description.slice(0, 497) + "…" : description,
              },
            },
            quantity: 1,
          }],
          metadata: { invoiceId: String(invoice.id), invoiceNumber: invoice.invoiceNumber },
          success_url: `${appBase}/api/stripe/payment-success?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${appBase}/api/stripe/payment-cancelled?invoice_id=${invoice.id}`,
        });
        stripeCheckoutUrl = session.url;
        await db.update(invoicesTable).set({
          stripeSessionId: session.id,
          stripePaymentStatus: "pending",
          updatedAt: new Date(),
        } as Record<string, unknown>).where(eq(invoicesTable.id, id));
      } catch {
        // Non-fatal — email sends without pay button if Stripe fails
      }
    }

    const payButtonHtml = stripeCheckoutUrl ? `
          <!-- Pay button -->
          <table cellpadding="0" cellspacing="0" style="margin:0 0 16px;">
            <tr>
              <td style="background:#15803d;border-radius:4px;">
                <a href="${stripeCheckoutUrl}" style="display:inline-block;color:#ffffff;padding:14px 32px;text-decoration:none;font-size:16px;font-weight:700;letter-spacing:0.01em;">Pay ${totalFormatted} Securely →</a>
              </td>
            </tr>
          </table>
          <p style="margin:0 0 4px;color:#94a3b8;font-size:12px;">Or copy this link into your browser:</p>
          <p style="margin:0 0 28px;color:#64748b;font-size:12px;word-break:break-all;">${stripeCheckoutUrl}</p>
    ` : "";

    const paymentTermsHtml = invoice.paymentTerms
      ? `<div style="margin:0 0 24px;padding:14px 16px;background:#f8fafc;border-radius:4px;border-left:3px solid #b91c1c;"><p style="margin:0;color:#475569;font-size:13px;line-height:1.5;"><strong style="color:#0f172a;">Payment Terms:</strong> ${invoice.paymentTerms}</p></div>`
      : "";

    await resendPost({
      from: `${companyName} <${fromEmail}>`,
      to: [client.email],
      subject: `Invoice ${invoice.invoiceNumber}${siteAddress ? ` – ${siteAddress}` : ""}`,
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
        <tr><td style="padding:36px 40px 32px;">
          <p style="margin:0 0 20px;color:#334155;font-size:15px;line-height:1.6;">Dear ${client.name},</p>

          <p style="margin:0 0 16px;color:#0f172a;font-size:15px;line-height:1.7;">You'll be pleased to know that the full design is now complete, in line with our agreed terms. Please make arrangements to clear the attached invoice to enable us to issue the full design package.</p>

          ${siteAddress ? `<p style="margin:0 0 24px;color:#475569;font-size:14px;line-height:1.6;"><strong style="color:#0f172a;">Site:</strong> ${siteAddress}</p>` : ""}

          <!-- Reference pills -->
          <table cellpadding="0" cellspacing="0" style="margin:0 0 28px;">
            <tr>
              <td style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:8px 16px;">
                <span style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.06em;display:block;margin-bottom:2px;">Invoice Number</span>
                <span style="font-size:13px;color:#0f172a;font-weight:600;">${invoice.invoiceNumber}</span>
              </td>
              ${issueDateFormatted ? `<td style="width:12px;"></td><td style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:8px 16px;">
                <span style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.06em;display:block;margin-bottom:2px;">Issue Date</span>
                <span style="font-size:13px;color:#0f172a;font-weight:600;">${issueDateFormatted}</span>
              </td>` : ""}
              ${dueDateFormatted ? `<td style="width:12px;"></td><td style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:8px 16px;">
                <span style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.06em;display:block;margin-bottom:2px;">Due Date</span>
                <span style="font-size:13px;color:#b91c1c;font-weight:600;">${dueDateFormatted}</span>
              </td>` : ""}
            </tr>
          </table>

          <!-- Line items table -->
          <div style="border:1px solid #e2e8f0;border-radius:4px;overflow:hidden;margin:0 0 0;">
            <table width="100%" cellpadding="0" cellspacing="0">
              <tr style="background:#f8fafc;border-bottom:1px solid #e2e8f0;">
                <td style="padding:8px 16px;font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:0.06em;font-weight:600;">Service</td>
                <td style="padding:8px 12px;font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:0.06em;font-weight:600;text-align:center;width:50px;">Qty</td>
                <td style="padding:8px 16px;font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:0.06em;font-weight:600;text-align:right;width:90px;">Amount</td>
              </tr>
              ${(() => {
                const lineItems = (invoice.lineItems as Array<{ description?: string; qty?: number; unitPrice?: number; lineTotal?: number }> | null) ?? [];
                return lineItems.map((li, idx) => {
                  const lineTotal = li.lineTotal ?? (Number(li.qty ?? 1) * Number(li.unitPrice ?? 0));
                  const bg = idx % 2 === 0 ? "#ffffff" : "#fafafa";
                  return `<tr style="background:${bg};border-top:1px solid #f1f5f9;">
                    <td style="padding:10px 16px;font-size:14px;color:#0f172a;line-height:1.4;">${li.description ?? ""}</td>
                    <td style="padding:10px 12px;font-size:14px;color:#475569;text-align:center;">${Number(li.qty ?? 1)}</td>
                    <td style="padding:10px 16px;font-size:14px;color:#0f172a;font-weight:600;text-align:right;white-space:nowrap;">£${Number(lineTotal).toLocaleString("en-GB", { minimumFractionDigits: 2 })}</td>
                  </tr>`;
                }).join("");
              })()}
              <tr style="background:#f8fafc;border-top:2px solid #e2e8f0;">
                <td colspan="2" style="padding:10px 16px;font-size:13px;color:#475569;">Subtotal (ex. VAT)</td>
                <td style="padding:10px 16px;font-size:13px;color:#0f172a;font-weight:600;text-align:right;">${subtotalFormatted}</td>
              </tr>
              <tr style="background:#f8fafc;">
                <td colspan="2" style="padding:6px 16px;font-size:13px;color:#475569;">VAT (${vatRate}%)</td>
                <td style="padding:6px 16px;font-size:13px;color:#0f172a;font-weight:600;text-align:right;">${vatAmountFormatted}</td>
              </tr>
              <tr style="background:#b91c1c;">
                <td colspan="2" style="padding:12px 16px;font-size:15px;color:#ffffff;font-weight:700;">Total Due</td>
                <td style="padding:12px 16px;font-size:15px;color:#ffffff;font-weight:700;text-align:right;">${totalFormatted}</td>
              </tr>
            </table>
          </div>

          ${paymentTermsHtml ? `<div style="margin-top:20px;">${paymentTermsHtml}</div>` : `<div style="height:24px;"></div>`}

          ${payButtonHtml}

          <p style="margin:0;color:#475569;font-size:14px;line-height:1.6;">If you have any questions regarding this invoice, please don't hesitate to get in touch by replying to this email.</p>
        </td></tr>

        <!-- Footer -->
        <tr><td style="padding:18px 40px;border-top:1px solid #e2e8f0;background:#f8fafc;">
          <p style="margin:0;color:#94a3b8;font-size:12px;">${companyName} &nbsp;·&nbsp; ${stripeCheckoutUrl ? "Payments are processed securely via Stripe." : "If you have any questions, please reply to this email."}</p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`,
    });

    const updatePayload: Record<string, unknown> = { status: "sent", sentAt: new Date(), updatedAt: new Date() };
    if (pdfPath) updatePayload.pdfPath = pdfPath;
    await db.update(invoicesTable).set(updatePayload).where(eq(invoicesTable.id, id));

    if (invoice.itemId) {
      await db.insert(activityTable).values({
        type: "invoice_sent",
        description: `Invoice ${invoice.invoiceNumber} sent to ${client.email}`,
        itemId: invoice.itemId,
      });
    }

    res.json({ ok: true });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    console.error("Invoice send error:", msg);
    res.status(500).json({ error: `Failed to send invoice: ${msg}` });
  }
});

export default router;
