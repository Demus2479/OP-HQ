import { Router } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

const router = Router();

router.get("/notifications", async (_req, res) => {
  try {
    const results = await Promise.allSettled([
      db.execute(sql.raw(`
        SELECT i.id, i.title, c.name AS client_name
        FROM items i
        JOIN stages s ON i.stage_id = s.id
        LEFT JOIN clients c ON i.client_id = c.id
        WHERE s.board_type = 'enquiries'
          AND i.created_at > NOW() - INTERVAL '7 days'
        ORDER BY i.created_at DESC
      `)),
      db.execute(sql.raw(`
        SELECT i.id, i.title, c.name AS client_name
        FROM items i
        JOIN stages s ON i.stage_id = s.id
        LEFT JOIN clients c ON i.client_id = c.id
        WHERE s.board_type = 'quotes' AND s.name = 'Approved'
      `)),
      db.execute(sql.raw(`
        SELECT i.id, i.title, i.due_date, c.name AS client_name,
               (CURRENT_DATE - i.due_date) AS days_late
        FROM items i
        JOIN stages s ON i.stage_id = s.id
        LEFT JOIN clients c ON i.client_id = c.id
        WHERE s.board_type = 'live-projects'
          AND i.due_date IS NOT NULL
          AND i.due_date < CURRENT_DATE
          AND s.name NOT IN ('Completed', 'Not quoting')
        ORDER BY i.due_date ASC
      `)),
      db.execute(sql.raw(`
        SELECT inv.id, inv.invoice_number, c.name AS client_name,
               (CURRENT_DATE - inv.created_at::date) AS days_old
        FROM invoices inv
        LEFT JOIN clients c ON inv.client_id = c.id
        WHERE inv.status = 'draft'
          AND inv.created_at < NOW() - INTERVAL '2 days'
        ORDER BY inv.created_at ASC
      `)),
      db.execute(sql.raw(`
        SELECT inv.id, inv.invoice_number, c.name AS client_name,
               (CURRENT_DATE - inv.due_date) AS days_overdue
        FROM invoices inv
        LEFT JOIN clients c ON inv.client_id = c.id
        WHERE inv.status = 'sent'
          AND inv.due_date IS NOT NULL
          AND inv.due_date < CURRENT_DATE
        ORDER BY inv.due_date ASC
      `)),
      db.execute(sql.raw(`
        SELECT r.id, r.title, r.due_at, r.notes, i.title AS item_title
        FROM reminders r
        LEFT JOIN items i ON r.item_id = i.id
        WHERE r.completed = false
          AND r.due_at <= NOW() + INTERVAL '1 hour'
        ORDER BY r.due_at ASC
      `)),
    ]);

    const enquiries     = results[0].status === "fulfilled" ? results[0].value.rows : [];
    const approvedQuotes= results[1].status === "fulfilled" ? results[1].value.rows : [];
    const lateProjects  = results[2].status === "fulfilled" ? results[2].value.rows : [];
    const unsentInvoices= results[3].status === "fulfilled" ? results[3].value.rows : [];
    const overdueInvoices= results[4].status === "fulfilled" ? results[4].value.rows : [];
    const dueReminders  = results[5].status === "fulfilled" ? results[5].value.rows : [];

    type Notif = { type: string; message: string; severity: "info" | "warning" | "urgent"; link?: string };
    const notifications: Notif[] = [];

    for (const row of enquiries as any[]) {
      notifications.push({
        type: "new-enquiry",
        message: `New enquiry: ${row.title}${row.client_name ? ` (${row.client_name})` : ""}`,
        severity: "info",
        link: "/enquiries",
      });
    }

    for (const row of approvedQuotes as any[]) {
      notifications.push({
        type: "quote-approved",
        message: `Fee proposal approved — ready to start: ${row.title}${row.client_name ? ` (${row.client_name})` : ""}`,
        severity: "info",
        link: "/quotes",
      });
    }

    for (const row of lateProjects as any[]) {
      const days = Number(row.days_late);
      notifications.push({
        type: "project-late",
        message: `Project overdue by ${days} ${days === 1 ? "day" : "days"}: ${row.title}${row.client_name ? ` — ${row.client_name}` : ""}`,
        severity: "urgent",
        link: "/live-projects",
      });
    }

    for (const row of unsentInvoices as any[]) {
      const days = Number(row.days_old);
      notifications.push({
        type: "invoice-unsent",
        message: `Invoice ${row.invoice_number} unsent for ${days} ${days === 1 ? "day" : "days"}${row.client_name ? ` — ${row.client_name}` : ""}`,
        severity: "warning",
        link: "/invoices",
      });
    }

    for (const row of overdueInvoices as any[]) {
      const days = Number(row.days_overdue);
      notifications.push({
        type: "invoice-overdue",
        message: `Invoice ${row.invoice_number} overdue by ${days} ${days === 1 ? "day" : "days"}${row.client_name ? ` — ${row.client_name}` : ""}`,
        severity: "urgent",
        link: "/invoices",
      });
    }

    for (const row of dueReminders as any[]) {
      const due = new Date(row.due_at);
      const now = new Date();
      const isPast = due < now;
      const context = row.item_title ? ` — ${row.item_title}` : "";
      notifications.push({
        type: "reminder",
        message: isPast
          ? `🔔 Reminder overdue: ${row.title}${context}`
          : `🔔 Reminder due soon: ${row.title}${context}`,
        severity: isPast ? "urgent" : "warning",
        link: "/reminders",
      });
    }

    res.json(notifications);
  } catch (err) {
    console.error("Notifications error:", err);
    res.status(500).json({ error: "Failed to fetch notifications" });
  }
});

export default router;
