import { desc, eq } from "drizzle-orm";

import type { Executor } from "@/infrastructure/database/client.js";
import { branches } from "../../branches/schema/branches.js";
import { users } from "../../users/schema/users.js";
import type { ExpenseChanges, NewExpense } from "../entities/expense.js";
import type { ExpenseRepo } from "../interfaces/expense-repo.js";
import { expenses } from "../schema/expenses.js";

export class DrizzleExpenseRepo implements ExpenseRepo {
  constructor(private readonly conn: Executor) {}

  findAll(branchId?: string) {
    const query = this.selectDetails();
    return (branchId ? query.where(eq(expenses.branchId, branchId)) : query).orderBy(
      desc(expenses.expenseDate),
      desc(expenses.createdAt),
    );
  }

  async findById(id: string) {
    const [expense] = await this.selectDetails().where(eq(expenses.id, id));
    return expense;
  }

  async insert(expense: NewExpense) {
    const [created] = await this.conn
      .insert(expenses)
      .values(expense)
      .returning({ id: expenses.id });
    return (await this.findById(created!.id))!;
  }

  async update(id: string, changes: ExpenseChanges) {
    const [updated] = await this.conn
      .update(expenses)
      .set(changes)
      .where(eq(expenses.id, id))
      .returning({ id: expenses.id });
    return updated ? this.findById(updated.id) : undefined;
  }

  async delete(id: string) {
    const [deleted] = await this.conn
      .delete(expenses)
      .where(eq(expenses.id, id))
      .returning({ id: expenses.id });
    return deleted;
  }

  async branchExists(branchId: string) {
    const [branch] = await this.conn
      .select({ id: branches.id })
      .from(branches)
      .where(eq(branches.id, branchId));
    return Boolean(branch);
  }

  private selectDetails() {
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
}
