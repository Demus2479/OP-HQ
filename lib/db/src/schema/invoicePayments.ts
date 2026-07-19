import { pgTable, serial, integer, numeric, timestamp, text } from "drizzle-orm/pg-core";

export const invoicePaymentsTable = pgTable("invoice_payments", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id").notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  paidAt: timestamp("paid_at").notNull().defaultNow(),
  paymentMethod: text("payment_method"),
  paymentNotes: text("payment_notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type InvoicePayment = typeof invoicePaymentsTable.$inferSelect;
