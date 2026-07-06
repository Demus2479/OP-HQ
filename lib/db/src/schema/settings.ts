import { pgTable, serial, text, integer, numeric, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const settingsTable = pgTable("settings", {
  id: serial("id").primaryKey(),
  companyName: text("company_name").notNull().default("Onn Point"),
  address: text("address"),
  phone: text("phone"),
  email: text("email"),
  website: text("website"),
  logoUrl: text("logo_url"),
  termsOfBusinessUrl: text("terms_of_business_url"),
  bankDetails: text("bank_details"),
  vatNumber: text("vat_number"),
  invoicePrefix: text("invoice_prefix").notNull().default("INV"),
  invoiceNextNumber: integer("invoice_next_number").notNull().default(1001),
  defaultPaymentTerms: text("default_payment_terms"),
  defaultVatRate: numeric("default_vat_rate", { precision: 5, scale: 2 }),
  quoteFromEmail: text("quote_from_email"),
  tagline: text("tagline"),
  legalEntityName: text("legal_entity_name"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertSettingsSchema = createInsertSchema(settingsTable).omit({ id: true, updatedAt: true });
export type InsertSettings = z.infer<typeof insertSettingsSchema>;
export type Settings = typeof settingsTable.$inferSelect;
