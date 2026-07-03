import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const boardColumnsTable = pgTable("board_columns", {
  id: serial("id").primaryKey(),
  boardType: text("board_type").notNull(),
  name: text("name").notNull(),
  type: text("type").notNull().default("text"),
  displayOrder: integer("display_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertBoardColumnSchema = createInsertSchema(boardColumnsTable).omit({ id: true, createdAt: true });
export type InsertBoardColumn = z.infer<typeof insertBoardColumnSchema>;
export type BoardColumn = typeof boardColumnsTable.$inferSelect;
