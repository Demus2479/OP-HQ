import { Router } from "express";
import { db } from "@workspace/db";
import { activityTable, itemsTable, teamMembersTable } from "@workspace/db";
import { eq, desc, and } from "drizzle-orm";
import { sql } from "drizzle-orm";

const router = Router();

router.get("/activity", async (req, res) => {
  try {
    const { itemId, limit } = req.query as { itemId?: string; limit?: string };
    const conditions = [];
    if (itemId) conditions.push(eq(activityTable.itemId, Number(itemId)));
    const rows = await (conditions.length
      ? db.select().from(activityTable).where(and(...conditions))
      : db.select().from(activityTable))
      .orderBy(desc(activityTable.createdAt))
      .limit(limit ? Number(limit) : 50);

    const enriched = await Promise.all(rows.map(async (row) => {
      const [item, user] = await Promise.all([
        row.itemId ? db.select().from(itemsTable).where(eq(itemsTable.id, row.itemId)).then(r => r[0]) : null,
        row.userId ? db.select().from(teamMembersTable).where(eq(teamMembersTable.id, row.userId)).then(r => r[0]) : null,
      ]);
      return { ...row, itemTitle: item?.title ?? null, userName: user?.name ?? null };
    }));
    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: "Failed to list activity" });
  }
});

export default router;
