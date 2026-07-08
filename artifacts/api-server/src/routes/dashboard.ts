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

    const [allItemsRes, draftInvoicesRes, clientsRes] = await Promise.allSettled([
      db.select({ id: itemsTable.id, stageId: itemsTable.stageId, valueGbp: itemsTable.valueGbp, dueDate: itemsTable.dueDate }).from(itemsTable),
      db.select({ id: invoicesTable.id }).from(invoicesTable).where(eq(invoicesTable.status, "draft")),
      db.select({ id: clientsTable.id }).from(clientsTable),
    ]);
    const allItems = allItemsRes.status === "fulfilled" ? allItemsRes.value : [];
    const draftInvoices = draftInvoicesRes.status === "fulfilled" ? draftInvoicesRes.value : [];
    const clients = clientsRes.status === "fulfilled" ? clientsRes.value : [];

    const liveStages = stages.filter(s => s.boardType === "live-projects");
    const liveStageIds = new Set(liveStages.map(s => s.id));
    const activeProjects = allItems.filter(item => liveStageIds.has(item.stageId)).length;
    const pipelineValue = allItems.reduce((sum, item) => sum + (item.valueGbp ? Number(item.valueGbp) : 0), 0);
    const overdue = allItems.filter(item => item.dueDate && new Date(item.dueDate) < now).length;

    const stageCounts = stages.map(s => {
      const stageItems = allItems.filter(item => item.stageId === s.id);
      return {
        stageId: s.id,
        stageName: s.name,
        boardType: s.boardType,
        color: s.color,
        count: stageItems.length,
        valueGbp: Math.round(stageItems.reduce((sum, item) => sum + (item.valueGbp ? Number(item.valueGbp) : 0), 0) * 100) / 100,
      };
    });

    res.json({
      activeProjects,
      pipelineValueGbp: Math.round(pipelineValue * 100) / 100,
      overdueItems: overdue,
      totalClients: clients.length,
      draftInvoices: draftInvoices.length,
      stageCounts,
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
    const today = new Date().toISOString().split("T")[0];
    const rows = await db.execute(sql`
      SELECT
        ce.id,
        ce.item_id,
        ce.title,
        ce.start_date::text AS start_date,
        ce.end_date::text AS end_date,
        ce.color,
        ce.notes,
        i.title AS item_title,
        i.site_address AS item_site_address
      FROM calendar_entries ce
      LEFT JOIN items i ON i.id = ce.item_id
      WHERE ce.end_date >= ${today}
      ORDER BY ce.start_date ASC
      LIMIT 10
    `);
    res.json(rows.rows);
  } catch (err) {
    res.status(500).json({ error: "Failed to get upcoming calendar events" });
  }
});

router.get("/dashboard/pipeline-activity", async (req, res) => {
  try {
    const [itemRows, invoiceRows] = await Promise.all([
      db.execute(sql`
        SELECT
          TO_CHAR(i.created_at, 'YYYY-MM') AS month,
          s.board_type,
          s.name AS stage_name,
          COUNT(*)::int AS count
        FROM items i
        JOIN stages s ON i.stage_id = s.id
        WHERE i.created_at >= (NOW() - INTERVAL '11 months')
        GROUP BY TO_CHAR(i.created_at, 'YYYY-MM'), s.board_type, s.name
        ORDER BY month ASC
      `),
      db.execute(sql`
        SELECT
          TO_CHAR(inv.issue_date, 'YYYY-MM') AS month,
          COUNT(DISTINCT inv.item_id)::int AS count
        FROM invoices inv
        JOIN items i ON inv.item_id = i.id
        JOIN stages s ON i.stage_id = s.id
        WHERE inv.issue_date >= (CURRENT_DATE - INTERVAL '11 months')
          AND inv.status IN ('sent', 'paid')
          AND s.board_type = 'live-projects'
        GROUP BY TO_CHAR(inv.issue_date, 'YYYY-MM')
        ORDER BY month ASC
      `),
    ]);

    type ItemRow = { month: string; board_type: string; stage_name: string; count: number };
    type InvRow = { month: string; count: number };

    const now = new Date();
    const months = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (11 - i), 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleString("en-GB", { month: "short", year: "2-digit" });
      return { month: key, label, enquiries: 0, quotesIssued: 0, quotesAccepted: 0, projectsInvoiced: 0 };
    });

    for (const row of itemRows.rows as ItemRow[]) {
      const m = months.find(m => m.month === row.month);
      if (!m) continue;
      if (row.board_type === "enquiries") m.enquiries += row.count;
      else if (row.board_type === "quotes") {
        m.quotesIssued += row.count;
        if (row.stage_name.toLowerCase().includes("approv")) m.quotesAccepted += row.count;
      }
    }
    for (const row of invoiceRows.rows as InvRow[]) {
      const m = months.find(m => m.month === row.month);
      if (m) m.projectsInvoiced += row.count;
    }

    res.json(months);
  } catch (err) {
    res.status(500).json({ error: "Failed to get pipeline activity" });
  }
});

router.get("/dashboard/invoiced-by-month", async (req, res) => {
  try {
    const rows = await db.execute(sql`
      SELECT
        TO_CHAR(issue_date, 'YYYY-MM') AS month,
        SUM(total) AS total_invoiced
      FROM invoices
      WHERE issue_date >= (CURRENT_DATE - INTERVAL '11 months')
        AND status IN ('sent', 'paid')
      GROUP BY TO_CHAR(issue_date, 'YYYY-MM')
      ORDER BY month ASC
    `);
    const dataMap = new Map<string, number>();
    for (const row of rows.rows as { month: string; total_invoiced: string }[]) {
      dataMap.set(row.month, Math.round(Number(row.total_invoiced) * 100) / 100);
    }
    const months: { month: string; label: string; totalInvoiced: number }[] = [];
    const now = new Date();
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleString("en-GB", { month: "short", year: "2-digit" });
      months.push({ month: key, label, totalInvoiced: dataMap.get(key) ?? 0 });
    }
    res.json(months);
  } catch (err) {
    res.status(500).json({ error: "Failed to get invoiced by month" });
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
