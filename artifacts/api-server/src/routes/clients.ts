import { Router } from "express";
import { db } from "@workspace/db";
import { clientsTable, itemsTable, invoicesTable, appointmentsTable, stagesTable } from "@workspace/db";
import { eq, like, or, sql } from "drizzle-orm";

const router = Router();

router.get("/clients", async (req, res) => {
  try {
    const { search } = req.query as { search?: string };
    let query = db.select().from(clientsTable);
    if (search) {
      const clients = await db.select().from(clientsTable).where(
        or(like(clientsTable.name, `%${search}%`), like(clientsTable.company, `%${search}%`), like(clientsTable.email, `%${search}%`))
      );
      return res.json(clients);
    }
    const clients = await query.orderBy(clientsTable.name);
    res.json(clients);
  } catch (err) {
    res.status(500).json({ error: "Failed to list clients" });
  }
});

router.post("/clients", async (req, res) => {
  try {
    const [client] = await db.insert(clientsTable).values(req.body).returning();
    res.status(201).json(client);
  } catch (err) {
    res.status(400).json({ error: "Failed to create client" });
  }
});

router.get("/clients/:id", async (req, res) => {
  try {
    const [client] = await db.select().from(clientsTable).where(eq(clientsTable.id, Number(req.params.id)));
    if (!client) return res.status(404).json({ error: "Client not found" });
    res.json(client);
  } catch (err) {
    res.status(500).json({ error: "Failed to get client" });
  }
});

router.patch("/clients/:id", async (req, res) => {
  try {
    const [client] = await db.update(clientsTable)
      .set({ ...req.body, updatedAt: new Date() })
      .where(eq(clientsTable.id, Number(req.params.id)))
      .returning();
    if (!client) return res.status(404).json({ error: "Client not found" });
    res.json(client);
  } catch (err) {
    res.status(400).json({ error: "Failed to update client" });
  }
});

router.delete("/clients/:id", async (req, res) => {
  const clientId = Number(req.params.id);
  try {
    // Unlink from items, invoices, and appointments before deleting
    await db.update(itemsTable).set({ clientId: null }).where(eq(itemsTable.clientId, clientId));
    await db.update(invoicesTable).set({ clientId: null }).where(eq(invoicesTable.clientId, clientId));
    await db.update(appointmentsTable).set({ clientId: null }).where(eq(appointmentsTable.clientId, clientId));
    await db.delete(clientsTable).where(eq(clientsTable.id, clientId));
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: "Failed to delete client" });
  }
});

router.get("/clients/:id/items", async (req, res) => {
  try {
    const items = await db
      .select({
        id: itemsTable.id,
        title: itemsTable.title,
        description: itemsTable.description,
        stageId: itemsTable.stageId,
        stageName: stagesTable.name,
        stageColor: stagesTable.color,
        clientId: itemsTable.clientId,
        clientName: sql<string | null>`null`,
        priority: itemsTable.priority,
        valueGbp: sql<number | null>`${itemsTable.valueGbp}::float`,
        dueDate: itemsTable.dueDate,
        siteAddress: itemsTable.siteAddress,
        planningRef: itemsTable.planningRef,
        targetSubmissionDate: itemsTable.targetSubmissionDate,
        notes: itemsTable.notes,
        subtaskCount: sql<number>`0`,
        subtaskCompletedCount: sql<number>`0`,
        assignees: sql<[]>`'[]'::json`,
        serviceNames: sql<string[]>`'[]'::json`,
        createdAt: itemsTable.createdAt,
        updatedAt: itemsTable.updatedAt,
      })
      .from(itemsTable)
      .leftJoin(stagesTable, eq(itemsTable.stageId, stagesTable.id))
      .where(eq(itemsTable.clientId, Number(req.params.id)))
      .orderBy(itemsTable.createdAt);
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: "Failed to get client items" });
  }
});

export default router;
