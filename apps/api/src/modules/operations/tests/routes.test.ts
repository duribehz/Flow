import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import type { State } from "@/infrastructure/http/state.js";
import type { UserRole } from "@/modules/users/entities/user.js";
import type { OperationalRecordKind, OperationalSeeds } from "../entities/operational-record.js";
import type { OperationsRepo } from "../interfaces/operations-repo.js";

const deleted = {
  days: 1,
  counts: 1,
  requests: 0,
  shipments: 0,
  receipts: 0,
  incidents: 0,
  transfers: 0,
};
const recordId = "20000000-0000-4000-8000-000000000001";
const missingId = "20000000-0000-4000-8000-000000000099";

// Only the Drizzle repo is replaced: the routes run the real use case and rules.
const operationsRepo = {
  recordExists: mock(async (_kind: OperationalRecordKind, id: string) => id === recordId),
  deleteRecords: mock(async (_seeds: OperationalSeeds) => deleted),
} satisfies OperationsRepo;

mock.module("../repositories/operations-repo.js", () => ({
  DrizzleOperationsRepo: function () {
    return operationsRepo;
  },
}));

const { operationsRouter } = await import("../routers/operations.js");

function createTestApp(role: UserRole) {
  const app = new OpenAPIHono<State>();
  app.use("*", async (context, next) => {
    context.set("db", {} as Executor);
    context.set("userId", "10000000-0000-4000-8000-000000000001");
    context.set("userRole", role);
    context.set("branchId", null);
    await next();
  });
  app.route("/v1", operationsRouter);
  return app;
}

beforeEach(() => {
  for (const fn of Object.values(operationsRepo)) fn.mockClear();
});

describe("operational record deletion routes", () => {
  test.each([
    ["inventory-days", "inventoryDay", { dayIds: [recordId] }],
    ["replenishments", "replenishment", { requestIds: [recordId] }],
    ["receipts", "receipt", { receiptIds: [recordId] }],
    ["incidents", "incident", { incidentIds: [recordId] }],
    ["transfers", "transfer", { transferIds: [recordId] }],
  ])("deletes %s for admins", async (resource, kind, seeds) => {
    const response = await createTestApp("admin").request(`/v1/${resource}/${recordId}`, {
      method: "DELETE",
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: deleted });
    expect(operationsRepo.recordExists).toHaveBeenLastCalledWith(kind, recordId);
    expect(operationsRepo.deleteRecords).toHaveBeenLastCalledWith(seeds);
  });

  test.each([
    ["inventory-days", "INVENTORY_DAY_NOT_FOUND", "Inventory day not found"],
    ["replenishments", "REPLENISHMENT_NOT_FOUND", "Replenishment request not found"],
    ["receipts", "RECEIPT_NOT_FOUND", "Receipt not found"],
    ["incidents", "INCIDENT_NOT_FOUND", "Incident not found"],
    ["transfers", "TRANSFER_NOT_FOUND", "Transfer not found"],
  ])("answers 404 for missing %s", async (resource, code, message) => {
    const response = await createTestApp("super_admin").request(`/v1/${resource}/${missingId}`, {
      method: "DELETE",
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: { code, message } });
    expect(operationsRepo.deleteRecords).not.toHaveBeenCalled();
  });

  test("rejects managers even if the role middleware is bypassed", async () => {
    const response = await createTestApp("manager").request(`/v1/receipts/${recordId}`, {
      method: "DELETE",
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: { code: "FORBIDDEN", message: "Only admins can delete operational records" },
    });
    expect(operationsRepo.recordExists).not.toHaveBeenCalled();
  });

  test("rejects an invalid id", async () => {
    const response = await createTestApp("super_admin").request("/v1/receipts/not-a-uuid", {
      method: "DELETE",
    });

    expect(response.status).toBe(400);
    expect(operationsRepo.recordExists).not.toHaveBeenCalled();
  });
});
