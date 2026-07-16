import { Router } from "express";
import { db } from "@workspace/db";
import { commentsTable, teamMembersTable } from "@workspace/db";
import { eq, asc } from "drizzle-orm";

const router = Router();

router.get("/items/:id/comments", async (req, res) => {
  try {
    const rows = await db.select({
      id: commentsTable.id,
      itemId: commentsTable.itemId,
      body: commentsTable.body,
      authorId: commentsTable.authorId,
      authorName: teamMembersTable.name,
      authorAvatar: teamMembersTable.avatarUrl,
      createdAt: commentsTable.createdAt,
    })
    .from(commentsTable)
    .leftJoin(teamMembersTable, eq(commentsTable.authorId, teamMembersTable.id))
    .where(eq(commentsTable.itemId, Number(req.params.id)))
    .orderBy(asc(commentsTable.createdAt));

    const comments = rows.map(r => ({
      ...r,
      authorName: r.authorName ?? (r.authorId === "website_form" ? "Client (via website)" : "Unknown"),
    }));

    res.json(comments);
  } catch (err) {
    res.status(500).json({ error: "Failed to list comments" });
  }
});

router.post("/items/:id/comments", async (req, res) => {
  try {
    const [comment] = await db.insert(commentsTable)
      .values({ ...req.body, itemId: Number(req.params.id) })
      .returning();
    const member = await db.select().from(teamMembersTable).where(eq(teamMembersTable.id, comment.authorId)).then(r => r[0]);
    res.status(201).json({ ...comment, authorName: member?.name ?? null, authorAvatar: member?.avatarUrl ?? null });
  } catch (err) {
    res.status(400).json({ error: "Failed to create comment" });
  }
});

router.delete("/comments/:id", async (req, res) => {
  try {
    await db.delete(commentsTable).where(eq(commentsTable.id, Number(req.params.id)));
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: "Failed to delete comment" });
  }
});

export default router;
