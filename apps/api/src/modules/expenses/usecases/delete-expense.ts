import { Err, Ok, type Result } from "oxide.ts";

import type { ExpenseRepo } from "../interfaces/expense-repo.js";
import { ExpenseNotFoundError } from "./errors.js";

export async function deleteExpenseUseCase(
  expenseId: string,
  deps: { expenseRepo: ExpenseRepo },
): Promise<Result<{ id: string }, ExpenseNotFoundError>> {
  const deleted = await deps.expenseRepo.delete(expenseId);
  return deleted ? Ok(deleted) : Err(new ExpenseNotFoundError());
}
