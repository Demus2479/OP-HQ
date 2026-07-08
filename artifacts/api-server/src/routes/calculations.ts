import { Router } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

const router = Router();

function esc(v: string | null | undefined): string {
  if (v == null) return "NULL";
  return `'${String(v).replace(/'/g, "''")}'`;
}

router.get("/calc-projects", async (_req, res) => {
  try {
    const rows = await db.execute(sql.raw(
      `SELECT id, name, site_address, postcode, project_ref, notes,
              calculator_type, inputs_json, results_json,
              created_at, updated_at
       FROM calc_projects ORDER BY updated_at DESC`
    ));
    res.json(rows.rows);
  } catch { res.status(500).json({ error: "Failed to fetch projects" }); }
});

router.get("/calc-projects/:id", async (req, res) => {
  try {
    const rows = await db.execute(sql.raw(
      `SELECT * FROM calc_projects WHERE id = ${Number(req.params.id)}`
    ));
    if (!rows.rows.length) return res.status(404).json({ error: "Not found" });
    res.json(rows.rows[0]);
  } catch { res.status(500).json({ error: "Failed to fetch project" }); }
});

router.post("/calc-projects", async (req, res) => {
  try {
    const { name, siteAddress, postcode, projectRef, notes, calculatorType = "greenfield", inputsJson, resultsJson } = req.body;
    if (!name) return res.status(400).json({ error: "name required" });
    const rows = await db.execute(sql.raw(
      `INSERT INTO calc_projects (name, site_address, postcode, project_ref, notes, calculator_type, inputs_json, results_json)
       VALUES (${esc(name)}, ${esc(siteAddress)}, ${esc(postcode)}, ${esc(projectRef)}, ${esc(notes)},
               ${esc(calculatorType)},
               ${inputsJson ? `'${JSON.stringify(inputsJson).replace(/'/g, "''")}'::jsonb` : "NULL"},
               ${resultsJson ? `'${JSON.stringify(resultsJson).replace(/'/g, "''")}'::jsonb` : "NULL"})
       RETURNING *`
    ));
    res.status(201).json(rows.rows[0]);
  } catch (e: any) { res.status(500).json({ error: "Failed to create project", detail: e.message }); }
});

router.patch("/calc-projects/:id", async (req, res) => {
  try {
    const { name, siteAddress, postcode, projectRef, notes, calculatorType, inputsJson, resultsJson } = req.body;
    const id = Number(req.params.id);
    const sets: string[] = [`updated_at = NOW()`];
    if (name !== undefined) sets.push(`name = ${esc(name)}`);
    if (siteAddress !== undefined) sets.push(`site_address = ${esc(siteAddress)}`);
    if (postcode !== undefined) sets.push(`postcode = ${esc(postcode)}`);
    if (projectRef !== undefined) sets.push(`project_ref = ${esc(projectRef)}`);
    if (notes !== undefined) sets.push(`notes = ${esc(notes)}`);
    if (calculatorType !== undefined) sets.push(`calculator_type = ${esc(calculatorType)}`);
    if (inputsJson !== undefined) sets.push(`inputs_json = '${JSON.stringify(inputsJson).replace(/'/g, "''")}'::jsonb`);
    if (resultsJson !== undefined) sets.push(`results_json = '${JSON.stringify(resultsJson).replace(/'/g, "''")}'::jsonb`);
    const rows = await db.execute(sql.raw(
      `UPDATE calc_projects SET ${sets.join(", ")} WHERE id = ${id} RETURNING *`
    ));
    if (!rows.rows.length) return res.status(404).json({ error: "Not found" });
    res.json(rows.rows[0]);
  } catch { res.status(500).json({ error: "Failed to update project" }); }
});

router.delete("/calc-projects/:id", async (req, res) => {
  try {
    await db.execute(sql.raw(`DELETE FROM calc_projects WHERE id = ${Number(req.params.id)}`));
    res.json({ ok: true });
  } catch { res.status(500).json({ error: "Failed to delete project" }); }
});

export default router;
