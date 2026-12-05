import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import { errorHandler } from "@/shared/errors/error-handler.js";
import type { Executor } from "@/shared/infrastructure/database/client.js";
import type { State } from "@/shared/infrastructure/http/state.js";

const userId = "10000000-0000-4000-8000-000000000001";
const branchId = "20000000-0000-4000-8000-000000000001";
const expense = {
  id: "30000000-0000-4000-8000-000000000001",
  concept: "Sillas para terraza",
  amount: 450000,
  expenseDate: "2026-12-05",
  branch: { id: branchId, name: "Centro" },
  createdBy: { id: userId, userName: "admin" },
  createdAt: new Date("2026-12-05T10:00:00.000Z"),
};
const listExpensesUseCase = mock(async () => [expense]);
const createExpenseUseCase = mock(async () => expense);
const updateExpenseUseCase = mock(async () => expense);
const deleteExpenseUseCase = mock(async () => ({ id: expense.id }));

mock.module("./expenses.usecases.js", () => ({
  listExpensesUseCase,
  createExpenseUseCase,
  updateExpenseUseCase,
  deleteExpenseUseCase,
}));

const { expensesRouter } = await import("./expenses.router.js");
const testDb = {} as Executor;

function createTestApp() {
  const app = new OpenAPIHono<State>();
  app.use("*", async (context, next) => {
    context.set("db", testDb);
    context.set("userId", userId);
    context.set("userName", "admin");
    context.set("userRole", "admin");
    context.set("branchId", null);
    context.set("sessionId", "40000000-0000-4000-8000-000000000001");
    context.set("sessionTokenHash", "test-hash");
    await next();
  });
  app.onError(errorHandler);
  app.route("/v1/expenses", expensesRouter);
  return app;
}

const json = (method: string, body: unknown) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

beforeEach(() => {
  for (const fn of [
    listExpensesUseCase,
    createExpenseUseCase,
    updateExpenseUseCase,
    deleteExpenseUseCase,
  ]) {
    fn.mockClear();
  }
});

describe("expense routes", () => {
  test("lists expenses filtered by branch", async () => {
    const response = await createTestApp().request(`/v1/expenses?branchId=${branchId}`);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data[0]).toMatchObject({ concept: "Sillas para terraza", amount: 450000 });
    expect(body.data[0].createdAt).toBe("2026-12-05T10:00:00.000Z");
    expect(listExpensesUseCase).toHaveBeenCalledWith(branchId, testDb);
  });

  test("registers an expense for the signed-in user", async () => {
    const input = {
      concept: "Sillas para terraza",
      amount: 450000,
      expenseDate: "2026-12-05",
      branchId,
    };
    const response = await createTestApp().request("/v1/expenses", json("POST", input));

    expect(response.status).toBe(201);
    expect(createExpenseUseCase).toHaveBeenCalledWith(input, userId, testDb);
  });

  test("rejects an expense without concept or with a fractional amount", async () => {
    const app = createTestApp();
    const noConcept = await app.request(
      "/v1/expenses",
      json("POST", { concept: " ", amount: 100, expenseDate: "2026-12-05", branchId }),
    );
    const fractional = await app.request(
      "/v1/expenses",
      json("POST", { concept: "Mesa", amount: 10.5, expenseDate: "2026-12-05", branchId }),
    );

    expect(noConcept.status).toBe(400);
    expect(fractional.status).toBe(400);
    expect(createExpenseUseCase).not.toHaveBeenCalled();
  });

  test("edits and deletes an expense", async () => {
    const app = createTestApp();
    const updated = await app.request(
      `/v1/expenses/${expense.id}`,
      json("PATCH", { amount: 500000 }),
    );
    const deleted = await app.request(`/v1/expenses/${expense.id}`, { method: "DELETE" });

    expect(updated.status).toBe(200);
    expect(updateExpenseUseCase).toHaveBeenCalledWith(expense.id, { amount: 500000 }, testDb);
    expect(deleted.status).toBe(200);
    expect(await deleted.json()).toEqual({ data: { id: expense.id } });
  });
});
