import { Router } from "express";
import { db } from "@workspace/db";
import { appointmentsTable, clientsTable, itemsTable, teamMembersTable } from "@workspace/db";
import { eq, gte, asc, and } from "drizzle-orm";
import { sql } from "drizzle-orm";

const router = Router();

async function enrichAppointment(appt: typeof appointmentsTable.$inferSelect) {
  const [item, client, assignee] = await Promise.all([
    appt.itemId ? db.select().from(itemsTable).where(eq(itemsTable.id, appt.itemId)).then(r => r[0]) : null,
    appt.clientId ? db.select().from(clientsTable).where(eq(clientsTable.id, appt.clientId)).then(r => r[0]) : null,
    appt.assigneeId ? db.select().from(teamMembersTable).where(eq(teamMembersTable.id, appt.assigneeId)).then(r => r[0]) : null,
  ]);
  return {
    ...appt,
    itemTitle: item?.title ?? null,
    clientName: client?.name ?? null,
    assigneeName: assignee?.name ?? null,
  };
}

router.get("/appointments", async (req, res) => {
  try {
    const { itemId, upcoming, type } = req.query as { itemId?: string; upcoming?: string; type?: string };
    let q = db.select().from(appointmentsTable);
    const conditions = [];
    if (itemId) conditions.push(eq(appointmentsTable.itemId, Number(itemId)));
    if (upcoming === "true") conditions.push(gte(appointmentsTable.scheduledAt, new Date()));
    if (type) conditions.push(eq(appointmentsTable.type, type));
    const appts = await (conditions.length ? q.where(and(...conditions)) : q).orderBy(asc(appointmentsTable.scheduledAt));
    const enriched = await Promise.all(appts.map(enrichAppointment));
    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: "Failed to list appointments" });
  }
});

router.post("/appointments", async (req, res) => {
  try {
    const [appt] = await db.insert(appointmentsTable).values({
      ...req.body,
      scheduledAt: new Date(req.body.scheduledAt),
    }).returning();
    res.status(201).json(await enrichAppointment(appt));
  } catch (err) {
    res.status(400).json({ error: "Failed to create appointment" });
  }
});

router.get("/appointments/:id", async (req, res) => {
  try {
    const [appt] = await db.select().from(appointmentsTable).where(eq(appointmentsTable.id, Number(req.params.id)));
    if (!appt) return res.status(404).json({ error: "Appointment not found" });
    res.json(await enrichAppointment(appt));
  } catch (err) {
    res.status(500).json({ error: "Failed to get appointment" });
  }
});

router.patch("/appointments/:id", async (req, res) => {
  try {
    const body = { ...req.body };
    if (body.scheduledAt) body.scheduledAt = new Date(body.scheduledAt);
    const [appt] = await db.update(appointmentsTable).set(body).where(eq(appointmentsTable.id, Number(req.params.id))).returning();
    if (!appt) return res.status(404).json({ error: "Appointment not found" });
    res.json(await enrichAppointment(appt));
  } catch (err) {
    res.status(400).json({ error: "Failed to update appointment" });
  }
});

router.delete("/appointments/:id", async (req, res) => {
  try {
    await db.delete(appointmentsTable).where(eq(appointmentsTable.id, Number(req.params.id)));
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: "Failed to delete appointment" });
  }
});

export default router;
