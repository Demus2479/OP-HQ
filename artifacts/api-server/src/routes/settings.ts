import { Router } from "express";
import { db } from "@workspace/db";
import { settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

router.get("/settings", async (req, res) => {
  try {
    let [settings] = await db.select().from(settingsTable);
    if (!settings) {
      [settings] = await db.insert(settingsTable).values({
        companyName: "Onn Point Civil Engineering",
        tagline: "Civil Engineering Design Consultancy",
        legalEntityName: "Demus Design Ltd",
        address: "Wolverhampton, West Midlands",
        phone: "01902 585 206",
        email: "enquiries@onn-point.co.uk",
        website: "www.onn-point.co.uk",
        invoicePrefix: "OPN",
        invoiceNextNumber: 1001,
        defaultPaymentTerms: "Payment due within 30 days",
        defaultVatRate: "20",
      }).returning();
    }
    res.json({ ...settings, defaultVatRate: settings.defaultVatRate ? Number(settings.defaultVatRate) : null, invoiceNextNumber: settings.invoiceNextNumber });
  } catch (err) {
    res.status(500).json({ error: "Failed to get settings" });
  }
});

router.patch("/settings", async (req, res) => {
  try {
    const [existing] = await db.select().from(settingsTable);
    if (!existing) {
      const [settings] = await db.insert(settingsTable).values({ ...req.body }).returning();
      return res.json(settings);
    }
    const [settings] = await db.update(settingsTable)
      .set({ ...req.body, updatedAt: new Date() })
      .where(eq(settingsTable.id, existing.id))
      .returning();
    res.json({ ...settings, defaultVatRate: settings.defaultVatRate ? Number(settings.defaultVatRate) : null });
  } catch (err) {
    res.status(400).json({ error: "Failed to update settings" });
  }
});

export default router;
