import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import type { Executor } from "@/infrastructure/database/client.js";
import { configureOpenApi } from "@/shared/openapi.js";
import type { State } from "@/shared/state.js";
import type { UserRole } from "../../users/entities/user.js";
import {
  IncidentResolutionRequiredError,
  type Incident,
  type IncidentChanges,
} from "../entities/incident.js";
import { InventoryDayClosedError } from "../../inventory/entities/inventory-day.js";
import type { ReceiptDetail } from "../entities/receipt.js";
import type {
  CompleteReceiptError,
  IncidentFilters,
  NewIncident,
  NewReceipt,
  ReceiptFilters,
  ReceiptItemCheck,
  ReceiptRepo,
  UpdateIncidentError,
} from "../interfaces/receipt-repo.js";

const actorId = "00000000-0000-4000-8000-000000000001";
const requestId = "10000000-0000-4000-8000-000000000001";
const receiptId = "10000000-0000-4000-8000-000000000002";
const receiptItemId = "10000000-0000-4000-8000-000000000003";
const incidentId = "10000000-0000-4000-8000-000000000010";
const otherBranchId = "20000000-0000-4000-8000-000000000001";
const now = new Date("2026-10-24T12:00:00.000Z");
const receipt: ReceiptDetail = {
  id: receiptId,
  receiptNumber: "9C0D1E2F",
  replenishmentRequestId: requestId,
  inventoryDayId: "10000000-0000-4000-8000-000000000004",
  businessDate: "2026-10-24",
  branch: { id: "10000000-0000-4000-8000-000000000005", name: "Centro" },
  status: "in_progress",
  receivedBy: { id: actorId, userName: "receiver" },
  startedAt: now,
  completedAt: null,
  notes: null,
  createdAt: now,
  updatedAt: now,
  items: [
    {
      id: receiptItemId,
      replenishmentRequestItemId: "10000000-0000-4000-8000-000000000007",
      supply: { id: "10000000-0000-4000-8000-000000000008", sku: "TOM-1", name: "Jitomate" },
      usagePurposeId: "10000000-0000-4000-8000-000000000009",
      usagePurposeName: "Cocina general",
      expectedQuantity: 300,
      receivedQuantity: 0,
      entryUnitId: null,
      entryUnitBaseQuantity: null,
      requestedEntryUnitId: null,
      requestedEntryUnitBaseQuantity: null,
      unitPriceAtReceipt: 4200,
      receivedAmount: 0,
      condition: "good",
      checkedAt: null,
      createdAt: now,
    },
  ],
};

const incident: Incident = {
  id: incidentId,
  incidentNumber: "3A4B5C6D",
  receiptId,
  receiptItemId,
  type: "damaged",
  status: "open",
  description: "Partida dañada",
  reportedBy: { id: actorId, userName: "receiver" },
  assignedTo: null,
  resolution: null,
  resolvedBy: null,
  resolvedAt: null,
  createdAt: now,
  updatedAt: now,
};

// Only the Drizzle repo is replaced: the routes run the real use cases and entity rules.
const receiptRepo = {
  findAll: mock(async (_filters: ReceiptFilters) => [receipt]),
  findById: mock(async (id: string) => (id === receiptId ? receipt : undefined)),
  findReceivable: mock(async (_filters: { branchId?: string }) => [
    {
      id: requestId,
      requestNumber: "1A2B3C4D",
      branch: receipt.branch,
      requestedBy: { id: actorId, userName: "receiver" },
      submittedAt: now,
    },
  ]),
  createFromRequest: mock(
    async (_requestId: string, _actorId: string, _receipt: NewReceipt, _viewer?: unknown) =>
      Ok(receipt),
  ),
  updateNotes: mock(async (_id: string, _notes: string | null) => Ok(receipt)),
  checkItem: mock(async (_id: string, _itemId: string, _check: ReceiptItemCheck) => Ok(receipt)),
  complete: mock(async (_id: string): Promise<Result<ReceiptDetail, CompleteReceiptError>> =>
    Ok({ ...receipt, status: "completed", completedAt: now }),
  ),
  findIncidents: mock(async (_filters: IncidentFilters) => [incident]),
  findIncident: mock(async (id: string) => (id === incidentId ? incident : undefined)),
  createIncident: mock(async (_reportedBy: string, _incident: NewIncident) => Ok(incident)),
  updateIncident: mock(
    async (
      _id: string,
      _actorId: string,
      _changes: IncidentChanges,
      _viewer: unknown,
    ): Promise<Result<Incident, UpdateIncidentError>> => Ok(incident),
  ),
} satisfies ReceiptRepo;

mock.module("../repositories/receipt-repo.js", () => ({
  DrizzleReceiptRepo: function () {
    return receiptRepo;
  },
}));

const { receiptsRouter } = await import("../routers/receipts.js");
const { incidentsRouter } = await import("../routers/incidents.js");

function createTestApp(role: UserRole = "admin", branchId: string | null = null) {
  const app = new OpenAPIHono<State>();
  app.use("*", async (context, next) => {
    context.set("db", {} as Executor);
    context.set("userId", actorId);
    context.set("userRole", role);
    context.set("branchId", branchId);
    await next();
  });
  app.route("/v1", receiptsRouter);
  app.route("/v1/incidents", incidentsRouter);
  configureOpenApi(app);
  return app;
}

const json = (method: string, body: unknown) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

beforeEach(() => {
  for (const fn of Object.values(receiptRepo)) fn.mockClear();
});

describe("receipt routes", () => {
  test("starts a receipt against an operational date", async () => {
    const response = await createTestApp().request(
      `/v1/replenishments/${requestId}/receipts`,
      json("POST", { businessDate: "2026-10-24" }),
    );

    expect(response.status).toBe(201);
    expect((await response.json()).data.items[0]).toMatchObject({
      replenishmentRequestItemId: receipt.items[0]!.replenishmentRequestItemId,
      expectedQuantity: 300,
    });
    expect(receiptRepo.createFromRequest).toHaveBeenLastCalledWith(
      requestId,
      actorId,
      { businessDate: "2026-10-24" },
      { role: "admin", branchId: null },
    );
  });

  test("lists the orders waiting for a receipt, scoped to a manager's branch", async () => {
    const response = await createTestApp("manager", receipt.branch.id).request(
      "/v1/receivable-orders",
    );

    expect(response.status).toBe(200);
    expect((await response.json()).data[0]).toMatchObject({
      id: requestId,
      submittedAt: now.toISOString(),
    });
    expect(receiptRepo.findReceivable).toHaveBeenLastCalledWith({ branchId: receipt.branch.id });
  });

  test("lists, gets, edits quantities and completes a receipt", async () => {
    const app = createTestApp();
    const list = await app.request("/v1/receipts?status=in_progress");
    const get = await app.request(`/v1/receipts/${receiptId}`);
    const updateNotes = await app.request(
      `/v1/receipts/${receiptId}`,
      json("PATCH", { notes: "Entrega parcial" }),
    );
    const updateItem = await app.request(
      `/v1/receipts/${receiptId}/items/${receiptItemId}`,
      json("PATCH", { receivedQuantity: 250, condition: "damaged" }),
    );
    const complete = await app.request(`/v1/receipts/${receiptId}/complete`, { method: "POST" });

    expect([
      list.status,
      get.status,
      updateNotes.status,
      updateItem.status,
      complete.status,
    ]).toEqual([200, 200, 200, 200, 200]);
    expect(receiptRepo.checkItem).toHaveBeenLastCalledWith(receiptId, receiptItemId, {
      receivedQuantity: 250,
      condition: "damaged",
    });
    expect((await complete.json()).data.status).toBe("completed");
  });

  test("rejects an unknown condition and reports a closed inventory day", async () => {
    const app = createTestApp();
    const invalid = await app.request(
      `/v1/receipts/${receiptId}/items/${receiptItemId}`,
      json("PATCH", { receivedQuantity: 10, condition: "not_arrived" }),
    );
    receiptRepo.complete.mockImplementationOnce(async () =>
      Err(new InventoryDayClosedError("Receipt cannot complete on a closed inventory day")),
    );
    const closedDay = await app.request(`/v1/receipts/${receiptId}/complete`, { method: "POST" });

    expect(invalid.status).toBe(400);
    expect(closedDay.status).toBe(409);
    expect(await closedDay.json()).toEqual({
      error: {
        code: "INVENTORY_DAY_CLOSED",
        message: "Receipt cannot complete on a closed inventory day",
      },
    });
  });

  test("answers 404 for a receipt that does not exist", async () => {
    const response = await createTestApp().request(
      "/v1/receipts/10000000-0000-4000-8000-000000000099",
    );

    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("RECEIPT_NOT_FOUND");
  });

  test("keeps managers to their own branch", async () => {
    const app = createTestApp("manager", otherBranchId);
    const list = await app.request(`/v1/receipts?branchId=${receipt.branch.id}`);
    const get = await app.request(`/v1/receipts/${receiptId}`);
    const complete = await app.request(`/v1/receipts/${receiptId}/complete`, { method: "POST" });

    expect(list.status).toBe(200);
    expect(receiptRepo.findAll).toHaveBeenLastCalledWith({ branchId: otherBranchId });
    expect(get.status).toBe(403);
    expect((await get.json()).error.code).toBe("BRANCH_ACCESS_DENIED");
    expect(complete.status).toBe(403);
    expect(receiptRepo.complete).not.toHaveBeenCalled();
  });

  test("publishes receipt workflow routes in OpenAPI", async () => {
    const response = await createTestApp().request("/v1/openapi.json");
    const document = (await response.json()) as { paths: Record<string, unknown> };

    expect(document.paths).toHaveProperty("/v1/replenishments/{replenishmentId}/receipts");
    expect(document.paths).toHaveProperty("/v1/receivable-orders");
    expect(document.paths).toHaveProperty("/v1/receipts/{receiptId}/items/{itemId}");
    expect(document.paths).toHaveProperty("/v1/receipts/{receiptId}/complete");
  });
});

describe("incident routes", () => {
  test("lists, creates and gets incidents", async () => {
    const app = createTestApp();
    const list = await app.request(`/v1/incidents?receiptId=${receiptId}&status=open`);
    const create = await app.request(
      "/v1/incidents",
      json("POST", { receiptId, receiptItemId, type: "damaged", description: "Partida dañada" }),
    );
    const get = await app.request(`/v1/incidents/${incidentId}`);

    expect([list.status, create.status, get.status]).toEqual([200, 201, 200]);
    expect(receiptRepo.findIncidents).toHaveBeenLastCalledWith({ receiptId, status: "open" });
    expect((await create.json()).data.receiptId).toBe(receiptId);
    expect(receiptRepo.createIncident).toHaveBeenLastCalledWith(actorId, {
      receiptId,
      receiptItemId,
      type: "damaged",
      description: "Partida dañada",
    });
  });

  test("updates assignment and resolution state", async () => {
    const response = await createTestApp().request(
      `/v1/incidents/${incidentId}`,
      json("PATCH", { status: "investigating", assignedTo: actorId }),
    );

    expect(response.status).toBe(200);
    expect(receiptRepo.updateIncident).toHaveBeenLastCalledWith(
      incidentId,
      actorId,
      { status: "investigating", assignedTo: actorId },
      { role: "admin", branchId: null },
    );
  });

  test("rejects an invalid payload and requires resolution before closing", async () => {
    const app = createTestApp();
    const invalid = await app.request(
      "/v1/incidents",
      json("POST", { receiptId, description: "" }),
    );
    receiptRepo.updateIncident.mockImplementationOnce(async () =>
      Err(new IncidentResolutionRequiredError()),
    );
    const noResolution = await app.request(
      `/v1/incidents/${incidentId}`,
      json("PATCH", { status: "resolved" }),
    );

    expect(invalid.status).toBe(400);
    expect(noResolution.status).toBe(400);
    expect((await noResolution.json()).error.code).toBe("INCIDENT_RESOLUTION_REQUIRED");
  });

  test("rejects an invalid incident type", async () => {
    const response = await createTestApp().request(
      "/v1/incidents",
      json("POST", { receiptId, receiptItemId, type: "unknown", description: "Detalle" }),
    );

    expect(response.status).toBe(400);
    expect(receiptRepo.createIncident).not.toHaveBeenCalled();
  });

  test("keeps managers to incidents of their own branch", async () => {
    const app = createTestApp("manager", otherBranchId);
    const list = await app.request("/v1/incidents");
    const get = await app.request(`/v1/incidents/${incidentId}`);
    const update = await app.request(
      `/v1/incidents/${incidentId}`,
      json("PATCH", { status: "investigating" }),
    );

    expect(receiptRepo.findIncidents).toHaveBeenLastCalledWith({ branchId: otherBranchId });
    expect(list.status).toBe(200);
    expect(get.status).toBe(403);
    expect(update.status).toBe(403);
    expect(receiptRepo.updateIncident).not.toHaveBeenCalled();
  });

  test("publishes incident routes in OpenAPI", async () => {
    const response = await createTestApp().request("/v1/openapi.json");
    const document = (await response.json()) as { paths: Record<string, unknown> };

    expect(document.paths).toHaveProperty("/v1/incidents");
    expect(document.paths).toHaveProperty("/v1/incidents/{incidentId}");
  });
});
