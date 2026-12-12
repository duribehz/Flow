import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { branches } from "../../branches/schema/branches.js";
import { supplies } from "../../supplies/schema/supplies.js";
import { usagePurposes } from "../../usage-purposes/schema/usage-purposes.js";

export const branchSupplySettingMode = pgEnum("branch_supply_setting_mode", ["fixed", "on_demand"]);

export const branchSupplySettings = pgTable(
  "branch_supply_settings",
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    supplyId: uuid("supply_id")
      .notNull()
      .references(() => supplies.id, { onDelete: "cascade" }),
    mode: branchSupplySettingMode().notNull(),
    defaultUsagePurposeId: uuid("default_usage_purpose_id")
      .notNull()
      .references(() => usagePurposes.id),
    active: boolean().notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("branch_supply_settings_branch_supply_unique").on(table.branchId, table.supplyId),
    index("branch_supply_settings_default_usage_purpose_id_idx").on(table.defaultUsagePurposeId),
  ],
);

export const branchSupplyWeeklyTargets = pgTable(
  "branch_supply_weekly_targets",
  {
    branchSupplySettingId: uuid("branch_supply_setting_id")
      .notNull()
      .references(() => branchSupplySettings.id, { onDelete: "cascade" }),
    weekday: smallint().notNull(),
    targetQuantity: bigint("target_quantity", { mode: "number" }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.branchSupplySettingId, table.weekday] }),
    check("branch_supply_weekly_targets_weekday_check", sql`${table.weekday} between 1 and 7`),
    check(
      "branch_supply_weekly_targets_target_quantity_check",
      sql`${table.targetQuantity} between 0 and 9007199254740991`,
    ),
  ],
);
