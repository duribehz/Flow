import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { branches } from "../../branches/schema/branches.js";
import { inventoryDays } from "../../inventory/schema/inventory.js";
import {
  replenishmentRequestItems,
  replenishmentRequests,
} from "../../replenishments/schema/replenishments.js";
import { supplies } from "../../supplies/schema/supplies.js";
import { units } from "../../units/schema/units.js";
import { users } from "../../users/schema/users.js";

export const receiptStatus = pgEnum("receipt_status", [
  "pending",
  "in_progress",
  "completed",
  "cancelled",
]);
export const receiptItemCondition = pgEnum("receipt_item_condition", [
  "good",
  "missing",
  "damaged",
  "excess",
  "expired",
  "incorrect",
  "other",
]);
export const incidentType = pgEnum("incident_type", [
  "missing",
  "damaged",
  "excess",
  "expired",
  "incorrect",
  "other",
]);
export const incidentStatus = pgEnum("incident_status", [
  "open",
  "investigating",
  "resolved",
  "closed",
]);

export const receipts = pgTable(
  "receipts",
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    receiptNumber: text("receipt_number").notNull(),
    replenishmentRequestId: uuid("replenishment_request_id")
      .notNull()
      .references(() => replenishmentRequests.id),
    inventoryDayId: uuid("inventory_day_id")
      .notNull()
      .references(() => inventoryDays.id),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id),
    status: receiptStatus().notNull().default("pending"),
    receivedBy: uuid("received_by").references(() => users.id),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    notes: text(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("receipts_receipt_number_unique").on(table.receiptNumber),
    uniqueIndex("receipts_replenishment_request_unique").on(table.replenishmentRequestId),
    index("receipts_inventory_day_id_idx").on(table.inventoryDayId),
    index("receipts_branch_id_idx").on(table.branchId),
    index("receipts_status_idx").on(table.status),
  ],
);

export const receiptItems = pgTable(
  "receipt_items",
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    receiptId: uuid("receipt_id")
      .notNull()
      .references(() => receipts.id, { onDelete: "cascade" }),
    replenishmentRequestItemId: uuid("replenishment_request_item_id")
      .notNull()
      .references(() => replenishmentRequestItems.id),
    supplyId: uuid("supply_id")
      .notNull()
      .references(() => supplies.id),
    expectedQuantity: bigint("expected_quantity", { mode: "number" }).notNull(),
    receivedQuantity: bigint("received_quantity", { mode: "number" }).notNull(),
    // Unit the quantity was captured in, when it was not the base unit, with its equivalence
    // at that moment (see supplyUnits). Null means the base unit.
    entryUnitId: uuid("entry_unit_id").references(() => units.id),
    entryUnitBaseQuantity: bigint("entry_unit_base_quantity", { mode: "number" }),
    unitPriceAtReceipt: bigint("unit_price_at_receipt", { mode: "number" }).notNull(),
    receivedAmount: bigint("received_amount", { mode: "number" }).notNull(),
    condition: receiptItemCondition().notNull().default("good"),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("receipt_items_receipt_request_item_unique").on(
      table.receiptId,
      table.replenishmentRequestItemId,
    ),
    check(
      "receipt_items_entry_unit_check",
      sql`(${table.entryUnitId} is null) = (${table.entryUnitBaseQuantity} is null) and (${table.entryUnitBaseQuantity} is null or ${table.entryUnitBaseQuantity} > 0)`,
    ),
    check(
      "receipt_items_quantities_check",
      sql`${table.expectedQuantity} between 0 and 9007199254740991 and ${table.receivedQuantity} between 0 and 9007199254740991 and ${table.unitPriceAtReceipt} between 0 and 9007199254740991 and ${table.receivedAmount} between 0 and 9007199254740991`,
    ),
  ],
);

export const incidents = pgTable(
  "incidents",
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    incidentNumber: text("incident_number").notNull(),
    receiptId: uuid("receipt_id")
      .notNull()
      .references(() => receipts.id),
    receiptItemId: uuid("receipt_item_id").references(() => receiptItems.id),
    type: incidentType().notNull(),
    status: incidentStatus().notNull().default("open"),
    description: text().notNull(),
    reportedBy: uuid("reported_by")
      .notNull()
      .references(() => users.id),
    assignedTo: uuid("assigned_to").references(() => users.id),
    resolution: text(),
    resolvedBy: uuid("resolved_by").references(() => users.id),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("incidents_incident_number_unique").on(table.incidentNumber),
    index("incidents_receipt_id_idx").on(table.receiptId),
    index("incidents_status_idx").on(table.status),
  ],
);
