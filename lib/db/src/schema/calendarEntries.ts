import { pgTable, serial, text, integer, date, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const calendarEntriesTable = pgTable("calendar_entries", {
  id: serial("id").primaryKey(),
  itemId: integer("item_id"),
  title: text("title").notNull(),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  color: text("color").default("#b91c1c"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertCalendarEntrySchema = createInsertSchema(calendarEntriesTable).omit({ id: true, createdAt: true });
export type InsertCalendarEntry = z.infer<typeof insertCalendarEntrySchema>;
export type CalendarEntry = typeof calendarEntriesTable.$inferSelect;
