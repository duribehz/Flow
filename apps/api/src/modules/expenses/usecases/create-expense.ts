import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import { moneyCentsSchema } from "@/infrastructure/http/contracts.js";
import { createExpense, type ExpenseDetail, type ExpenseRuleError } from "../entities/expense.js";
import type { ExpenseRepo } from "../interfaces/expense-repo.js";
import { ExpenseBranchNotFoundError } from "./errors.js";

export const CreateExpenseRequest = z
  .object({
    concept: z.string().trim().min(1).max(300),
    amount: moneyCentsSchema,
    expenseDate: z.iso.date(),
    branchId: z.uuid(),
  })
  .openapi("CreateExpense");

export type CreateExpenseRequest = z.infer<typeof CreateExpenseRequest>;

export async function createExpenseUseCase(
  data: CreateExpenseRequest,
  createdBy: string,
  deps: { expenseRepo: ExpenseRepo },
): Promise<Result<ExpenseDetail, ExpenseRuleError | ExpenseBranchNotFoundError>> {
  const expense = createExpense({ ...data, createdBy });
  if (expense.isErr()) return expense;
  if (!(await deps.expenseRepo.branchExists(data.branchId))) {
    return Err(new ExpenseBranchNotFoundError());
  }
  return Ok(await deps.expenseRepo.insert(expense.unwrap()));
}
