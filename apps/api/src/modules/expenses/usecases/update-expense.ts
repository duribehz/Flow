import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import { changeExpense, type ExpenseDetail, type ExpenseRuleError } from "../entities/expense.js";
import type { ExpenseRepo } from "../interfaces/expense-repo.js";
import { CreateExpenseRequest } from "./create-expense.js";
import { ExpenseBranchNotFoundError, ExpenseNotFoundError } from "./errors.js";

export const UpdateExpenseRequest = CreateExpenseRequest.partial().openapi("UpdateExpense");

export type UpdateExpenseRequest = z.infer<typeof UpdateExpenseRequest>;

export type UpdateExpenseError =
  | ExpenseRuleError
  | ExpenseBranchNotFoundError
  | ExpenseNotFoundError;

export async function updateExpenseUseCase(
  expenseId: string,
  data: UpdateExpenseRequest,
  deps: { expenseRepo: ExpenseRepo },
): Promise<Result<ExpenseDetail, UpdateExpenseError>> {
  const changes = changeExpense(data);
  if (changes.isErr()) return changes;

  const { branchId } = changes.unwrap();
  if (branchId && !(await deps.expenseRepo.branchExists(branchId))) {
    return Err(new ExpenseBranchNotFoundError());
  }

  // Nothing to change: answer with the expense as it is.
  const expense =
    Object.keys(changes.unwrap()).length === 0
      ? await deps.expenseRepo.findById(expenseId)
      : await deps.expenseRepo.update(expenseId, changes.unwrap());
  return expense ? Ok(expense) : Err(new ExpenseNotFoundError());
}
