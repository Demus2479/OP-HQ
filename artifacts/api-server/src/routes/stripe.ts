import { Router } from "express";
import Stripe from "stripe";
import { db } from "@workspace/db";
import { invoicesTable, clientsTable, itemsTable, settingsTable, activityTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  return new Stripe(key, { apiVersion: "2025-06-30.basil" });
}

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

// POST /stripe/create-payment-session — create a Stripe Checkout session for an invoice
router.post("/stripe/create-payment-session", async (req, res) => {
  try {
    const { invoiceId } = req.body as { invoiceId: number };
    if (!invoiceId) return res.status(400).json({ error: "invoiceId is required" });

    const [invoice] = await db.select().from(invoicesTable).where(eq(invoicesTable.id, invoiceId));
    if (!invoice) return res.status(404).json({ error: "Invoice not found" });
    if (!invoice.clientId) return res.status(400).json({ error: "Invoice has no client linked" });

    const [client] = await db.select().from(clientsTable).where(eq(clientsTable.id, invoice.clientId));
    if (!client?.email) return res.status(400).json({ error: "Client has no email address" });

    const [settings] = await db.select().from(settingsTable);
    const settingsAny = settings as unknown as Record<string, string>;
    const companyName = settings?.companyName || "Onn Point Civil Engineering";
    const fromEmail = settingsAny?.quoteFromEmail || "noreply@onnpointcivil.co.uk";
    const logoUrl = settings?.logoUrl;

    const linkedItem = invoice.itemId
      ? (await db.select({ siteAddress: itemsTable.siteAddress }).from(itemsTable).where(eq(itemsTable.id, invoice.itemId)))[0]
      : null;
    const siteAddress = linkedItem?.siteAddress ?? null;

    const totalPence = Math.round(Number(invoice.total || 0) * 100);
    if (totalPence <= 0) return res.status(400).json({ error: "Invoice total must be greater than zero" });

    const stripe = getStripe();

    const proto = req.headers["x-forwarded-proto"] as string || req.protocol;
    const host = req.get("host") || "";
    const appBase = `${proto}://${host}`;

    const description = [
      `Invoice ${invoice.invoiceNumber}`,
      siteAddress,
      invoice.paymentTerms,
    ].filter(Boolean).join(" — ");

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      mode: "payment",
      customer_email: client.email,
      line_items: [
        {
          price_data: {
            currency: "gbp",
            unit_amount: totalPence,
            product_data: {
              name: `Invoice ${invoice.invoiceNumber}`,
              description: description.length > 500 ? description.slice(0, 497) + "…" : description,
            },
          },
          quantity: 1,
        },
      ],
      metadata: {
        invoiceId: String(invoice.id),
        invoiceNumber: invoice.invoiceNumber,
      },
      success_url: `${appBase}/api/stripe/payment-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appBase}/api/stripe/payment-cancelled?invoice_id=${invoice.id}`,
    });

    // Save the session ID to the invoice
    await db.update(invoicesTable).set({
      stripeSessionId: session.id,
      stripePaymentStatus: "pending",
      updatedAt: new Date(),
    } as Record<string, unknown>).where(eq(invoicesTable.id, invoiceId));

    // Return URL only (no email) when ?linkOnly=true
    if ((req.query as Record<string, string>).linkOnly === "true") {
      return res.json({ url: session.url });
    }

    // Build and send the payment request email
    const logoHtml = logoUrl
      ? `<img src="${appBase}/api/storage${logoUrl}" alt="${companyName}" width="160" style="width:160px;height:auto;max-width:160px;display:block;" />`
      : `<span style="font-size:20px;font-weight:700;color:#0f172a;letter-spacing:-0.01em;">${companyName}</span>`;

    const totalFormatted = `£${Number(invoice.total || 0).toLocaleString("en-GB", { minimumFractionDigits: 2 })}`;
    const dueDateFormatted = invoice.dueDate
      ? new Date(invoice.dueDate).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
      : null;

    const siteHtml = siteAddress
      ? `<p style="margin:0 0 24px;color:#0f172a;font-size:16px;font-weight:600;line-height:1.4;">${siteAddress}</p>`
      : "";

    await resendPost({
      from: `${companyName} <${fromEmail}>`,
      to: [client.email],
      subject: `Payment Request – ${invoice.invoiceNumber}${siteAddress ? ` – ${siteAddress}` : ""}`,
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
          <p style="margin:0 0 6px;font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.06em;">Payment Request</p>
          <p style="margin:0 0 20px;color:#334155;font-size:15px;line-height:1.6;">Dear ${client.name},</p>
          <p style="margin:0 0 6px;color:#334155;font-size:15px;line-height:1.6;">Payment is required before we can release your design reports${siteAddress ? ` for:` : "."}</p>
          ${siteHtml}

          <!-- Invoice + amount pills -->
          <table cellpadding="0" cellspacing="0" style="margin:0 0 28px;">
            <tr>
              <td style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:8px 16px;">
                <span style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.06em;display:block;margin-bottom:2px;">Invoice</span>
                <span style="font-size:13px;color:#0f172a;font-weight:600;">${invoice.invoiceNumber}</span>
              </td>
              <td style="width:16px;"></td>
              <td style="background:#b91c1c;border-radius:4px;padding:8px 16px;">
                <span style="font-size:11px;color:rgba(255,255,255,0.75);text-transform:uppercase;letter-spacing:0.06em;display:block;margin-bottom:2px;">Amount Due</span>
                <span style="font-size:15px;color:#ffffff;font-weight:700;">${totalFormatted}</span>
              </td>
              ${dueDateFormatted ? `<td style="width:16px;"></td><td style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:8px 16px;">
                <span style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.06em;display:block;margin-bottom:2px;">Due Date</span>
                <span style="font-size:13px;color:#b91c1c;font-weight:600;">${dueDateFormatted}</span>
              </td>` : ""}
            </tr>
          </table>

          <p style="margin:0 0 28px;color:#334155;font-size:15px;line-height:1.6;">Please click the button below to pay securely online. Your design reports will be released immediately upon confirmation of payment.</p>

          <!-- CTA button -->
          <table cellpadding="0" cellspacing="0" style="margin:0 0 32px;">
            <tr>
              <td style="background:#b91c1c;border-radius:4px;">
                <a href="${session.url}" style="display:inline-block;color:#ffffff;padding:13px 28px;text-decoration:none;font-size:15px;font-weight:600;letter-spacing:0.01em;">Pay ${totalFormatted} Securely</a>
              </td>
            </tr>
          </table>

          <p style="margin:0 0 4px;color:#94a3b8;font-size:12px;">Or copy this link into your browser:</p>
          <p style="margin:0 0 24px;color:#64748b;font-size:12px;word-break:break-all;">${session.url}</p>
          <p style="margin:0;color:#94a3b8;font-size:13px;">If you have any questions about this invoice, please reply to this email.</p>
        </td></tr>

        <!-- Footer -->
        <tr><td style="padding:18px 40px;border-top:1px solid #e2e8f0;background:#f8fafc;">
          <p style="margin:0;color:#94a3b8;font-size:12px;">${companyName} &nbsp;·&nbsp; Payments are processed securely via Stripe.</p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`,
    });

    // Log activity
    if (invoice.itemId) {
      await db.insert(activityTable).values({
        type: "payment_requested",
        description: `Payment request sent to ${client.email} for invoice ${invoice.invoiceNumber} (${totalFormatted})`,
        itemId: invoice.itemId,
      });
    }

    res.json({ success: true, sessionId: session.id, checkoutUrl: session.url });
  } catch (e) {
    console.error("Stripe create session error:", e);
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to create payment session" });
  }
});

// GET /stripe/payment-success — Stripe redirects here after successful payment
router.get("/stripe/payment-success", async (req, res) => {
  try {
    const { session_id } = req.query as { session_id?: string };
    if (!session_id) return res.redirect("/");

    const stripe = getStripe();
    const session = await stripe.checkout.sessions.retrieve(session_id);
    const invoiceId = session.metadata?.invoiceId;

    if (invoiceId) {
      await db.update(invoicesTable).set({
        stripePaymentStatus: "paid",
        stripeSessionId: session_id,
        status: "paid",
        paidAt: new Date(),
        updatedAt: new Date(),
      } as Record<string, unknown>).where(eq(invoicesTable.id, Number(invoiceId)));
    }

    // Simple success page
    res.send(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Payment Successful</title>
<style>body{font-family:'Helvetica Neue',Arial,sans-serif;background:#f1f5f9;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}
.card{background:#fff;border-radius:8px;padding:48px;text-align:center;box-shadow:0 2px 16px rgba(0,0,0,0.08);max-width:480px}
.check{width:64px;height:64px;background:#dcfce7;border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 24px;font-size:32px}
h1{color:#0f172a;margin:0 0 8px;font-size:24px}p{color:#64748b;margin:0 0 24px;font-size:15px;line-height:1.6}
.stripe{font-size:12px;color:#94a3b8}</style></head>
<body><div class="card"><div class="check">✓</div>
<h1>Payment Received</h1>
<p>Thank you — your payment has been confirmed. Your design reports will be released shortly.</p>
<p class="stripe">Powered by Stripe · Payment reference: ${session_id.slice(-8).toUpperCase()}</p>
</div></body></html>`);
  } catch (e) {
    console.error("Payment success handler error:", e);
    res.send("Payment recorded. Thank you.");
  }
});

// GET /stripe/payment-cancelled
router.get("/stripe/payment-cancelled", async (_req, res) => {
  res.send(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Payment Cancelled</title>
<style>body{font-family:'Helvetica Neue',Arial,sans-serif;background:#f1f5f9;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}
.card{background:#fff;border-radius:8px;padding:48px;text-align:center;box-shadow:0 2px 16px rgba(0,0,0,0.08);max-width:480px}
.icon{width:64px;height:64px;background:#fee2e2;border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 24px;font-size:32px}
h1{color:#0f172a;margin:0 0 8px;font-size:24px}p{color:#64748b;margin:0;font-size:15px;line-height:1.6}</style></head>
<body><div class="card"><div class="icon">✕</div>
<h1>Payment Cancelled</h1>
<p>No payment was taken. Please contact us if you have any questions.</p>
</div></body></html>`);
});

// POST /stripe/webhook — Stripe webhook for payment confirmation
router.post("/stripe/webhook", express.raw({ type: "application/json" }), async (req, res) => {
  const sig = req.headers["stripe-signature"] as string;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!webhookSecret) {
    console.warn("STRIPE_WEBHOOK_SECRET not set — skipping webhook verification");
    return res.json({ received: true });
  }

  let event: Stripe.Event;
  try {
    const stripe = getStripe();
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err) {
    console.error("Stripe webhook signature verification failed:", err);
    return res.status(400).json({ error: "Webhook signature verification failed" });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const invoiceId = session.metadata?.invoiceId;
    if (invoiceId) {
      await db.update(invoicesTable).set({
        stripePaymentStatus: "paid",
        stripeSessionId: session.id,
        status: "paid",
        paidAt: new Date(),
        updatedAt: new Date(),
      } as Record<string, unknown>).where(eq(invoicesTable.id, Number(invoiceId)));

      console.log(`Invoice ${invoiceId} marked as paid via Stripe webhook`);
    }
  }

  res.json({ received: true });
});

// Need to import express for raw body parsing in webhook
import express from "express";

export default router;
