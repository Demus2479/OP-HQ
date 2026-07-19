import { Router } from "express";
import { db } from "@workspace/db";
import { itemsTable, stagesTable, clientsTable } from "@workspace/db";
import { eq, isNull, isNotNull, lt, and } from "drizzle-orm";

const router = Router();

async function purgeExpired() {
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  await db.delete(itemsTable).where(and(isNotNull(itemsTable.deletedAt), lt(itemsTable.deletedAt!, cutoff)));
}

router.get("/bin", async (req, res) => {
  try {
    await purgeExpired();
    const items = await db
      .select()
      .from(itemsTable)
      .where(isNotNull(itemsTable.deletedAt))
      .orderBy(itemsTable.deletedAt);

    const enriched = await Promise.all(
      items.map(async (item) => {
        const [stage] = item.stageId
          ? await db.select({ name: stagesTable.name, boardType: stagesTable.boardType, color: stagesTable.color })
              .from(stagesTable).where(eq(stagesTable.id, item.stageId))
          : [null];
        const [client] = item.clientId
          ? await db.select({ name: clientsTable.name })
              .from(clientsTable).where(eq(clientsTable.id, item.clientId))
          : [null];
        return {
          ...item,
          valueGbp: item.valueGbp ? Number(item.valueGbp) : null,
          stageName: stage?.name ?? null,
          stageColor: stage?.color ?? null,
          boardType: stage?.boardType ?? null,
          clientName: client?.name ?? null,
          expiresAt: item.deletedAt
            ? new Date(new Date(item.deletedAt).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString()
            : null,
        };
      }),
    );
    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: "Failed to list bin" });
  }
});

router.post("/bin/:id/restore", async (req, res) => {
  try {
    const [item] = await db
      .update(itemsTable)
      .set({ deletedAt: null, updatedAt: new Date() })
      .where(and(eq(itemsTable.id, Number(req.params.id)), isNotNull(itemsTable.deletedAt)))
      .returning();
    if (!item) return res.status(404).json({ error: "Item not found in bin" });
    res.json(item);
  } catch (err) {
    res.status(500).json({ error: "Failed to restore item" });
  }
});

router.delete("/bin/:id", async (req, res) => {
  try {
    await db.delete(itemsTable).where(eq(itemsTable.id, Number(req.params.id)));
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: "Failed to permanently delete item" });
  }
});

export default router;
