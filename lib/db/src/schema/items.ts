import { pgTable, serial, text, integer, numeric, timestamp, date, jsonb, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { stagesTable } from "./stages";
import { clientsTable } from "./clients";

export const itemsTable = pgTable("items", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  stageId: integer("stage_id").notNull().references(() => stagesTable.id),
  clientId: integer("client_id").references(() => clientsTable.id),
  priority: text("priority"),
  valueGbp: numeric("value_gbp", { precision: 12, scale: 2 }),
  dueDate: date("due_date"),
  siteAddress: text("site_address"),
  planningRef: text("planning_ref"),
  targetSubmissionDate: date("target_submission_date"),
  notes: text("notes"),
  refNumber: text("ref_number"),
  sortOrder: real("sort_order").default(0).notNull(),
  customFields: jsonb("custom_fields").default({}),
  sourceItemId: integer("source_item_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  deletedAt: timestamp("deleted_at"),
});

export const insertItemSchema = createInsertSchema(itemsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertItem = z.infer<typeof insertItemSchema>;
export type Item = typeof itemsTable.$inferSelect;
