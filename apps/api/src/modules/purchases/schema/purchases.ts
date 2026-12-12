import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { suppliers } from "../../suppliers/schema/suppliers.js";
import { supplies } from "../../supplies/schema/supplies.js";
import { users } from "../../users/schema/users.js";

export const purchaseOrderStatus = pgEnum("purchase_order_status", [
  "draft",
  "ordered",
  "partially_received",
  "received",
  "cancelled",
]);

export const purchaseOrders = pgTable(
  "purchase_orders",
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    orderNumber: text("order_number").notNull(),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id),
    status: purchaseOrderStatus().notNull().default("draft"),
    expectedDeliveryDate: date("expected_delivery_date"),
    orderedAt: timestamp("ordered_at", { withTimezone: true }),
    receivedAt: timestamp("received_at", { withTimezone: true }),
    notes: text(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("purchase_orders_order_number_unique").on(table.orderNumber),
    index("purchase_orders_supplier_id_idx").on(table.supplierId),
    index("purchase_orders_status_idx").on(table.status),
  ],
);

export const purchaseOrderItems = pgTable(
  "purchase_order_items",
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    purchaseOrderId: uuid("purchase_order_id")
      .notNull()
      .references(() => purchaseOrders.id, { onDelete: "cascade" }),
    supplyId: uuid("supply_id")
      .notNull()
      .references(() => supplies.id),
    orderedQuantity: bigint("ordered_quantity", { mode: "number" }).notNull(),
    receivedQuantity: bigint("received_quantity", { mode: "number" }).notNull().default(0),
    unitPrice: bigint("unit_price", { mode: "number" }).notNull(),
    notes: text(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("purchase_order_items_order_supply_unique").on(
      table.purchaseOrderId,
      table.supplyId,
    ),
    check(
      "purchase_order_items_quantities_check",
      sql`${table.orderedQuantity} between 1 and 9007199254740991 and ${table.receivedQuantity} between 0 and 9007199254740991 and ${table.unitPrice} between 0 and 9007199254740991`,
    ),
  ],
);
