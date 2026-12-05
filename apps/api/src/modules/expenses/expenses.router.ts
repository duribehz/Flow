import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import { errorSchema } from "@/shared/infrastructure/http/contracts.js";
import type { State } from "@/shared/infrastructure/http/state.js";
import {
  createExpenseDto,
  expenseDto,
  expenseIdParamsDto,
  listExpensesQueryDto,
  updateExpenseDto,
} from "./expenses.dto.js";
import type { Expense } from "./expenses.repo.js";
import {
  createExpenseUseCase,
  deleteExpenseUseCase,
  listExpensesUseCase,
  updateExpenseUseCase,
} from "./expenses.usecases.js";

// Managers are kept out by the role middleware: /v1/expenses is not in their allowed list.
export const expensesRouter = new OpenAPIHono<State>({
  defaultHook: (result, ctx) => {
    if (!result.success) {
      return ctx.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

const toDto = (expense: Expense) => ({ ...expense, createdAt: expense.createdAt.toISOString() });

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
    request: { query: listExpensesQueryDto },
    responses: {
      200: {
        description: "Expenses",
        content: { "application/json": { schema: z.object({ data: z.array(expenseDto) }) } },
      },
    },
  }),
  async (context) => {
    const { branchId } = context.req.valid("query");
    const expenses = await listExpensesUseCase(branchId, context.get("db"));
    return context.json({ data: expenses.map(toDto) }, 200);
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
      body: { required: true, content: { "application/json": { schema: createExpenseDto } } },
    },
    responses: {
      201: {
        description: "Expense registered",
        content: { "application/json": { schema: z.object({ data: expenseDto }) } },
      },
      400: jsonError("Invalid request body"),
      404: jsonError("Branch not found"),
    },
  }),
  async (context) => {
    const expense = await createExpenseUseCase(
      context.req.valid("json"),
      context.get("userId"),
      context.get("db"),
    );
    return context.json({ data: toDto(expense) }, 201);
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
      params: expenseIdParamsDto,
      body: { required: true, content: { "application/json": { schema: updateExpenseDto } } },
    },
    responses: {
      200: {
        description: "Expense updated",
        content: { "application/json": { schema: z.object({ data: expenseDto }) } },
      },
      400: jsonError("Invalid request"),
      404: jsonError("Expense or branch not found"),
    },
  }),
  async (context) => {
    const { expenseId } = context.req.valid("param");
    const expense = await updateExpenseUseCase(
      expenseId,
      context.req.valid("json"),
      context.get("db"),
    );
    return context.json({ data: toDto(expense) }, 200);
  },
);

expensesRouter.openapi(
  createRoute({
    method: "delete",
    path: "/{expenseId}",
    operationId: "deleteExpensesExpenseId",
    tags: ["Expenses"],
    summary: "Delete an expense",
    request: { params: expenseIdParamsDto },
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
    const deleted = await deleteExpenseUseCase(expenseId, context.get("db"));
    return context.json({ data: deleted }, 200);
  },
);
