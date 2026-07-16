import { Router } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

const router = Router();

router.get("/calendar-entries", async (req, res) => {
  try {
    const { month } = req.query as Record<string, string>;
    let calWhere = "";
    let remWhere = "";
    if (month) {
      const [year, mon] = month.split("-").map(Number);
      const start = `${year}-${String(mon).padStart(2, "0")}-01`;
      const end = new Date(year, mon, 0);
      const endStr = `${year}-${String(mon).padStart(2, "0")}-${String(end.getDate()).padStart(2, "0")}`;
      calWhere = `WHERE ce.start_date <= '${endStr}' AND ce.end_date >= '${start}'`;
      remWhere = `WHERE r.due_at::date BETWEEN '${start}' AND '${endStr}'`;
    }
    const rows = await db.execute(sql.raw(`
      SELECT
        ce.id::text AS id,
        ce.item_id,
        ce.title,
        ce.start_date::text AS start_date,
        ce.end_date::text AS end_date,
        ce.color,
        ce.notes,
        ce.created_at,
        i.site_address AS item_site_address,
        i.title AS item_title,
        false AS is_reminder
      FROM calendar_entries ce
      LEFT JOIN items i ON i.id = ce.item_id
      ${calWhere}

      UNION ALL

      SELECT
        ('r' || r.id::text) AS id,
        r.item_id,
        ('🔔 ' || r.title) AS title,
        r.due_at::date::text AS start_date,
        r.due_at::date::text AS end_date,
        '#7c3aed' AS color,
        r.notes,
        r.created_at,
        NULL AS item_site_address,
        i2.title AS item_title,
        true AS is_reminder
      FROM reminders r
      LEFT JOIN items i2 ON i2.id = r.item_id
      ${remWhere}
      ${remWhere ? "AND r.completed = false" : "WHERE r.completed = false"}

      ORDER BY start_date ASC
    `));
    res.json(rows.rows);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch calendar entries" });
  }
});

router.post("/calendar-entries", async (req, res) => {
  try {
    const { itemId, title, startDate, endDate, color, notes } = req.body;
    if (!title || !startDate || !endDate) {
      return res.status(400).json({ error: "title, startDate, endDate are required" });
    }
    const rows = await db.execute(sql.raw(`
      INSERT INTO calendar_entries (item_id, title, start_date, end_date, color, notes)
      VALUES (
        ${itemId ? Number(itemId) : "NULL"},
        ${JSON.stringify(title)},
        '${startDate}',
        '${endDate}',
        ${JSON.stringify(color || "#b91c1c")},
        ${notes ? JSON.stringify(notes) : "NULL"}
      )
      RETURNING id, item_id, title, start_date::text AS start_date, end_date::text AS end_date, color, notes, created_at
    `));
    res.status(201).json(rows.rows[0]);
  } catch (err) {
    res.status(500).json({ error: "Failed to create calendar entry" });
  }
});

router.delete("/calendar-entries/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    await db.execute(sql.raw(`DELETE FROM calendar_entries WHERE id = ${id}`));
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete calendar entry" });
  }
});

export default router;
