import { Router } from "express";
import { db } from "@workspace/db";
import { remindersTable, itemsTable, clientsTable, stagesTable } from "@workspace/db";
import { eq, asc, desc } from "drizzle-orm";

const router = Router();

router.get("/reminders", async (req, res) => {
  try {
    const { itemId, pending } = req.query as Record<string, string>;
    let rows = await db
      .select({
        id: remindersTable.id,
        itemId: remindersTable.itemId,
        title: remindersTable.title,
        dueAt: remindersTable.dueAt,
        notes: remindersTable.notes,
        completed: remindersTable.completed,
        createdBy: remindersTable.createdBy,
        createdAt: remindersTable.createdAt,
        itemTitle: itemsTable.title,
        clientName: clientsTable.name,
      })
      .from(remindersTable)
      .leftJoin(itemsTable, eq(remindersTable.itemId, itemsTable.id))
      .leftJoin(clientsTable, eq(itemsTable.clientId, clientsTable.id))
      .orderBy(asc(remindersTable.dueAt));

    if (itemId) rows = rows.filter(r => r.itemId === Number(itemId));
    if (pending === "true") rows = rows.filter(r => !r.completed);

    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: "Failed to list reminders" });
  }
});

router.get("/items/:id/reminders", async (req, res) => {
  try {
    const rows = await db
      .select()
      .from(remindersTable)
      .where(eq(remindersTable.itemId, Number(req.params.id)))
      .orderBy(asc(remindersTable.dueAt));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: "Failed to list reminders" });
  }
});

router.post("/reminders", async (req, res) => {
  try {
    const { itemId, title, dueAt, notes, createdBy } = req.body;
    if (!title || !dueAt) return res.status(400).json({ error: "title and dueAt are required" });
    const [row] = await db
      .insert(remindersTable)
      .values({ itemId: itemId ? Number(itemId) : null, title, dueAt: new Date(dueAt), notes: notes || null, createdBy: createdBy || null })
      .returning();
    res.status(201).json(row);
  } catch (err) {
    res.status(400).json({ error: "Failed to create reminder" });
  }
});

router.patch("/reminders/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { completed, title, dueAt, notes } = req.body;
    const update: Record<string, unknown> = {};
    if (completed !== undefined) update.completed = completed;
    if (title !== undefined) update.title = title;
    if (dueAt !== undefined) update.dueAt = new Date(dueAt);
    if (notes !== undefined) update.notes = notes;
    const [row] = await db.update(remindersTable).set(update).where(eq(remindersTable.id, id)).returning();
    res.json(row);
  } catch (err) {
    res.status(400).json({ error: "Failed to update reminder" });
  }
});

router.delete("/reminders/:id", async (req, res) => {
  try {
    await db.delete(remindersTable).where(eq(remindersTable.id, Number(req.params.id)));
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: "Failed to delete reminder" });
  }
});

export default router;
