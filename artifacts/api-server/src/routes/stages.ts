import { Router } from "express";
import { db } from "@workspace/db";
import { stagesTable, itemsTable } from "@workspace/db";
import { eq, asc } from "drizzle-orm";

const router = Router();

router.get("/stages", async (req, res) => {
  try {
    const stages = await db.select().from(stagesTable).orderBy(asc(stagesTable.order));
    res.json(stages);
  } catch (err) {
    res.status(500).json({ error: "Failed to list stages" });
  }
});

router.post("/stages", async (req, res) => {
  try {
    const allStages = await db.select().from(stagesTable);
    const order = req.body.order ?? allStages.length;
    const [stage] = await db.insert(stagesTable).values({ ...req.body, order }).returning();
    res.status(201).json(stage);
  } catch (err) {
    res.status(400).json({ error: "Failed to create stage" });
  }
});

router.patch("/stages/:id", async (req, res) => {
  try {
    const [stage] = await db.update(stagesTable)
      .set(req.body)
      .where(eq(stagesTable.id, Number(req.params.id)))
      .returning();
    if (!stage) return res.status(404).json({ error: "Stage not found" });
    res.json(stage);
  } catch (err) {
    res.status(400).json({ error: "Failed to update stage" });
  }
});

router.delete("/stages/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    // Delete items in this stage first (child tables cascade from items)
    await db.delete(itemsTable).where(eq(itemsTable.stageId, id));
    await db.delete(stagesTable).where(eq(stagesTable.id, id));
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: "Failed to delete stage" });
  }
});

router.post("/stages/reorder", async (req, res) => {
  try {
    const { stageIds } = req.body as { stageIds: number[] };
    await Promise.all(
      stageIds.map((id, index) =>
        db.update(stagesTable).set({ order: index }).where(eq(stagesTable.id, id))
      )
    );
    const stages = await db.select().from(stagesTable).orderBy(asc(stagesTable.order));
    res.json(stages);
  } catch (err) {
    res.status(500).json({ error: "Failed to reorder stages" });
  }
});

export default router;
