import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import { errorHandler } from "@/infrastructure/http/error-handler.js";
import type { Executor } from "@/infrastructure/database/client.js";
import type { State } from "@/infrastructure/http/state.js";
import type { ExpenseChanges, ExpenseDetail, NewExpense } from "../entities/expense.js";
import type { ExpenseRepo } from "../interfaces/expense-repo.js";

const userId = "10000000-0000-4000-8000-000000000001";
const branchId = "20000000-0000-4000-8000-000000000001";
const expense: ExpenseDetail = {
  id: "30000000-0000-4000-8000-000000000001",
  concept: "Sillas para terraza",
  amount: 450000,
  expenseDate: "2026-12-05",
  branch: { id: branchId, name: "Centro" },
  createdBy: { id: userId, userName: "admin" },
  createdAt: new Date("2026-12-05T10:00:00.000Z"),
};
// Only the Drizzle repo is replaced: the routes run the real use cases and entity rules.
const expenseRepo = {
  findAll: mock(async (_branchId?: string) => [expense]),
  findById: mock(async (_id: string): Promise<ExpenseDetail | undefined> => expense),
  insert: mock(async (_expense: NewExpense) => expense),
  update: mock(
    async (_id: string, changes: ExpenseChanges): Promise<ExpenseDetail | undefined> => ({
      ...expense,
      ...changes,
    }),
  ),
  delete: mock(async (id: string): Promise<{ id: string } | undefined> => ({ id })),
  branchExists: mock(async (_branchId: string) => true),
} satisfies ExpenseRepo;

mock.module("../repositories/expense-repo.js", () => ({
  DrizzleExpenseRepo: function () {
    return expenseRepo;
  },
}));

const { expensesRouter } = await import("../routers/expenses.js");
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
  for (const fn of Object.values(expenseRepo)) fn.mockClear();
});

describe("expense routes", () => {
  test("lists expenses filtered by branch", async () => {
    const response = await createTestApp().request(`/v1/expenses?branchId=${branchId}`);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data[0]).toMatchObject({ concept: "Sillas para terraza", amount: 450000 });
    expect(body.data[0].createdAt).toBe("2026-12-05T10:00:00.000Z");
    expect(expenseRepo.findAll).toHaveBeenCalledWith(branchId);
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
    expect(expenseRepo.insert).toHaveBeenCalledWith({ ...input, createdBy: userId });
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
    expect(expenseRepo.insert).not.toHaveBeenCalled();
  });

  test("edits and deletes an expense", async () => {
    const app = createTestApp();
    const updated = await app.request(
      `/v1/expenses/${expense.id}`,
      json("PATCH", { amount: 500000 }),
    );
    const deleted = await app.request(`/v1/expenses/${expense.id}`, { method: "DELETE" });

    expect(updated.status).toBe(200);
    expect(expenseRepo.update).toHaveBeenCalledWith(expense.id, { amount: 500000 });
    expect(deleted.status).toBe(200);
    expect(await deleted.json()).toEqual({ data: { id: expense.id } });
  });

  test("answers 404 for a missing branch or expense", async () => {
    const app = createTestApp();
    expenseRepo.branchExists.mockImplementationOnce(async () => false);
    const missingBranch = await app.request(
      "/v1/expenses",
      json("POST", { concept: "Mesa", amount: 100, expenseDate: "2026-12-05", branchId }),
    );
    expenseRepo.update.mockImplementationOnce(async () => undefined);
    const missingOnEdit = await app.request(
      `/v1/expenses/${expense.id}`,
      json("PATCH", { amount: 1 }),
    );
    expenseRepo.delete.mockImplementationOnce(async () => undefined);
    const missingOnDelete = await app.request(`/v1/expenses/${expense.id}`, { method: "DELETE" });

    expect(await missingBranch.json()).toMatchObject({ error: { code: "BRANCH_NOT_FOUND" } });
    expect(missingOnEdit.status).toBe(404);
    expect(await missingOnDelete.json()).toMatchObject({ error: { code: "EXPENSE_NOT_FOUND" } });
  });

  test("an empty edit answers with the expense unchanged", async () => {
    const response = await createTestApp().request(`/v1/expenses/${expense.id}`, json("PATCH", {}));

    expect(response.status).toBe(200);
    expect(expenseRepo.update).not.toHaveBeenCalled();
  });
});
