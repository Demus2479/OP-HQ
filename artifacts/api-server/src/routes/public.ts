import { Router } from "express";
import { db } from "@workspace/db";
import { clientsTable, itemsTable, stagesTable, activityTable } from "@workspace/db";
import { eq, asc } from "drizzle-orm";

const router = Router();

router.post("/public/enquiry", async (req, res) => {
  try {
    const { name, company, email, phone, siteAddress, message } = req.body as {
      name?: string;
      company?: string;
      email?: string;
      phone?: string;
      siteAddress?: string;
      message?: string;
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

    // Find or create client by email
    let clientId: number | null = null;
    const [existingClient] = await db
      .select()
      .from(clientsTable)
      .where(eq(clientsTable.email, email.trim().toLowerCase()));

    if (existingClient) {
      clientId = existingClient.id;
    } else {
      const [newClient] = await db
        .insert(clientsTable)
        .values({
          name: name.trim(),
          company: company?.trim() || null,
          email: email.trim().toLowerCase(),
          phone: phone?.trim() || null,
        })
        .returning();
      clientId = newClient.id;
    }

    // Build title: "Name — Company" or just "Name"
    const title = company?.trim()
      ? `${name.trim()} — ${company.trim()}`
      : name.trim();

    // Create enquiry item
    const [item] = await db
      .insert(itemsTable)
      .values({
        title,
        stageId: firstStage.id,
        clientId,
        siteAddress: siteAddress?.trim() || null,
        customFields: message?.trim()
          ? { "Comments from Client": message.trim() }
          : {},
      })
      .returning();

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
