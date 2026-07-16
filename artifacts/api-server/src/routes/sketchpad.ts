import { Router } from "express";
import { db } from "@workspace/db";
import { sketchDocumentsTable, itemsTable, clientsTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";

const router = Router();

router.get("/sketch-documents", async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: sketchDocumentsTable.id,
        name: sketchDocumentsTable.name,
        objectKey: sketchDocumentsTable.objectKey,
        fileType: sketchDocumentsTable.fileType,
        pageCount: sketchDocumentsTable.pageCount,
        pagesData: sketchDocumentsTable.pagesData,
        itemId: sketchDocumentsTable.itemId,
        itemTitle: itemsTable.title,
        clientName: clientsTable.name,
        createdAt: sketchDocumentsTable.createdAt,
        updatedAt: sketchDocumentsTable.updatedAt,
      })
      .from(sketchDocumentsTable)
      .leftJoin(itemsTable, eq(sketchDocumentsTable.itemId, itemsTable.id))
      .leftJoin(clientsTable, eq(itemsTable.clientId, clientsTable.id))
      .orderBy(desc(sketchDocumentsTable.updatedAt));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: "Failed to list sketch documents" });
  }
});

router.post("/sketch-documents", async (req, res) => {
  try {
    const { name, objectKey, fileType, pageCount, itemId } = req.body;
    const [row] = await db
      .insert(sketchDocumentsTable)
      .values({
        name: name || "Untitled Sketch",
        objectKey: objectKey || null,
        fileType: fileType || "blank",
        pageCount: Number(pageCount) || 1,
        pagesData: {},
        itemId: itemId ? Number(itemId) : null,
      })
      .returning();
    res.status(201).json(row);
  } catch (err) {
    res.status(400).json({ error: "Failed to create sketch document" });
  }
});

router.patch("/sketch-documents/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { name, pagesData, itemId, pageCount } = req.body;
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (name !== undefined) update.name = name;
    if (pagesData !== undefined) update.pagesData = pagesData;
    if (itemId !== undefined) update.itemId = itemId ? Number(itemId) : null;
    if (pageCount !== undefined) update.pageCount = Number(pageCount);
    const [row] = await db
      .update(sketchDocumentsTable)
      .set(update)
      .where(eq(sketchDocumentsTable.id, id))
      .returning();
    res.json(row);
  } catch (err) {
    res.status(400).json({ error: "Failed to update sketch document" });
  }
});

router.delete("/sketch-documents/:id", async (req, res) => {
  try {
    await db.delete(sketchDocumentsTable).where(eq(sketchDocumentsTable.id, Number(req.params.id)));
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: "Failed to delete sketch document" });
  }
});

export default router;
