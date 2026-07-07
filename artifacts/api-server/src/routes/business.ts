import { Router } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

const router = Router();

// ─── Annual Leave ───────────────────────────────────────────────────────────

router.get("/annual-leave", async (_req, res) => {
  try {
    const rows = await db.execute(sql.raw(
      `SELECT id, person_name, start_date::text, end_date::text, status, notes, created_at
       FROM annual_leave ORDER BY start_date ASC`
    ));
    res.json(rows.rows);
  } catch { res.status(500).json({ error: "Failed to fetch annual leave" }); }
});

router.post("/annual-leave", async (req, res) => {
  try {
    const { personName, startDate, endDate, status = "approved", notes } = req.body;
    if (!personName || !startDate || !endDate) return res.status(400).json({ error: "personName, startDate, endDate required" });
    const rows = await db.execute(sql.raw(
      `INSERT INTO annual_leave (person_name, start_date, end_date, status, notes)
       VALUES (${JSON.stringify(personName)}, '${startDate}', '${endDate}',
               ${JSON.stringify(status)}, ${notes ? JSON.stringify(notes) : "NULL"})
       RETURNING id, person_name, start_date::text, end_date::text, status, notes, created_at`
    ));
    res.status(201).json(rows.rows[0]);
  } catch { res.status(500).json({ error: "Failed to create annual leave" }); }
});

router.delete("/annual-leave/:id", async (req, res) => {
  try {
    await db.execute(sql.raw(`DELETE FROM annual_leave WHERE id = ${Number(req.params.id)}`));
    res.json({ ok: true });
  } catch { res.status(500).json({ error: "Failed to delete" }); }
});

// ─── Business Todos ──────────────────────────────────────────────────────────

router.get("/business-todos", async (_req, res) => {
  try {
    const rows = await db.execute(sql.raw(
      `SELECT id, title, done, priority, due_date::text, notes, sort_order, created_at
       FROM business_todos ORDER BY done ASC, sort_order ASC, created_at ASC`
    ));
    res.json(rows.rows);
  } catch { res.status(500).json({ error: "Failed to fetch todos" }); }
});

router.post("/business-todos", async (req, res) => {
  try {
    const { title, priority = "normal", dueDate, notes } = req.body;
    if (!title) return res.status(400).json({ error: "title required" });
    const rows = await db.execute(sql.raw(
      `INSERT INTO business_todos (title, priority, due_date, notes)
       VALUES (${JSON.stringify(title)}, ${JSON.stringify(priority)},
               ${dueDate ? `'${dueDate}'` : "NULL"}, ${notes ? JSON.stringify(notes) : "NULL"})
       RETURNING id, title, done, priority, due_date::text, notes, sort_order, created_at`
    ));
    res.status(201).json(rows.rows[0]);
  } catch { res.status(500).json({ error: "Failed to create todo" }); }
});

router.patch("/business-todos/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { done, title, priority, dueDate, notes } = req.body;
    const sets: string[] = [];
    if (done !== undefined) sets.push(`done = ${Boolean(done)}`);
    if (title !== undefined) sets.push(`title = ${JSON.stringify(title)}`);
    if (priority !== undefined) sets.push(`priority = ${JSON.stringify(priority)}`);
    if (dueDate !== undefined) sets.push(`due_date = ${dueDate ? `'${dueDate}'` : "NULL"}`);
    if (notes !== undefined) sets.push(`notes = ${notes ? JSON.stringify(notes) : "NULL"}`);
    if (!sets.length) return res.status(400).json({ error: "Nothing to update" });
    const rows = await db.execute(sql.raw(
      `UPDATE business_todos SET ${sets.join(", ")} WHERE id = ${id}
       RETURNING id, title, done, priority, due_date::text, notes, sort_order, created_at`
    ));
    res.json(rows.rows[0]);
  } catch { res.status(500).json({ error: "Failed to update todo" }); }
});

router.delete("/business-todos/:id", async (req, res) => {
  try {
    await db.execute(sql.raw(`DELETE FROM business_todos WHERE id = ${Number(req.params.id)}`));
    res.json({ ok: true });
  } catch { res.status(500).json({ error: "Failed to delete" }); }
});

// ─── Important Dates ─────────────────────────────────────────────────────────

router.get("/important-dates", async (_req, res) => {
  try {
    const rows = await db.execute(sql.raw(
      `SELECT id, title, month, day, is_recurring, color, notes, created_at
       FROM important_dates ORDER BY month ASC, day ASC`
    ));
    res.json(rows.rows);
  } catch { res.status(500).json({ error: "Failed to fetch important dates" }); }
});

router.post("/important-dates", async (req, res) => {
  try {
    const { title, month, day, isRecurring = true, color = "#b91c1c", notes } = req.body;
    if (!title || !month || !day) return res.status(400).json({ error: "title, month, day required" });
    const rows = await db.execute(sql.raw(
      `INSERT INTO important_dates (title, month, day, is_recurring, color, notes)
       VALUES (${JSON.stringify(title)}, ${Number(month)}, ${Number(day)},
               ${Boolean(isRecurring)}, ${JSON.stringify(color)},
               ${notes ? JSON.stringify(notes) : "NULL"})
       RETURNING id, title, month, day, is_recurring, color, notes, created_at`
    ));
    res.status(201).json(rows.rows[0]);
  } catch { res.status(500).json({ error: "Failed to create important date" }); }
});

router.delete("/important-dates/:id", async (req, res) => {
  try {
    await db.execute(sql.raw(`DELETE FROM important_dates WHERE id = ${Number(req.params.id)}`));
    res.json({ ok: true });
  } catch { res.status(500).json({ error: "Failed to delete" }); }
});

export default router;
