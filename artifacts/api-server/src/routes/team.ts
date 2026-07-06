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

router.post("/team/invite", async (req, res) => {
  const { email, redirectUrl } = req.body as { email?: string; redirectUrl?: string };
  if (!email) return res.status(400).json({ error: "Email is required" });

  const secretKey = process.env["CLERK_SECRET_KEY"];
  if (!secretKey) return res.status(500).json({ error: "Clerk not configured" });

  try {
    const clerkRes = await fetch("https://api.clerk.com/v1/invitations", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email_address: email,
        ...(redirectUrl ? { redirect_url: redirectUrl } : {}),
        ignore_existing: false,
      }),
    });

    const clerkData = await clerkRes.json() as Record<string, unknown>;
    if (!clerkRes.ok) {
      const errMsg = (clerkData.errors as Array<{message?: string}>)?.[0]?.message
        ?? clerkData.message as string
        ?? "Failed to send invitation";
      return res.status(clerkRes.status).json({ error: errMsg });
    }

    return res.json({ success: true, id: clerkData.id });
  } catch (err) {
    return res.status(500).json({ error: "Failed to send invitation" });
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
