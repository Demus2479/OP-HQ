import { Router } from "express";
import { db } from "@workspace/db";
import { teamMembersTable } from "@workspace/db";
import { eq, asc } from "drizzle-orm";

const router = Router();

router.get("/team", async (req, res) => {
  try {
    const members = await db.select().from(teamMembersTable).orderBy(asc(teamMembersTable.name));
    res.json(members);
  } catch (err) {
    res.status(500).json({ error: "Failed to list team members" });
  }
});

router.post("/team", async (req, res) => {
  try {
    const existing = await db.select().from(teamMembersTable).where(eq(teamMembersTable.id, req.body.id));
    if (existing.length > 0) {
      const [member] = await db.update(teamMembersTable)
        .set({ name: req.body.name, email: req.body.email, avatarUrl: req.body.avatarUrl })
        .where(eq(teamMembersTable.id, req.body.id))
        .returning();
      return res.json(member);
    }
    const [member] = await db.insert(teamMembersTable).values(req.body).returning();
    res.json(member);
  } catch (err) {
    res.status(400).json({ error: "Failed to upsert team member" });
  }
});

router.patch("/team/:id", async (req, res) => {
  try {
    const [member] = await db.update(teamMembersTable)
      .set(req.body)
      .where(eq(teamMembersTable.id, req.params.id))
      .returning();
    if (!member) return res.status(404).json({ error: "Team member not found" });
    res.json(member);
  } catch (err) {
    res.status(400).json({ error: "Failed to update team member" });
  }
});

export default router;
