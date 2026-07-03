import { pgTable, integer, text, primaryKey, timestamp } from "drizzle-orm/pg-core";
import { itemsTable } from "./items";

export const itemAssigneesTable = pgTable("item_assignees", {
  itemId: integer("item_id").notNull().references(() => itemsTable.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  assignedAt: timestamp("assigned_at").defaultNow().notNull(),
}, (t) => [primaryKey({ columns: [t.itemId, t.userId] })]);

export type ItemAssignee = typeof itemAssigneesTable.$inferSelect;
