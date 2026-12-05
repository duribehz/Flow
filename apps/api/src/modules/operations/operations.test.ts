import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import type { UserRole } from "@/modules/users/users.dto.js";
import { errorHandler } from "@/shared/errors/error-handler.js";
import type { Executor } from "@/shared/infrastructure/database/client.js";
import type { State } from "@/shared/infrastructure/http/state.js";

const deleted = {
  days: 1,
  counts: 1,
  requests: 0,
  shipments: 0,
  receipts: 0,
  incidents: 0,
  transfers: 0,
};
const deleteOperationalRecordUseCase = mock(async () => deleted);

mock.module("./operations.usecases.js", () => ({ deleteOperationalRecordUseCase }));

const { operationsRouter } = await import("./operations.router.js");
const testDb = {} as Executor;
const recordId = "20000000-0000-4000-8000-000000000001";

function createTestApp(role: UserRole) {
  const app = new OpenAPIHono<State>();
  app.use("*", async (context, next) => {
    context.set("db", testDb);
    context.set("userId", "10000000-0000-4000-8000-000000000001");
    context.set("userName", "tester");
    context.set("userRole", role);
    context.set("branchId", null);
    context.set("sessionId", "30000000-0000-4000-8000-000000000001");
    context.set("sessionTokenHash", "test-hash");
    await next();
  });
  app.onError(errorHandler);
  app.route("/v1", operationsRouter);
  return app;
}

beforeEach(() => deleteOperationalRecordUseCase.mockClear());

describe("operational record deletion routes", () => {
  test.each([
    ["inventory-days", "inventoryDay"],
    ["replenishments", "replenishment"],
    ["receipts", "receipt"],
    ["incidents", "incident"],
    ["transfers", "transfer"],
  ])("deletes %s for admins", async (resource, kind) => {
    const response = await createTestApp("admin").request(`/v1/${resource}/${recordId}`, {
      method: "DELETE",
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: deleted });
    expect(deleteOperationalRecordUseCase).toHaveBeenCalledWith(kind, recordId, testDb);
  });

  test("rejects managers even if the role middleware is bypassed", async () => {
    const response = await createTestApp("manager").request(`/v1/receipts/${recordId}`, {
      method: "DELETE",
    });

    expect(response.status).toBe(403);
    expect(deleteOperationalRecordUseCase).not.toHaveBeenCalled();
  });

  test("rejects an invalid id", async () => {
    const response = await createTestApp("super_admin").request("/v1/receipts/not-a-uuid", {
      method: "DELETE",
    });

    expect(response.status).toBe(400);
    expect(deleteOperationalRecordUseCase).not.toHaveBeenCalled();
  });
});
