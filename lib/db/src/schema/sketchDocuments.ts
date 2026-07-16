import { pgTable, serial, integer, text, timestamp, jsonb } from "drizzle-orm/pg-core";

export const sketchDocumentsTable = pgTable("sketch_documents", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  objectKey: text("object_key"),
  fileType: text("file_type").notNull().default("blank"),
  pageCount: integer("page_count").notNull().default(1),
  pagesData: jsonb("pages_data").notNull().default({}),
  itemId: integer("item_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
