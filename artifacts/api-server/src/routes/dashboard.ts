import { Router } from "express";
import { db } from "@workspace/db";
import {
  itemsTable, stagesTable, appointmentsTable, invoicesTable, clientsTable, activityTable, teamMembersTable, itemsTable as i
} from "@workspace/db";
import { eq, gte, lte, and, lt, count, sum, desc, asc } from "drizzle-orm";
import { sql } from "drizzle-orm";

const router = Router();

router.get("/dashboard/stats", async (req, res) => {
  try {
    const now = new Date();
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - now.getDay());
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 7);

    const stages = await db.select().from(stagesTable).orderBy(asc(stagesTable.order));
    const completedStage = stages.find(s => s.name.toLowerCase().includes("complet"));
    const quotesStage = stages.find(s => s.name.toLowerCase().includes("quot"));

    const [allItemsRes, appointmentsRes, draftInvoicesRes, clientsRes] = await Promise.allSettled([
      db.select({ id: itemsTable.id, stageId: itemsTable.stageId, valueGbp: itemsTable.valueGbp, dueDate: itemsTable.dueDate }).from(itemsTable),
      db.select().from(appointmentsTable).where(and(gte(appointmentsTable.scheduledAt, weekStart), lte(appointmentsTable.scheduledAt, weekEnd))),
      db.select({ id: invoicesTable.id }).from(invoicesTable).where(eq(invoicesTable.status, "draft")),
      db.select({ id: clientsTable.id }).from(clientsTable),
    ]);
    const allItems = allItemsRes.status === "fulfilled" ? allItemsRes.value : [];
    const appointments = appointmentsRes.status === "fulfilled" ? appointmentsRes.value : [];
    const draftInvoices = draftInvoicesRes.status === "fulfilled" ? draftInvoicesRes.value : [];
    const clients = clientsRes.status === "fulfilled" ? clientsRes.value : [];

    const completed = completedStage ? allItems.filter(item => item.stageId === completedStage.id) : [];
    const active = allItems.filter(item => !completedStage || item.stageId !== completedStage.id);
    const pipelineValue = active.reduce((sum, item) => sum + (item.valueGbp ? Number(item.valueGbp) : 0), 0);
    const quotesAwaiting = quotesStage ? allItems.filter(item => item.stageId === quotesStage.id).length : 0;
    const overdue = allItems.filter(item => item.dueDate && new Date(item.dueDate) < now && (!completedStage || item.stageId !== completedStage.id)).length;
    const completionRate = allItems.length > 0 ? (completed.length / allItems.length) * 100 : 0;

    res.json({
      activeProjects: active.length,
      pipelineValueGbp: Math.round(pipelineValue * 100) / 100,
      quotesAwaitingResponse: quotesAwaiting,
      appointmentsThisWeek: appointments.length,
      completionRate: Math.round(completionRate * 10) / 10,
      overdueItems: overdue,
      totalClients: clients.length,
      draftInvoices: draftInvoices.length,
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to get dashboard stats" });
  }
});

router.get("/dashboard/pipeline-breakdown", async (req, res) => {
  try {
    const stages = await db.select().from(stagesTable).orderBy(asc(stagesTable.order));
    const items = await db.select({ stageId: itemsTable.stageId, valueGbp: itemsTable.valueGbp }).from(itemsTable);
    const breakdown = stages.map(stage => {
      const stageItems = items.filter(item => item.stageId === stage.id);
      return {
        stageId: stage.id,
        stageName: stage.name,
        stageColor: stage.color,
        count: stageItems.length,
        valueGbp: stageItems.reduce((sum, item) => sum + (item.valueGbp ? Number(item.valueGbp) : 0), 0),
      };
    });
    res.json(breakdown);
  } catch (err) {
    res.status(500).json({ error: "Failed to get pipeline breakdown" });
  }
});

router.get("/dashboard/upcoming-appointments", async (req, res) => {
  try {
    const now = new Date();
    const appts = await db.select().from(appointmentsTable)
      .where(gte(appointmentsTable.scheduledAt, now))
      .orderBy(asc(appointmentsTable.scheduledAt))
      .limit(10);
    const enriched = await Promise.all(appts.map(async (appt) => {
      const [item, client, assignee] = await Promise.all([
        appt.itemId ? db.select().from(itemsTable).where(eq(itemsTable.id, appt.itemId)).then(r => r[0]) : null,
        appt.clientId ? db.select().from(clientsTable).where(eq(clientsTable.id, appt.clientId)).then(r => r[0]) : null,
        appt.assigneeId ? db.select().from(teamMembersTable).where(eq(teamMembersTable.id, appt.assigneeId)).then(r => r[0]) : null,
      ]);
      return { ...appt, itemTitle: item?.title ?? null, clientName: client?.name ?? null, assigneeName: assignee?.name ?? null };
    }));
    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: "Failed to get upcoming appointments" });
  }
});

router.get("/dashboard/recent-activity", async (req, res) => {
  try {
    const rows = await db.select().from(activityTable).orderBy(desc(activityTable.createdAt)).limit(15);
    const enriched = await Promise.all(rows.map(async (row) => {
      const [item, user] = await Promise.all([
        row.itemId ? db.select().from(itemsTable).where(eq(itemsTable.id, row.itemId)).then(r => r[0]) : null,
        row.userId ? db.select().from(teamMembersTable).where(eq(teamMembersTable.id, row.userId)).then(r => r[0]) : null,
      ]);
      return { ...row, itemTitle: item?.title ?? null, userName: user?.name ?? null };
    }));
    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: "Failed to get recent activity" });
  }
});

export default router;
