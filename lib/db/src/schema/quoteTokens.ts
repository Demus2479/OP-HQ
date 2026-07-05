import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { itemsTable } from "./items";

export const quoteTokensTable = pgTable("quote_tokens", {
  id: serial("id").primaryKey(),
  itemId: integer("item_id").notNull().references(() => itemsTable.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  status: text("status").notNull().default("sent"),
  quoteRef: text("quote_ref"),
  clientEmail: text("client_email"),
  clientName: text("client_name"),
  expiresAt: timestamp("expires_at"),
  sentAt: timestamp("sent_at").defaultNow(),
  viewedAt: timestamp("viewed_at"),
  signedAt: timestamp("signed_at"),
  signedByName: text("signed_by_name"),
  signatureData: text("signature_data"),
  signedFromIp: text("signed_from_ip"),
  signedPdfPath: text("signed_pdf_path"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type QuoteToken = typeof quoteTokensTable.$inferSelect;
