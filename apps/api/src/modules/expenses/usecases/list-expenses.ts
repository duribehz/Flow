import { z } from "@hono/zod-openapi";

import type { ExpenseDetail } from "../entities/expense.js";
import type { ExpenseRepo } from "../interfaces/expense-repo.js";

export const ListExpensesQuery = z.object({
  branchId: z
    .uuid()
    .optional()
    .openapi({ param: { name: "branchId", in: "query" } }),
});

export function listExpensesUseCase(
  branchId: string | undefined,
  deps: { expenseRepo: ExpenseRepo },
): Promise<ExpenseDetail[]> {
  return deps.expenseRepo.findAll(branchId);
}
