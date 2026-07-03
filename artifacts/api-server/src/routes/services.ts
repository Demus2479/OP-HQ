import { Router } from "express";
import { db } from "@workspace/db";
import { servicesTable } from "@workspace/db";
import { eq, asc } from "drizzle-orm";

const router = Router();

router.get("/services", async (req, res) => {
  try {
    const services = await db.select().from(servicesTable).orderBy(asc(servicesTable.name));
    res.json(services);
  } catch (err) {
    res.status(500).json({ error: "Failed to list services" });
  }
});

router.post("/services", async (req, res) => {
  try {
    const [service] = await db.insert(servicesTable).values(req.body).returning();
    res.status(201).json(service);
  } catch (err) {
    res.status(400).json({ error: "Failed to create service" });
  }
});

router.patch("/services/:id", async (req, res) => {
  try {
    const [service] = await db.update(servicesTable)
      .set(req.body)
      .where(eq(servicesTable.id, Number(req.params.id)))
      .returning();
    if (!service) return res.status(404).json({ error: "Service not found" });
    res.json(service);
  } catch (err) {
    res.status(400).json({ error: "Failed to update service" });
  }
});

router.delete("/services/:id", async (req, res) => {
  try {
    await db.delete(servicesTable).where(eq(servicesTable.id, Number(req.params.id)));
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: "Failed to delete service" });
  }
});

export default router;
