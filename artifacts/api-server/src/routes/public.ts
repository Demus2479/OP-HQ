import { Router } from "express";
import { db } from "@workspace/db";
import { itemsTable, stagesTable, activityTable, settingsTable, commentsTable } from "@workspace/db";
import { eq, asc, like, sql } from "drizzle-orm";
import { ObjectStorageService } from "../lib/objectStorage";

const router = Router();

const objectStorageService = new ObjectStorageService();

/**
 * GET /api/public/settings
 * Returns public-facing company branding (name, tagline, logo) for the enquiry form.
 */
router.get("/public/settings", async (req, res) => {
  try {
    const [settings] = await db
      .select({
        companyName: settingsTable.companyName,
        tagline: settingsTable.tagline,
        logoUrl: settingsTable.logoUrl,
      })
      .from(settingsTable);
    return res.json(settings ?? {
      companyName: "Onn Point Civil Engineering",
      tagline: "Civil Engineering Design Consultancy",
      logoUrl: null,
    });
  } catch {
    return res.status(500).json({ error: "Failed to fetch settings" });
  }
});

/**
 * GET /api/public/upload-url
 * Returns a presigned upload URL for the public enquiry form.
 * No auth required — intentionally public.
 */
router.get("/public/upload-url", async (req, res) => {
  try {
    const { name, contentType } = req.query as { name?: string; contentType?: string };
    if (!name) {
      return res.status(400).json({ error: "name is required" });
    }
    const uploadURL = await objectStorageService.getObjectEntityUploadURL();
    const objectPath = objectStorageService.normalizeObjectEntityPath(uploadURL);
    return res.json({ uploadURL, objectPath, name, contentType: contentType ?? "application/octet-stream" });
  } catch (err) {
    console.error("Public upload URL error:", err);
    return res.status(500).json({ error: "Failed to generate upload URL" });
  }
});

/**
 * POST /api/public/enquiry
 * Accepts enquiries from the public website form.
 * Contact details are stored in customFields only — no client record is created.
 * A client record should only be created once they become an active client.
 */
router.post("/public/enquiry", async (req, res) => {
  try {
    const {
      name,
      company,
      email,
      phone,
      siteAddress,
      message,
      files,
    } = req.body as {
      name?: string;
      company?: string;
      email?: string;
      phone?: string;
      siteAddress?: string;
      message?: string;
      files?: { name: string; objectPath: string }[];
    };

    if (!name || !name.trim()) {
      return res.status(400).json({ error: "Name is required" });
    }
    if (!email || !email.trim()) {
      return res.status(400).json({ error: "Email is required" });
    }

    // Find first enquiries stage
    const [firstStage] = await db
      .select()
      .from(stagesTable)
      .where(eq(stagesTable.boardType, "enquiries"))
      .orderBy(asc(stagesTable.order))
      .limit(1);

    if (!firstStage) {
      return res.status(500).json({ error: "No enquiry stages configured" });
    }

    // Build title: "Name — Company" or just "Name"
    const title = company?.trim()
      ? `${name.trim()} — ${company.trim()}`
      : name.trim();

    // Build customFields — contact details stored here (not on a client record)
    const customFields: Record<string, unknown> = {
      contactName: name.trim(),
      contactEmail: email.trim().toLowerCase(),
    };
    if (company?.trim()) customFields.contactCompany = company.trim();
    if (phone?.trim()) customFields.contactPhone = phone.trim();
    if (message?.trim()) customFields["Comments from Client"] = message.trim();
    if (files && files.length > 0) {
      customFields["Incoming Files"] = files;
    }

    // Generate unique ref number for this enquiry
    const now = new Date();
    const yy = now.getFullYear().toString().slice(-2);
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const pattern = `ENQ-${yy}${mm}-%`;
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` })
      .from(itemsTable)
      .where(like(itemsTable.refNumber, pattern));
    const seq = (Number(count) ?? 0) + 1;
    const refNumber = `ENQ-${yy}${mm}-${String(seq).padStart(3, "0")}`;

    // Create enquiry item — no clientId (contact not yet a client)
    const [item] = await db
      .insert(itemsTable)
      .values({
        title,
        refNumber,
        stageId: firstStage.id,
        clientId: null,
        siteAddress: siteAddress?.trim() || null,
        customFields,
      })
      .returning();

    // Insert client message as a comment so it appears in the Comments tab
    if (message?.trim()) {
      await db.insert(commentsTable).values({
        itemId: item.id,
        body: message.trim(),
        authorId: "website_form",
      });
    }

    // Log activity
    await db.insert(activityTable).values({
      type: "item_created",
      description: `Enquiry submitted via website: ${item.title}`,
      itemId: item.id,
      metadata: { source: "website_form", title: item.title },
    });

    return res.status(201).json({ id: item.id, title: item.title });
  } catch (err) {
    console.error("Public enquiry error:", err);
    return res.status(500).json({ error: "Failed to submit enquiry" });
  }
});

export default router;
