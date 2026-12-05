import { AppError } from "@/shared/errors/app-error.js";
import { DB, type Executor } from "@/shared/infrastructure/database/client.js";
import type { CreateExpenseInput, UpdateExpenseInput } from "./expenses.dto.js";
import { ExpensesRepo } from "./expenses.repo.js";

const expenseNotFound = () => new AppError(404, "EXPENSE_NOT_FOUND", "Expense not found");
const branchNotFound = () => new AppError(404, "BRANCH_NOT_FOUND", "Branch not found");

export function listExpensesUseCase(branchId: string | undefined, db: Executor = DB) {
  return new ExpensesRepo(db).listExpenses(branchId);
}

export async function createExpenseUseCase(
  input: CreateExpenseInput,
  createdBy: string,
  db: Executor = DB,
) {
  const repo = new ExpensesRepo(db);
  if (!(await repo.branchExists(input.branchId))) throw branchNotFound();
  return (await repo.createExpense(input, createdBy))!;
}

export async function updateExpenseUseCase(
  expenseId: string,
  input: UpdateExpenseInput,
  db: Executor = DB,
) {
  const repo = new ExpensesRepo(db);
  if (input.branchId && !(await repo.branchExists(input.branchId))) throw branchNotFound();
  const expense = await repo.updateExpense(expenseId, input);
  if (!expense) throw expenseNotFound();
  return expense;
}

export async function deleteExpenseUseCase(expenseId: string, db: Executor = DB) {
  const deleted = await new ExpensesRepo(db).deleteExpense(expenseId);
  if (!deleted) throw expenseNotFound();
  return deleted;
}
