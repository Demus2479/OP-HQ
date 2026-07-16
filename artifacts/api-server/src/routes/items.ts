import { Router } from "express";
import { db } from "@workspace/db";
import {
  itemsTable, stagesTable, clientsTable, teamMembersTable, itemAssigneesTable,
  itemServicesTable, servicesTable, subtasksTable, attachmentsTable, activityTable,
  quoteTokensTable,
} from "@workspace/db";
import { eq, and, inArray, like, or, sql } from "drizzle-orm";
import { sendToPerculator, isPercolationService } from "../lib/perculator.js";

const router = Router();

async function generateRefNumber(boardType: string): Promise<string> {
  const now = new Date();
  const yy = now.getFullYear().toString().slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const prefix = boardType === "enquiries" ? "ENQ" : boardType === "quotes" ? "QTE" : "PRJ";
  const pattern = `${prefix}-${yy}${mm}-%`;
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` })
    .from(itemsTable)
    .where(like(itemsTable.refNumber, pattern));
  const seq = (count ?? 0) + 1;
  return `${prefix}-${yy}${mm}-${String(seq).padStart(3, "0")}`;
}

async function buildItemRow(item: typeof itemsTable.$inferSelect) {
  const [stage, client, assignees, services, subtaskCounts, itemServiceRows, sourceItem, latestQuoteToken] = await Promise.all([
    db.select().from(stagesTable).where(eq(stagesTable.id, item.stageId)).then(r => r[0]),
    item.clientId ? db.select().from(clientsTable).where(eq(clientsTable.id, item.clientId)).then(r => r[0]) : null,
    db.select({ userId: itemAssigneesTable.userId }).from(itemAssigneesTable).where(eq(itemAssigneesTable.itemId, item.id)),
    db.select({ serviceId: itemServicesTable.serviceId }).from(itemServicesTable).where(eq(itemServicesTable.itemId, item.id)),
    db.select().from(subtasksTable).where(eq(subtasksTable.itemId, item.id)),
    db.select({ serviceId: itemServicesTable.serviceId, serviceName: servicesTable.name })
      .from(itemServicesTable)
      .leftJoin(servicesTable, eq(itemServicesTable.serviceId, servicesTable.id))
      .where(eq(itemServicesTable.itemId, item.id)),
    item.sourceItemId
      ? db.select({ refNumber: itemsTable.refNumber }).from(itemsTable).where(eq(itemsTable.id, item.sourceItemId)).then(r => r[0])
      : null,
    db.select({ status: quoteTokensTable.status, viewedAt: quoteTokensTable.viewedAt })
      .from(quoteTokensTable)
      .where(eq(quoteTokensTable.itemId, item.id))
      .orderBy(sql`${quoteTokensTable.createdAt} desc`)
      .limit(1)
      .then(r => r[0] ?? null),
  ]);

  const assigneeUserIds = assignees.map(a => a.userId);
  const assigneeMembers = assigneeUserIds.length > 0
    ? await db.select().from(teamMembersTable).where(inArray(teamMembersTable.id, assigneeUserIds))
    : [];

  return {
    ...item,
    valueGbp: item.valueGbp ? Number(item.valueGbp) : null,
    stageName: stage?.name ?? null,
    stageColor: stage?.color ?? null,
    boardType: stage?.boardType ?? null,
    clientName: client?.name ?? null,
    sourceRefNumber: sourceItem?.refNumber ?? null,
    assignees: assigneeMembers,
    serviceNames: itemServiceRows.map(s => s.serviceName ?? ""),
    subtaskCount: subtaskCounts.length,
    subtaskCompletedCount: subtaskCounts.filter(s => s.completed).length,
    latestQuoteStatus: latestQuoteToken?.status ?? null,
    latestQuoteViewedAt: latestQuoteToken?.viewedAt ?? null,
  };
}

router.get("/items", async (req, res) => {
  try {
    const { stageId, clientId, assigneeId, priority, search, serviceIds } = req.query as Record<string, string>;
    let allItems = await db.select().from(itemsTable).orderBy(itemsTable.sortOrder, itemsTable.createdAt);

    if (stageId) allItems = allItems.filter(i => i.stageId === Number(stageId));
    if (clientId) allItems = allItems.filter(i => i.clientId === Number(clientId));
    if (priority) allItems = allItems.filter(i => i.priority === priority);
    if (search) allItems = allItems.filter(i => i.title.toLowerCase().includes(search.toLowerCase()) || (i.description ?? "").toLowerCase().includes(search.toLowerCase()));

    if (assigneeId) {
      const itemsWithAssignee = await db.select({ itemId: itemAssigneesTable.itemId }).from(itemAssigneesTable).where(eq(itemAssigneesTable.userId, assigneeId));
      const ids = itemsWithAssignee.map(a => a.itemId);
      allItems = allItems.filter(i => ids.includes(i.id));
    }

    if (serviceIds) {
      const ids = (Array.isArray(serviceIds) ? serviceIds : [serviceIds]).map(Number);
      const itemsWithService = await db.select({ itemId: itemServicesTable.itemId }).from(itemServicesTable).where(inArray(itemServicesTable.serviceId, ids));
      const itemIds = itemsWithService.map(a => a.itemId);
      allItems = allItems.filter(i => itemIds.includes(i.id));
    }

    const enriched = await Promise.all(allItems.map(buildItemRow));
    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: "Failed to list items" });
  }
});

router.post("/items", async (req, res) => {
  try {
    const stageId = req.body.stageId;
    let refNumber: string | undefined;
    if (stageId && !req.body.refNumber) {
      const [stage] = await db.select().from(stagesTable).where(eq(stagesTable.id, Number(stageId)));
      if (stage?.boardType) refNumber = await generateRefNumber(stage.boardType);
    }
    const [item] = await db.insert(itemsTable).values({ ...req.body, refNumber: refNumber ?? req.body.refNumber }).returning();
    await db.insert(activityTable).values({
      type: "item_created",
      description: `New item "${item.title}" created`,
      itemId: item.id,
    });
    res.status(201).json(await buildItemRow(item));
  } catch (err) {
    res.status(400).json({ error: "Failed to create item" });
  }
});

router.get("/items/:id", async (req, res) => {
  try {
    const [item] = await db.select().from(itemsTable).where(eq(itemsTable.id, Number(req.params.id)));
    if (!item) return res.status(404).json({ error: "Item not found" });

    const [stage, client, assignees, itemServiceRows] = await Promise.all([
      db.select().from(stagesTable).where(eq(stagesTable.id, item.stageId)).then(r => r[0]),
      item.clientId ? db.select().from(clientsTable).where(eq(clientsTable.id, item.clientId)).then(r => r[0]) : null,
      db.select({ userId: itemAssigneesTable.userId }).from(itemAssigneesTable).where(eq(itemAssigneesTable.itemId, item.id)),
      db.select({
        serviceId: itemServicesTable.serviceId,
        serviceName: servicesTable.name,
        qty: itemServicesTable.qty,
        unitPrice: itemServicesTable.unitPrice,
      }).from(itemServicesTable).leftJoin(servicesTable, eq(itemServicesTable.serviceId, servicesTable.id)).where(eq(itemServicesTable.itemId, item.id)),
    ]);

    const assigneeMembers = assignees.length > 0
      ? await db.select().from(teamMembersTable).where(inArray(teamMembersTable.id, assignees.map(a => a.userId)))
      : [];

    const subtasks = await db.select().from(subtasksTable).where(eq(subtasksTable.itemId, item.id));

    res.json({
      ...item,
      valueGbp: item.valueGbp ? Number(item.valueGbp) : null,
      stageName: stage?.name ?? null,
      stageColor: stage?.color ?? null,
      clientName: client?.name ?? null,
      assignees: assigneeMembers,
      services: itemServiceRows.map(s => ({
        serviceId: s.serviceId,
        serviceName: s.serviceName ?? "",
        qty: s.qty ? Number(s.qty) : null,
        unitPrice: s.unitPrice ? Number(s.unitPrice) : null,
        lineTotal: s.qty && s.unitPrice ? Number(s.qty) * Number(s.unitPrice) : null,
      })),
      subtaskCount: subtasks.length,
      subtaskCompletedCount: subtasks.filter(s => s.completed).length,
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to get item" });
  }
});

router.patch("/items/:id", async (req, res) => {
  try {
    const [item] = await db.update(itemsTable)
      .set({ ...req.body, updatedAt: new Date() })
      .where(eq(itemsTable.id, Number(req.params.id)))
      .returning();
    if (!item) return res.status(404).json({ error: "Item not found" });
    res.json(await buildItemRow(item));
  } catch (err) {
    res.status(400).json({ error: "Failed to update item" });
  }
});

router.delete("/items/:id", async (req, res) => {
  try {
    await db.delete(itemsTable).where(eq(itemsTable.id, Number(req.params.id)));
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: "Failed to delete item" });
  }
});

router.post("/items/reorder", async (req, res) => {
  try {
    const { id, stageId, afterId } = req.body as { id: number; stageId: number; afterId: number | null };

    // Get all items in the target stage, sorted by current order, excluding the item being moved
    const stageItems = await db.select()
      .from(itemsTable)
      .where(eq(itemsTable.stageId, stageId))
      .orderBy(itemsTable.sortOrder, itemsTable.createdAt);

    const others = stageItems.filter(i => i.id !== id);

    let newOrder: number;
    if (afterId == null) {
      // Drop at top
      newOrder = others.length > 0 ? others[0].sortOrder - 1000 : 0;
    } else {
      const afterIdx = others.findIndex(i => i.id === afterId);
      if (afterIdx === -1 || afterIdx === others.length - 1) {
        // Drop at end
        newOrder = others.length > 0 ? others[others.length - 1].sortOrder + 1000 : 0;
      } else {
        // Insert between afterIdx and afterIdx+1
        newOrder = (others[afterIdx].sortOrder + others[afterIdx + 1].sortOrder) / 2;
      }
    }

    const [item] = await db.update(itemsTable)
      .set({ stageId, sortOrder: newOrder, updatedAt: new Date() })
      .where(eq(itemsTable.id, id))
      .returning();

    if (!item) return res.status(404).json({ error: "Item not found" });
    res.json(await buildItemRow(item));
  } catch (err) {
    res.status(500).json({ error: "Failed to reorder item" });
  }
});

router.post("/items/:id/duplicate", async (req, res) => {
  try {
    const [orig] = await db.select().from(itemsTable).where(eq(itemsTable.id, Number(req.params.id)));
    if (!orig) return res.status(404).json({ error: "Item not found" });
    const { id, createdAt, updatedAt, ...rest } = orig;
    const [copy] = await db.insert(itemsTable).values({ ...rest, title: `${orig.title} (copy)`, createdAt: new Date(), updatedAt: new Date() }).returning();
    await db.insert(activityTable).values({ type: "item_created", description: `Duplicated "${orig.title}"`, itemId: copy.id });
    res.status(201).json(await buildItemRow(copy));
  } catch (err) {
    res.status(500).json({ error: "Failed to duplicate item" });
  }
});

router.post("/items/:id/move", async (req, res) => {
  try {
    const { stageId } = req.body as { stageId: number };
    const itemId = Number(req.params.id);
    const [prev] = await db.select().from(itemsTable).where(eq(itemsTable.id, itemId));
    if (!prev) return res.status(404).json({ error: "Item not found" });

    const [prevStage, newStage] = await Promise.all([
      db.select().from(stagesTable).where(eq(stagesTable.id, prev.stageId)).then(r => r[0]),
      db.select().from(stagesTable).where(eq(stagesTable.id, stageId)).then(r => r[0]),
    ]);

    const [item] = await db.update(itemsTable)
      .set({ stageId, updatedAt: new Date() })
      .where(eq(itemsTable.id, itemId))
      .returning();

    await db.insert(activityTable).values({
      type: "stage_changed",
      description: `"${item.title}" moved from ${prevStage?.name ?? "?"} to ${newStage?.name ?? "?"}`,
      itemId: item.id,
    });

    // Auto-push to Perculator when moved to a Kickoff stage and item has a percolation service
    const movingToKickoff = /kickoff/i.test(newStage?.name ?? "");
    const wasAlreadyKickoff = /kickoff/i.test(prevStage?.name ?? "");
    if (movingToKickoff && !wasAlreadyKickoff) {
      try {
        const serviceRows = await db.select({
          serviceName: servicesTable.name,
          qty: itemServicesTable.qty,
        }).from(itemServicesTable)
          .leftJoin(servicesTable, eq(itemServicesTable.serviceId, servicesTable.id))
          .where(eq(itemServicesTable.itemId, itemId));

        const hasPercolation = serviceRows.some(s => isPercolationService(s.serviceName ?? ""));
        if (hasPercolation) {
          const client = item.clientId
            ? await db.select().from(clientsTable).where(eq(clientsTable.id, item.clientId)).then(r => r[0])
            : null;

          const customFields = (item.customFields ?? {}) as Record<string, unknown>;
          const result = await sendToPerculator({
            clientName: client?.name ?? item.title,
            siteAddress: item.siteAddress ?? "",
            clientEmail: client?.email ?? null,
            clientPhone: client?.phone ?? null,
            clientCompany: client?.company ?? null,
            notes: item.description ?? null,
            numPits: typeof customFields.numPits === "number" ? customFields.numPits : null,
            pitType: typeof customFields.pitType === "string" ? customFields.pitType : null,
          });

          // Store the returned ref in customFields
          await db.update(itemsTable)
            .set({ customFields: { ...customFields, perculatorRef: result.ref, perculatorQuoteId: result.quoteId } })
            .where(eq(itemsTable.id, itemId));

          await db.insert(activityTable).values({
            type: "perculator_sent",
            description: `Percolation test pushed to Perculator — ref ${result.ref}`,
            itemId: item.id,
          });
        }
      } catch (perculatorErr) {
        // Non-fatal — log but don't block the move response
        console.error("Perculator push failed:", perculatorErr);
      }
    }

    res.json(await buildItemRow(item));
  } catch (err) {
    res.status(500).json({ error: "Failed to move item" });
  }
});

router.get("/items/:id/services", async (req, res) => {
  try {
    const rows = await db.select({
      serviceId: itemServicesTable.serviceId,
      serviceName: servicesTable.name,
      qty: itemServicesTable.qty,
      unitPrice: itemServicesTable.unitPrice,
    }).from(itemServicesTable)
      .leftJoin(servicesTable, eq(itemServicesTable.serviceId, servicesTable.id))
      .where(eq(itemServicesTable.itemId, Number(req.params.id)));
    res.json(rows.map(s => ({
      serviceId: s.serviceId,
      serviceName: s.serviceName ?? "",
      qty: s.qty ? Number(s.qty) : null,
      unitPrice: s.unitPrice ? Number(s.unitPrice) : null,
      lineTotal: s.qty && s.unitPrice ? Number(s.qty) * Number(s.unitPrice) : null,
    })));
  } catch (err) {
    res.status(500).json({ error: "Failed to get item services" });
  }
});

router.post("/items/:id/send-to-perculator", async (req, res) => {
  try {
    const itemId = Number(req.params.id);
    const [item] = await db.select().from(itemsTable).where(eq(itemsTable.id, itemId));
    if (!item) return res.status(404).json({ error: "Item not found" });

    const client = item.clientId
      ? await db.select().from(clientsTable).where(eq(clientsTable.id, item.clientId)).then(r => r[0])
      : null;

    const customFields = (item.customFields ?? {}) as Record<string, unknown>;
    const result = await sendToPerculator({
      clientName: client?.name ?? item.title,
      siteAddress: item.siteAddress ?? "",
      clientEmail: client?.email ?? null,
      clientPhone: client?.phone ?? null,
      clientCompany: client?.company ?? null,
      notes: item.description ?? null,
      numPits: typeof customFields.numPits === "number" ? customFields.numPits : null,
      pitType: typeof customFields.pitType === "string" ? customFields.pitType : null,
    });

    await db.update(itemsTable)
      .set({ customFields: { ...customFields, perculatorRef: result.ref, perculatorQuoteId: result.quoteId } })
      .where(eq(itemsTable.id, itemId));

    await db.insert(activityTable).values({
      type: "perculator_sent",
      description: `Percolation test pushed to Perculator — ref ${result.ref}`,
      itemId: item.id,
    });

    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to send to Perculator";
    res.status(500).json({ error: msg });
  }
});

// Called by frontend after successfully posting to Perculator directly
router.post("/items/:id/perculator-ref", async (req, res) => {
  try {
    const itemId = Number(req.params.id);
    const { ref, quoteId } = req.body as { ref: string; quoteId?: string };
    const [item] = await db.select().from(itemsTable).where(eq(itemsTable.id, itemId));
    if (!item) return res.status(404).json({ error: "Item not found" });

    const customFields = (item.customFields ?? {}) as Record<string, unknown>;
    await db.update(itemsTable)
      .set({ customFields: { ...customFields, perculatorRef: ref, perculatorQuoteId: quoteId ?? null } })
      .where(eq(itemsTable.id, itemId));

    await db.insert(activityTable).values({
      type: "perculator_sent",
      description: `Percolation test pushed to Perculator — ref ${ref}`,
      itemId,
    });

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to save Perculator ref" });
  }
});

router.put("/items/:id/services", async (req, res) => {
  try {
    const { services } = req.body as { services: Array<{ serviceId: number; qty?: number; unitPrice?: number }> };
    const itemId = Number(req.params.id);
    await db.delete(itemServicesTable).where(eq(itemServicesTable.itemId, itemId));
    if (services.length > 0) {
      await db.insert(itemServicesTable).values(
        services.map(s => ({ itemId, serviceId: s.serviceId, qty: s.qty != null ? String(s.qty) : null, unitPrice: s.unitPrice != null ? String(s.unitPrice) : null }))
      );
    }
    const rows = await db.select({
      serviceId: itemServicesTable.serviceId,
      serviceName: servicesTable.name,
      qty: itemServicesTable.qty,
      unitPrice: itemServicesTable.unitPrice,
    }).from(itemServicesTable)
      .leftJoin(servicesTable, eq(itemServicesTable.serviceId, servicesTable.id))
      .where(eq(itemServicesTable.itemId, itemId));
    res.json(rows.map(s => ({
      serviceId: s.serviceId, serviceName: s.serviceName ?? "",
      qty: s.qty ? Number(s.qty) : null, unitPrice: s.unitPrice ? Number(s.unitPrice) : null,
      lineTotal: s.qty && s.unitPrice ? Number(s.qty) * Number(s.unitPrice) : null,
    })));
  } catch (err) {
    res.status(500).json({ error: "Failed to set item services" });
  }
});

router.get("/items/:id/assignees", async (req, res) => {
  try {
    const rows = await db.select({ userId: itemAssigneesTable.userId }).from(itemAssigneesTable).where(eq(itemAssigneesTable.itemId, Number(req.params.id)));
    const ids = rows.map(r => r.userId);
    if (ids.length === 0) return res.json([]);
    const members = await db.select().from(teamMembersTable).where(inArray(teamMembersTable.id, ids));
    res.json(members);
  } catch (err) {
    res.status(500).json({ error: "Failed to get item assignees" });
  }
});

router.put("/items/:id/assignees", async (req, res) => {
  try {
    const { userIds } = req.body as { userIds: string[] };
    const itemId = Number(req.params.id);
    await db.delete(itemAssigneesTable).where(eq(itemAssigneesTable.itemId, itemId));
    if (userIds.length > 0) {
      await db.insert(itemAssigneesTable).values(userIds.map(userId => ({ itemId, userId })));
    }
    const members = userIds.length > 0
      ? await db.select().from(teamMembersTable).where(inArray(teamMembersTable.id, userIds))
      : [];
    res.json(members);
  } catch (err) {
    res.status(500).json({ error: "Failed to set item assignees" });
  }
});

router.get("/items/:id/attachments", async (req, res) => {
  try {
    const attachments = await db.select().from(attachmentsTable).where(eq(attachmentsTable.itemId, Number(req.params.id)));
    res.json(attachments);
  } catch (err) {
    res.status(500).json({ error: "Failed to list attachments" });
  }
});

router.post("/items/:id/attachments", async (req, res) => {
  try {
    const [att] = await db.insert(attachmentsTable).values({ ...req.body, itemId: Number(req.params.id) }).returning();
    res.status(201).json(att);
  } catch (err) {
    res.status(400).json({ error: "Failed to create attachment" });
  }
});

router.delete("/items/:id/attachments/:attachmentId", async (req, res) => {
  try {
    await db.delete(attachmentsTable).where(and(eq(attachmentsTable.id, Number(req.params.attachmentId)), eq(attachmentsTable.itemId, Number(req.params.id))));
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: "Failed to delete attachment" });
  }
});

router.post("/items/:id/promote-to-client", async (req, res) => {
  try {
    const itemId = Number(req.params.id);
    const [item] = await db.select().from(itemsTable).where(eq(itemsTable.id, itemId));
    if (!item) return res.status(404).json({ error: "Item not found" });
    if (item.clientId) return res.status(409).json({ error: "Item already has a client linked" });

    const cf = (item.customFields ?? {}) as Record<string, unknown>;
    const name = (cf.contactName as string | undefined) || item.title;
    const email = (cf.contactEmail as string | undefined) || null;
    const phone = (cf.contactPhone as string | undefined) || null;
    const company = (cf.contactCompany as string | undefined) || null;

    const [newClient] = await db.insert(clientsTable).values({ name, email, phone, company }).returning();
    const [updated] = await db.update(itemsTable).set({ clientId: newClient.id }).where(eq(itemsTable.id, itemId)).returning();

    await db.insert(activityTable).values({
      type: "client_promoted",
      description: `Contact promoted to client: ${name}`,
      itemId,
    });

    res.status(201).json({ client: newClient, item: await buildItemRow(updated) });
  } catch (err) {
    console.error("Promote to client error:", err);
    res.status(500).json({ error: "Failed to promote to client" });
  }
});

// Mark an enquiry as viewed (idempotent — only logs the first view)
router.post("/items/:id/mark-viewed", async (req, res) => {
  try {
    const itemId = Number(req.params.id);

    const existing = await db
      .select()
      .from(activityTable)
      .where(and(eq(activityTable.itemId, itemId), eq(activityTable.type, "enquiry_viewed")))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(activityTable).values({
        type: "enquiry_viewed",
        description: "Enquiry opened and viewed by team",
        itemId,
      });
    }

    res.json({ ok: true, firstView: existing.length === 0 });
  } catch {
    res.status(500).json({ error: "Failed to mark as viewed" });
  }
});

export default router;
