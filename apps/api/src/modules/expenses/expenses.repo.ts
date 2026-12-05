import { desc, eq } from "drizzle-orm";

import type { Executor } from "@/shared/infrastructure/database/client.js";
import { branches } from "../branches/branches.schema.js";
import { users } from "../users/users.schema.js";
import type { CreateExpenseInput, UpdateExpenseInput } from "./expenses.dto.js";
import { expenses } from "./expenses.schema.js";

export class ExpensesRepo {
  constructor(private readonly conn: Executor) {}

  private selectExpenses() {
    return this.conn
      .select({
        id: expenses.id,
        concept: expenses.concept,
        amount: expenses.amount,
        expenseDate: expenses.expenseDate,
        branch: { id: branches.id, name: branches.name },
        createdBy: { id: users.id, userName: users.userName },
        createdAt: expenses.createdAt,
      })
      .from(expenses)
      .innerJoin(branches, eq(expenses.branchId, branches.id))
      .innerJoin(users, eq(expenses.createdBy, users.id));
  }

  listExpenses(branchId?: string) {
    const query = this.selectExpenses();
    return (branchId ? query.where(eq(expenses.branchId, branchId)) : query).orderBy(
      desc(expenses.expenseDate),
      desc(expenses.createdAt),
    );
  }

  async getExpense(expenseId: string) {
    const [expense] = await this.selectExpenses().where(eq(expenses.id, expenseId));
    return expense;
  }

  async branchExists(branchId: string) {
    const [branch] = await this.conn
      .select({ id: branches.id })
      .from(branches)
      .where(eq(branches.id, branchId));
    return Boolean(branch);
  }

  async createExpense(input: CreateExpenseInput, createdBy: string) {
    const [created] = await this.conn
      .insert(expenses)
      .values({ ...input, createdBy })
      .returning({ id: expenses.id });
    return this.getExpense(created!.id);
  }

  async updateExpense(expenseId: string, input: UpdateExpenseInput) {
    const [updated] = await this.conn
      .update(expenses)
      .set(input)
      .where(eq(expenses.id, expenseId))
      .returning({ id: expenses.id });
    return updated ? this.getExpense(updated.id) : undefined;
  }

  async deleteExpense(expenseId: string) {
    const [deleted] = await this.conn
      .delete(expenses)
      .where(eq(expenses.id, expenseId))
      .returning({ id: expenses.id });
    return deleted;
  }
}

export type Expense = NonNullable<Awaited<ReturnType<ExpensesRepo["getExpense"]>>>;
