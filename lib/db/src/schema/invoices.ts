import { pgTable, serial, text, integer, numeric, timestamp, date, json } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const invoicesTable = pgTable("invoices", {
  id: serial("id").primaryKey(),
  invoiceNumber: text("invoice_number").notNull(),
  status: text("status").notNull().default("draft"),
  clientId: integer("client_id"),
  itemId: integer("item_id"),
  issueDate: date("issue_date"),
  dueDate: date("due_date"),
  subtotal: numeric("subtotal", { precision: 12, scale: 2 }),
  vatRate: numeric("vat_rate", { precision: 5, scale: 2 }),
  total: numeric("total", { precision: 12, scale: 2 }),
  notes: text("notes"),
  paymentTerms: text("payment_terms"),
  lineItems: json("line_items"),
  vatAmount: numeric("vat_amount", { precision: 12, scale: 2 }),
  purchaseOrderNo: text("purchase_order_no"),
  stripePaymentLinkId: text("stripe_payment_link_id"),
  stripeSessionId: text("stripe_session_id"),
  stripePaymentStatus: text("stripe_payment_status"),
  pdfPath: text("pdf_path"),
  sentAt: timestamp("sent_at"),
  viewedAt: timestamp("viewed_at"),
  paidAt: timestamp("paid_at"),
  paymentMethod: text("payment_method"),
  paymentNotes: text("payment_notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertInvoiceSchema = createInsertSchema(invoicesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertInvoice = z.infer<typeof insertInvoiceSchema>;
export type Invoice = typeof invoicesTable.$inferSelect;
