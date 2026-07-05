import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const stagesTable = pgTable("stages", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  color: text("color").notNull().default("#6B7280"),
  order: integer("order").notNull().default(0),
  boardType: text("board_type"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertStageSchema = createInsertSchema(stagesTable).omit({ id: true, createdAt: true });
export type InsertStage = z.infer<typeof insertStageSchema>;
export type Stage = typeof stagesTable.$inferSelect;
