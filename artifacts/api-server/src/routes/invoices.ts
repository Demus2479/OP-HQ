import { Router } from "express";
import { db } from "@workspace/db";
import { invoicesTable, clientsTable, itemsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router = Router();

async function enrichInvoice(inv: typeof invoicesTable.$inferSelect) {
  const [client, item] = await Promise.all([
    inv.clientId ? db.select().from(clientsTable).where(eq(clientsTable.id, inv.clientId)).then(r => r[0]) : null,
    inv.itemId ? db.select().from(itemsTable).where(eq(itemsTable.id, inv.itemId)).then(r => r[0]) : null,
  ]);
  return {
    ...inv,
    clientName: client?.name ?? null,
    itemTitle: item?.title ?? null,
    subtotal: inv.subtotal ? Number(inv.subtotal) : null,
    vatRate: inv.vatRate ? Number(inv.vatRate) : null,
    total: inv.total ? Number(inv.total) : null,
    lineItems: inv.lineItems as object[] | null,
  };
}

router.get("/invoices", async (req, res) => {
  try {
    const { status, clientId } = req.query as { status?: string; clientId?: string };
    const conditions = [];
    if (status) conditions.push(eq(invoicesTable.status, status));
    if (clientId) conditions.push(eq(invoicesTable.clientId, Number(clientId)));
    const invs = await (conditions.length
      ? db.select().from(invoicesTable).where(and(...conditions))
      : db.select().from(invoicesTable))
      .orderBy(invoicesTable.createdAt);
    const enriched = await Promise.all(invs.map(enrichInvoice));
    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: "Failed to list invoices" });
  }
});

router.post("/invoices", async (req, res) => {
  try {
    const body = { ...req.body };
    const lineItems = body.lineItems as Array<{ qty: number; unitPrice: number; lineTotal?: number; description: string }> | null;
    const subtotal = lineItems?.reduce((sum, li) => sum + (li.qty * li.unitPrice), 0) ?? 0;
    const vatRate = Number(body.vatRate ?? 20);
    const total = subtotal * (1 + vatRate / 100);
    const [inv] = await db.insert(invoicesTable).values({
      ...body,
      subtotal: String(subtotal),
      vatRate: String(vatRate),
      total: String(total),
    }).returning();
    res.status(201).json(await enrichInvoice(inv));
  } catch (err) {
    res.status(400).json({ error: "Failed to create invoice" });
  }
});

router.get("/invoices/:id", async (req, res) => {
  try {
    const [inv] = await db.select().from(invoicesTable).where(eq(invoicesTable.id, Number(req.params.id)));
    if (!inv) return res.status(404).json({ error: "Invoice not found" });
    res.json(await enrichInvoice(inv));
  } catch (err) {
    res.status(500).json({ error: "Failed to get invoice" });
  }
});

router.patch("/invoices/:id", async (req, res) => {
  try {
    const body = { ...req.body, updatedAt: new Date() };
    const lineItems = body.lineItems as Array<{ qty: number; unitPrice: number }> | null;
    if (lineItems) {
      const subtotal = lineItems.reduce((sum, li) => sum + (li.qty * li.unitPrice), 0);
      const vatRate = Number(body.vatRate ?? 20);
      body.subtotal = String(subtotal);
      body.total = String(subtotal * (1 + vatRate / 100));
    }
    const [inv] = await db.update(invoicesTable).set(body).where(eq(invoicesTable.id, Number(req.params.id))).returning();
    if (!inv) return res.status(404).json({ error: "Invoice not found" });
    res.json(await enrichInvoice(inv));
  } catch (err) {
    res.status(400).json({ error: "Failed to update invoice" });
  }
});

router.delete("/invoices/:id", async (req, res) => {
  try {
    await db.delete(invoicesTable).where(eq(invoicesTable.id, Number(req.params.id)));
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: "Failed to delete invoice" });
  }
});

router.patch("/invoices/:id/status", async (req, res) => {
  try {
    const { status, paidAt } = req.body as { status: string; paidAt?: string };
    const [inv] = await db.update(invoicesTable)
      .set({ status, paidAt: paidAt ? new Date(paidAt) : status === "paid" ? new Date() : null, updatedAt: new Date() })
      .where(eq(invoicesTable.id, Number(req.params.id)))
      .returning();
    if (!inv) return res.status(404).json({ error: "Invoice not found" });
    res.json(await enrichInvoice(inv));
  } catch (err) {
    res.status(400).json({ error: "Failed to update invoice status" });
  }
});

export default router;
