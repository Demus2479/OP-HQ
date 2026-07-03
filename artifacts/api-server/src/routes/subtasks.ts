import { Router } from "express";
import { db } from "@workspace/db";
import { subtasksTable, teamMembersTable } from "@workspace/db";
import { eq, asc } from "drizzle-orm";

const router = Router();

router.get("/items/:id/subtasks", async (req, res) => {
  try {
    const subtasks = await db.select({
      id: subtasksTable.id,
      itemId: subtasksTable.itemId,
      title: subtasksTable.title,
      completed: subtasksTable.completed,
      assigneeId: subtasksTable.assigneeId,
      assigneeName: teamMembersTable.name,
      dueDate: subtasksTable.dueDate,
      createdAt: subtasksTable.createdAt,
    })
    .from(subtasksTable)
    .leftJoin(teamMembersTable, eq(subtasksTable.assigneeId, teamMembersTable.id))
    .where(eq(subtasksTable.itemId, Number(req.params.id)))
    .orderBy(asc(subtasksTable.createdAt));
    res.json(subtasks);
  } catch (err) {
    res.status(500).json({ error: "Failed to list subtasks" });
  }
});

router.post("/items/:id/subtasks", async (req, res) => {
  try {
    const [subtask] = await db.insert(subtasksTable)
      .values({ ...req.body, itemId: Number(req.params.id) })
      .returning();
    res.status(201).json({ ...subtask, assigneeName: null });
  } catch (err) {
    res.status(400).json({ error: "Failed to create subtask" });
  }
});

router.patch("/subtasks/:id", async (req, res) => {
  try {
    const [subtask] = await db.update(subtasksTable)
      .set(req.body)
      .where(eq(subtasksTable.id, Number(req.params.id)))
      .returning();
    if (!subtask) return res.status(404).json({ error: "Subtask not found" });
    const member = subtask.assigneeId
      ? await db.select().from(teamMembersTable).where(eq(teamMembersTable.id, subtask.assigneeId)).then(r => r[0])
      : null;
    res.json({ ...subtask, assigneeName: member?.name ?? null });
  } catch (err) {
    res.status(400).json({ error: "Failed to update subtask" });
  }
});

router.delete("/subtasks/:id", async (req, res) => {
  try {
    await db.delete(subtasksTable).where(eq(subtasksTable.id, Number(req.params.id)));
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: "Failed to delete subtask" });
  }
});

export default router;
