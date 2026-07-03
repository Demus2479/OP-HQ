import { Router } from "express";
import { db } from "@workspace/db";
import { boardColumnsTable } from "@workspace/db/schema";
import { eq, asc } from "drizzle-orm";

const router = Router();

router.get("/board-columns", async (req, res) => {
  const { boardType } = req.query as { boardType?: string };
  const where = boardType ? eq(boardColumnsTable.boardType, boardType) : undefined;
  const cols = await db.select().from(boardColumnsTable)
    .where(where as any)
    .orderBy(asc(boardColumnsTable.displayOrder), asc(boardColumnsTable.id));
  res.json(cols);
});

router.post("/board-columns", async (req, res) => {
  const { boardType, name, type = "text", displayOrder = 0, options = [] } = req.body as {
    boardType: string; name: string; type?: string; displayOrder?: number; options?: unknown[];
  };
  if (!boardType || !name) return res.status(400).json({ error: "boardType and name required" });
  const [col] = await db.insert(boardColumnsTable).values({ boardType, name, type, displayOrder, options } as any).returning();
  res.json(col);
});

router.patch("/board-columns/:id", async (req, res) => {
  const id = Number(req.params.id);
  const { name, displayOrder, options } = req.body as { name?: string; displayOrder?: number; options?: unknown[] };
  const update: Record<string, unknown> = {};
  if (name !== undefined) update.name = name;
  if (displayOrder !== undefined) update.displayOrder = displayOrder;
  if (options !== undefined) update.options = options;
  const [col] = await db.update(boardColumnsTable).set(update).where(eq(boardColumnsTable.id, id)).returning();
  if (!col) return res.status(404).json({ error: "Not found" });
  res.json(col);
});

router.delete("/board-columns/:id", async (req, res) => {
  const id = Number(req.params.id);
  await db.delete(boardColumnsTable).where(eq(boardColumnsTable.id, id));
  res.json({ ok: true });
});

export default router;
