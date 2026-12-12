import { sql } from "drizzle-orm";
import { bigint, check, date, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { branches } from "../../branches/schema/branches.js";
import { users } from "../../users/schema/users.js";

// One-off purchases outside the supply flow (furniture, repairs, …). Amount in cents.
export const expenses = pgTable(
  "expenses",
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    concept: text().notNull(),
    amount: bigint({ mode: "number" }).notNull(),
    expenseDate: date("expense_date").notNull(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("expenses_branch_date_idx").on(table.branchId, table.expenseDate),
    check("expenses_amount_check", sql`${table.amount} between 0 and 9007199254740991`),
  ],
);
