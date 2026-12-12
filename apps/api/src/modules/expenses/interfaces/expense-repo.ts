import type { ExpenseChanges, ExpenseDetail, NewExpense } from "../entities/expense.js";

export interface ExpenseRepo {
  /** Expenses newest first; only the branch's when `branchId` is given. */
  findAll(branchId?: string): Promise<ExpenseDetail[]>;
  findById(id: string): Promise<ExpenseDetail | undefined>;
  insert(expense: NewExpense): Promise<ExpenseDetail>;
  /** Returns undefined when the expense does not exist. */
  update(id: string, changes: ExpenseChanges): Promise<ExpenseDetail | undefined>;
  /** Returns undefined when the expense does not exist. */
  delete(id: string): Promise<{ id: string } | undefined>;
  branchExists(branchId: string): Promise<boolean>;
}
