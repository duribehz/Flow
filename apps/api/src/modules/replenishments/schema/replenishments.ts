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
import { inventoryCounts } from "../../inventory/schema/inventory.js";
import { suppliers } from "../../suppliers/schema/suppliers.js";
import { supplies } from "../../supplies/schema/supplies.js";
import { units } from "../../units/schema/units.js";
import { usagePurposes } from "../../usage-purposes/schema/usage-purposes.js";
import { users } from "../../users/schema/users.js";

export const replenishmentRequestStatus = pgEnum("replenishment_request_status", [
  "draft",
  "submitted",
  "rejected",
  "fulfilled",
  "cancelled",
]);

export const replenishmentRequests = pgTable(
  "replenishment_requests",
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    requestNumber: text("request_number").notNull(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id),
    inventoryCountId: uuid("inventory_count_id")
      .notNull()
      .references(() => inventoryCounts.id),
    status: replenishmentRequestStatus().notNull().default("draft"),
    requestedBy: uuid("request_by")
      .notNull()
      .references(() => users.id),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    notes: text(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("replenishment_requests_request_number_unique").on(table.requestNumber),
    uniqueIndex("replenishment_requests_inventory_count_unique").on(table.inventoryCountId),
    index("replenishment_requests_branch_id_idx").on(table.branchId),
    index("replenishment_requests_status_idx").on(table.status),
  ],
);

export const replenishmentRequestItems = pgTable(
  "replenishment_request_items",
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    replenishmentRequestId: uuid("replenishment_request_id")
      .notNull()
      .references(() => replenishmentRequests.id, { onDelete: "cascade" }),
    supplyId: uuid("supply_id")
      .notNull()
      .references(() => supplies.id),
    usagePurposeId: uuid("usage_purpose_id")
      .notNull()
      .references(() => usagePurposes.id),
    // Supplier the line is ordered from; one of the article's suppliers when it was chosen.
    supplierId: uuid("supplier_id").references(() => suppliers.id),
    suggestedQuantity: bigint("suggested_quantity", { mode: "number" }),
    requestedQuantity: bigint("requested_quantity", { mode: "number" }).notNull(),
    fulfilledQuantity: bigint("fulfilled_quantity", { mode: "number" }).notNull().default(0),
    // Unit the quantity was captured in, when it was not the base unit, with its equivalence
    // at that moment (see supplyUnits). Null means the base unit.
    entryUnitId: uuid("entry_unit_id").references(() => units.id),
    entryUnitBaseQuantity: bigint("entry_unit_base_quantity", { mode: "number" }),
    unitCost: bigint("unit_cost", { mode: "number" }).notNull(),
    lineTotal: bigint("line_total", { mode: "number" }).notNull(),
    // Set when an admin corrected the subtotal by hand after the order was sent.
    lineTotalAdjustedAt: timestamp("line_total_adjusted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("replenishment_request_items_request_id_idx").on(table.replenishmentRequestId),
    index("replenishment_request_items_usage_purpose_id_idx").on(table.usagePurposeId),
    check(
      "replenishment_request_items_entry_unit_check",
      sql`(${table.entryUnitId} is null) = (${table.entryUnitBaseQuantity} is null) and (${table.entryUnitBaseQuantity} is null or ${table.entryUnitBaseQuantity} > 0)`,
    ),
    check(
      "replenishment_request_items_quantities_check",
      sql`(${table.suggestedQuantity} is null or ${table.suggestedQuantity} between 0 and 9007199254740991) and ${table.requestedQuantity} between 0 and 9007199254740991 and ${table.fulfilledQuantity} between 0 and 9007199254740991 and ${table.unitCost} between 0 and 9007199254740991 and ${table.lineTotal} between 0 and 9007199254740991`,
    ),
  ],
);
