import { pgTable, integer, numeric, primaryKey } from "drizzle-orm/pg-core";
import { itemsTable } from "./items";
import { servicesTable } from "./services";

export const itemServicesTable = pgTable("item_services", {
  itemId: integer("item_id").notNull().references(() => itemsTable.id, { onDelete: "cascade" }),
  serviceId: integer("service_id").notNull().references(() => servicesTable.id, { onDelete: "cascade" }),
  qty: numeric("qty", { precision: 10, scale: 2 }),
  unitPrice: numeric("unit_price", { precision: 12, scale: 2 }),
}, (t) => [primaryKey({ columns: [t.itemId, t.serviceId] })]);

export type ItemService = typeof itemServicesTable.$inferSelect;
