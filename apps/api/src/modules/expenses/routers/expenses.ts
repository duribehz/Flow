import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import { DrizzleExpenseRepo } from "../repositories/expense-repo.js";
import { CreateExpenseRequest, createExpenseUseCase } from "../usecases/create-expense.js";
import { deleteExpenseUseCase } from "../usecases/delete-expense.js";
import { ExpenseResponse, toExpenseResponse } from "../usecases/expense-response.js";
import { ListExpensesQuery, listExpensesUseCase } from "../usecases/list-expenses.js";
import { UpdateExpenseRequest, updateExpenseUseCase } from "../usecases/update-expense.js";

const ExpenseIdParams = z.object({
  expenseId: z.uuid().openapi({ param: { name: "expenseId", in: "path" } }),
});

// Managers are kept out by the role middleware: /v1/expenses is not in their allowed list.
export const expensesRouter = new OpenAPIHono<State>({
  defaultHook: (result, ctx) => {
    if (!result.success) {
      return ctx.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

const jsonError = (description: string) => ({
  description,
  content: { "application/json": { schema: errorSchema } },
});

expensesRouter.openapi(
  createRoute({
    method: "get",
    path: "/",
    operationId: "getExpenses",
    tags: ["Expenses"],
    summary: "List expenses, newest first",
    request: { query: ListExpensesQuery },
    responses: {
      200: {
        description: "Expenses",
        content: { "application/json": { schema: z.object({ data: z.array(ExpenseResponse) }) } },
      },
    },
  }),
  async (context) => {
    const { branchId } = context.req.valid("query");
    const expenses = await listExpensesUseCase(branchId, expenseDeps(context.get("db")));
    return context.json({ data: expenses.map(toExpenseResponse) }, 200);
  },
);

expensesRouter.openapi(
  createRoute({
    method: "post",
    path: "/",
    operationId: "postExpenses",
    tags: ["Expenses"],
    summary: "Register an expense",
    request: {
      body: { required: true, content: { "application/json": { schema: CreateExpenseRequest } } },
    },
    responses: {
      201: {
        description: "Expense registered",
        content: { "application/json": { schema: z.object({ data: ExpenseResponse }) } },
      },
      400: jsonError("Invalid request body"),
      404: jsonError("Branch not found"),
    },
  }),
  async (context) => {
    const result = await createExpenseUseCase(
      context.req.valid("json"),
      context.get("userId"),
      expenseDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toExpenseResponse(result.unwrap()) }, 201);
  },
);

expensesRouter.openapi(
  createRoute({
    method: "patch",
    path: "/{expenseId}",
    operationId: "patchExpensesExpenseId",
    tags: ["Expenses"],
    summary: "Edit an expense",
    request: {
      params: ExpenseIdParams,
      body: { required: true, content: { "application/json": { schema: UpdateExpenseRequest } } },
    },
    responses: {
      200: {
        description: "Expense updated",
        content: { "application/json": { schema: z.object({ data: ExpenseResponse }) } },
      },
      400: jsonError("Invalid request"),
      404: jsonError("Expense or branch not found"),
    },
  }),
  async (context) => {
    const { expenseId } = context.req.valid("param");
    const result = await updateExpenseUseCase(
      expenseId,
      context.req.valid("json"),
      expenseDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toExpenseResponse(result.unwrap()) }, 200);
  },
);

expensesRouter.openapi(
  createRoute({
    method: "delete",
    path: "/{expenseId}",
    operationId: "deleteExpensesExpenseId",
    tags: ["Expenses"],
    summary: "Delete an expense",
    request: { params: ExpenseIdParams },
    responses: {
      200: {
        description: "Expense deleted",
        content: {
          "application/json": { schema: z.object({ data: z.object({ id: z.uuid() }) }) },
        },
      },
      400: jsonError("Invalid id"),
      404: jsonError("Expense not found"),
    },
  }),
  async (context) => {
    const { expenseId } = context.req.valid("param");
    const result = await deleteExpenseUseCase(expenseId, expenseDeps(context.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: result.unwrap() }, 200);
  },
);

function expenseDeps(db: Executor) {
  return { expenseRepo: new DrizzleExpenseRepo(db) };
}
