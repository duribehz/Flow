import { z } from "@hono/zod-openapi";

import { moneyCentsSchema } from "@/shared/domain/quantities.js";

export const createExpenseDto = z
  .object({
    concept: z.string().trim().min(1).max(300),
    amount: moneyCentsSchema,
    expenseDate: z.iso.date(),
    branchId: z.uuid(),
  })
  .openapi("CreateExpense");

export const updateExpenseDto = createExpenseDto.partial().openapi("UpdateExpense");

export const expenseDto = z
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

export const expenseIdParamsDto = z.object({
  expenseId: z.uuid().openapi({ param: { name: "expenseId", in: "path" } }),
});

export const listExpensesQueryDto = z.object({
  branchId: z
    .uuid()
    .optional()
    .openapi({ param: { name: "branchId", in: "query" } }),
});

export type CreateExpenseInput = z.infer<typeof createExpenseDto>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseDto>;
