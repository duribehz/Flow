import { z } from "@hono/zod-openapi";

import { moneyCentsSchema } from "@/infrastructure/http/contracts.js";
import type { ExpenseDetail } from "../entities/expense.js";

export const ExpenseResponse = z
  .object({
    id: z.uuid(),
    concept: z.string(),
    amount: moneyCentsSchema,
    expenseDate: z.iso.date(),
    branch: z.object({ id: z.uuid(), name: z.string() }),
    createdBy: z.object({ id: z.uuid(), userName: z.string() }),
    createdAt: z.string(),
  })
  .openapi("Expense");

export function toExpenseResponse(expense: ExpenseDetail) {
  return { ...expense, createdAt: expense.createdAt.toISOString() };
}
