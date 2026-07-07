import { Router } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

const router = Router();

router.get("/notifications", async (_req, res) => {
  try {
    const [enquiries, pendingApproval, approvedQuotes, lateProjects, unsentInvoices, overdueInvoices, upcomingLeave, importantDatesRows] = await Promise.all([
      // New enquiries (stage board_type = 'enquiries') created in last 7 days
      db.execute(sql.raw(`
        SELECT i.id, i.title, c.name AS client_name
        FROM items i
        JOIN stages s ON i.stage_id = s.id
        LEFT JOIN clients c ON i.client_id = c.id
        WHERE s.board_type = 'enquiries'
          AND i.created_at > NOW() - INTERVAL '7 days'
        ORDER BY i.created_at DESC
      `)),

      // Quotes pending client approval
      db.execute(sql.raw(`
        SELECT i.id, i.title, c.name AS client_name
        FROM items i
        JOIN stages s ON i.stage_id = s.id
        LEFT JOIN clients c ON i.client_id = c.id
        WHERE s.board_type = 'quotes' AND s.name = 'Pending Client Approval'
      `)),

      // Quotes approved — ready to convert to live project
      db.execute(sql.raw(`
        SELECT i.id, i.title, c.name AS client_name
        FROM items i
        JOIN stages s ON i.stage_id = s.id
        LEFT JOIN clients c ON i.client_id = c.id
        WHERE s.board_type = 'quotes' AND s.name = 'Approved'
      `)),

      // Live projects past their due date, not completed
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

      // Invoices draft and unsent for more than 2 days
      db.execute(sql.raw(`
        SELECT inv.id, inv.invoice_number, c.name AS client_name,
               (CURRENT_DATE - inv.created_at::date) AS days_old
        FROM invoices inv
        LEFT JOIN clients c ON inv.client_id = c.id
        WHERE inv.status = 'draft'
          AND inv.created_at < NOW() - INTERVAL '2 days'
        ORDER BY inv.created_at ASC
      `)),

      // Invoices sent but overdue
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

      // Upcoming annual leave in next 7 days
      db.execute(sql.raw(`
        SELECT person_name, start_date::text, end_date::text
        FROM annual_leave
        WHERE start_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '7 days'
        ORDER BY start_date ASC
      `)),

      // All important dates (we filter in JS)
      db.execute(sql.raw(`
        SELECT title, month, day, color, is_recurring FROM important_dates
      `)),
    ]);

    // Compute upcoming important dates (next 14 days) in JS
    const now = new Date();
    const nowYear = now.getFullYear();
    const upcomingDates = (importantDatesRows.rows as any[]).filter((row) => {
      const thisYear = new Date(nowYear, Number(row.month) - 1, Number(row.day));
      const nextYear = new Date(nowYear + 1, Number(row.month) - 1, Number(row.day));
      const candidate = thisYear >= now ? thisYear : (row.is_recurring ? nextYear : null);
      if (!candidate) return false;
      const diffDays = Math.ceil((candidate.getTime() - now.getTime()) / 86400000);
      return diffDays >= 0 && diffDays <= 14;
    }).map((row) => {
      const thisYear = new Date(nowYear, Number(row.month) - 1, Number(row.day));
      const nextYear = new Date(nowYear + 1, Number(row.month) - 1, Number(row.day));
      const candidate = thisYear >= now ? thisYear : nextYear;
      const diffDays = Math.ceil((candidate.getTime() - now.getTime()) / 86400000);
      return { ...row, daysUntil: diffDays };
    });

    type Notif = { type: string; message: string; severity: "info" | "warning" | "urgent"; link?: string };
    const notifications: Notif[] = [];

    for (const row of enquiries.rows as any[]) {
      notifications.push({
        type: "new-enquiry",
        message: `New enquiry: ${row.title}${row.client_name ? ` (${row.client_name})` : ""}`,
        severity: "info",
        link: "/enquiries",
      });
    }

    for (const row of pendingApproval.rows as any[]) {
      notifications.push({
        type: "quote-pending",
        message: `Quote awaiting client approval: ${row.title}${row.client_name ? ` — ${row.client_name}` : ""}`,
        severity: "warning",
        link: "/quotes",
      });
    }

    for (const row of approvedQuotes.rows as any[]) {
      notifications.push({
        type: "quote-approved",
        message: `Fee proposal approved — ready to start: ${row.title}${row.client_name ? ` (${row.client_name})` : ""}`,
        severity: "info",
        link: "/quotes",
      });
    }

    for (const row of lateProjects.rows as any[]) {
      const days = Number(row.days_late);
      notifications.push({
        type: "project-late",
        message: `Project overdue by ${days} ${days === 1 ? "day" : "days"}: ${row.title}${row.client_name ? ` — ${row.client_name}` : ""}`,
        severity: "urgent",
        link: "/live-projects",
      });
    }

    for (const row of unsentInvoices.rows as any[]) {
      const days = Number(row.days_old);
      notifications.push({
        type: "invoice-unsent",
        message: `Invoice ${row.invoice_number} unsent for ${days} ${days === 1 ? "day" : "days"}${row.client_name ? ` — ${row.client_name}` : ""}`,
        severity: "warning",
        link: "/invoices",
      });
    }

    for (const row of overdueInvoices.rows as any[]) {
      const days = Number(row.days_overdue);
      notifications.push({
        type: "invoice-overdue",
        message: `Invoice ${row.invoice_number} overdue by ${days} ${days === 1 ? "day" : "days"}${row.client_name ? ` — ${row.client_name}` : ""}`,
        severity: "urgent",
        link: "/invoices",
      });
    }

    for (const row of upcomingLeave.rows as any[]) {
      notifications.push({
        type: "annual-leave",
        message: `${row.person_name} on annual leave starting ${row.start_date}`,
        severity: "info",
      });
    }

    for (const row of upcomingDates) {
      const daysMsg = row.daysUntil === 0 ? "today" : row.daysUntil === 1 ? "tomorrow" : `in ${row.daysUntil} days`;
      notifications.push({
        type: "important-date",
        message: `${row.title} — ${daysMsg}`,
        severity: "info",
      });
    }

    res.json(notifications);
  } catch (err) {
    console.error("Notifications error:", err);
    res.status(500).json({ error: "Failed to fetch notifications" });
  }
});

export default router;
