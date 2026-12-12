import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import type { Executor } from "@/infrastructure/database/client.js";
import { configureOpenApi } from "@/infrastructure/http/openapi.js";
import type { State } from "@/infrastructure/http/state.js";
import type { UserRole } from "../../users/entities/user.js";
import {
  InventoryCountNotDraftError,
  type InventoryCount,
  type InventoryCountDetail,
  type InventoryCountItem,
} from "../entities/inventory-count.js";
import type { InventoryDay } from "../entities/inventory-day.js";
import type {
  CreateCountError,
  InventoryCountChanges,
  InventoryCountFilters,
  InventoryDayFilters,
  InventoryRepo,
  NewInventoryCount,
  NewInventoryDay,
  OpenDayError,
  ReviewCountError,
  SubmitCountError,
  UpdateCountError,
} from "../interfaces/inventory-repo.js";

const actorId = "00000000-0000-4000-8000-000000000001";
const branchId = "10000000-0000-4000-8000-000000000001";
const dayId = "10000000-0000-4000-8000-000000000002";
const countId = "10000000-0000-4000-8000-000000000003";
const supplyId = "10000000-0000-4000-8000-000000000004";
const secondSupplyId = "10000000-0000-4000-8000-000000000005";
const now = new Date("2026-10-24T12:00:00.000Z");
const day: InventoryDay = {
  id: dayId,
  branchId,
  businessDate: "2026-10-24",
  status: "open",
  openedBy: actorId,
  closedBy: null,
  openedAt: now,
  closedAt: null,
  notes: null,
  createdAt: now,
};

const item: InventoryCountItem = {
  id: "10000000-0000-4000-8000-000000000006",
  inventoryCountId: countId,
  supplyId,
  counted: false,
  openingQuantity: 250,
  receivedQuantity: 100,
  closingQuantity: null,
  entryUnitId: null,
  entryUnitBaseQuantity: null,
  lastCountedAt: null,
  reportedAt: null,
  createdAt: now,
};

const count: InventoryCount = {
  id: countId,
  inventoryDayId: dayId,
  branchId,
  status: "draft",
  notes: null,
  createdBy: actorId,
  submittedBy: null,
  reviewedBy: null,
  submittedAt: null,
  reviewedAt: null,
  createdAt: now,
};

const detail: InventoryCountDetail = { ...count, items: [item], requestedSupplyIds: [] };
const otherBranchId = "10000000-0000-4000-8000-000000000099";

// Only the Drizzle repo is replaced: the routes run the real use cases.
const inventoryRepo = {
  findSupplies: mock(async () => []),
  findLastReports: mock(async (_branchId: string) => []),
  openDay: mock(
    async (
      _actorId: string,
      _day: NewInventoryDay,
    ): Promise<Result<{ day: InventoryDay; created: boolean }, OpenDayError>> =>
      Ok({ day, created: true }),
  ),
  findDays: mock(async (_filters: InventoryDayFilters) => [day]),
  findDay: mock(async (id: string) => (id === dayId ? day : undefined)),
  createCount: mock(
    async (
      _actorId: string,
      _count: NewInventoryCount,
    ): Promise<Result<InventoryCountDetail, CreateCountError>> => Ok(detail),
  ),
  findCounts: mock(async (_filters: InventoryCountFilters) => [count]),
  findCount: mock(async (id: string) => (id === countId ? detail : undefined)),
  updateCount: mock(
    async (
      _id: string,
      _changes: InventoryCountChanges,
    ): Promise<Result<InventoryCountDetail, UpdateCountError>> =>
      Ok({
        ...detail,
        items: [
          { ...item, counted: false, closingQuantity: null },
          {
            ...item,
            id: "10000000-0000-4000-8000-000000000007",
            supplyId: secondSupplyId,
            counted: true,
            closingQuantity: 0,
          },
        ],
      }),
  ),
  submitCount: mock(
    async (
      _id: string,
      _actorId: string,
    ): Promise<Result<InventoryCountDetail, SubmitCountError>> =>
      Ok({
        ...detail,
        status: "submitted",
        submittedBy: actorId,
        submittedAt: now,
        items: [{ ...item, receivedQuantity: 175 }],
      }),
  ),
  reviewCount: mock(
    async (
      _id: string,
      _actorId: string,
    ): Promise<Result<InventoryCountDetail, ReviewCountError>> =>
      Ok({
        ...detail,
        status: "reviewed",
        submittedBy: actorId,
        reviewedBy: actorId,
        submittedAt: now,
        reviewedAt: now,
      }),
  ),
} satisfies InventoryRepo;

mock.module("../repositories/inventory-repo.js", () => ({
  DrizzleInventoryRepo: function () {
    return inventoryRepo;
  },
}));

const { inventoryRouter } = await import("../routers/inventory.js");

function createTestApp(role: UserRole = "admin", viewerBranchId: string | null = null) {
  const app = new OpenAPIHono<State>();
  app.use("*", async (ctx, next) => {
    ctx.set("db", {} as Executor);
    ctx.set("userId", actorId);
    ctx.set("userRole", role);
    ctx.set("branchId", viewerBranchId);
    await next();
  });
  app.route("/v1", inventoryRouter);
  configureOpenApi(app);
  return app;
}

const json = (method: string, body: unknown) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

beforeEach(() => {
  for (const fn of Object.values(inventoryRepo)) fn.mockClear();
});

describe("inventory routes", () => {
  test("lists and gets inventory days", async () => {
    const app = createTestApp();
    const listResponse = await app.request(`/v1/inventory-days?branchId=${branchId}&status=open`);
    const getResponse = await app.request(`/v1/inventory-days/${dayId}`);

    expect(listResponse.status).toBe(200);
    expect((await listResponse.json()).data[0].openedAt).toBe(now.toISOString());
    expect(getResponse.status).toBe(200);
    expect((await getResponse.json()).data.id).toBe(dayId);
  });

  test("opens an operational day explicitly and returns an existing open day idempotently", async () => {
    const app = createTestApp();
    const body = { branchId, businessDate: "2026-10-24" };
    const opened = await app.request("/v1/inventory-days", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    inventoryRepo.openDay.mockImplementationOnce(async () => Ok({ day, created: false }));
    const existing = await app.request("/v1/inventory-days", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    expect(opened.status).toBe(201);
    expect(existing.status).toBe(200);
    expect((await opened.json()).data.id).toBe(dayId);
    expect(inventoryRepo.openDay).toHaveBeenLastCalledWith(actorId, body);
  });

  test("creates a draft with an empty snapshot", async () => {
    inventoryRepo.createCount.mockImplementationOnce(async () => Ok({ ...detail, items: [] }));
    const response = await createTestApp().request("/v1/inventory-counts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inventoryDayId: dayId }),
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ data: { status: "draft", items: [] } });
    expect(inventoryRepo.createCount).toHaveBeenLastCalledWith(actorId, { inventoryDayId: dayId });
  });

  test("lists and gets inventory counts", async () => {
    const app = createTestApp();
    const listResponse = await app.request(
      `/v1/inventory-counts?status=draft&branchId=${branchId}`,
    );
    const getResponse = await app.request(`/v1/inventory-counts/${countId}`);

    expect(listResponse.status).toBe(200);
    expect((await listResponse.json()).data[0].status).toBe("draft");
    expect(getResponse.status).toBe(200);
    expect((await getResponse.json()).data.items[0].closingQuantity).toBeNull();
  });

  test("preserves null as uncounted and zero as counted on patch", async () => {
    const response = await createTestApp().request(`/v1/inventory-counts/${countId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [
          { supplyId, closingQuantity: null },
          { supplyId: secondSupplyId, closingQuantity: 0 },
        ],
      }),
    });

    expect(response.status).toBe(200);
    expect(inventoryRepo.updateCount).toHaveBeenLastCalledWith(countId, {
      items: [
        { supplyId, closingQuantity: null },
        { supplyId: secondSupplyId, closingQuantity: 0 },
      ],
    });
    expect((await response.json()).data.items).toMatchObject([
      { counted: false, closingQuantity: null },
      { counted: true, closingQuantity: 0 },
    ]);
  });

  test("submits and reviews through independent routes", async () => {
    const app = createTestApp();
    const submitResponse = await app.request(`/v1/inventory-counts/${countId}/submit`, {
      method: "POST",
    });
    const reviewResponse = await app.request(`/v1/inventory-counts/${countId}/review`, {
      method: "POST",
    });

    expect(submitResponse.status).toBe(200);
    expect((await submitResponse.json()).data).toMatchObject({
      status: "submitted",
      items: [{ receivedQuantity: 175 }],
    });
    expect(reviewResponse.status).toBe(200);
    expect((await reviewResponse.json()).data.status).toBe("reviewed");
    expect(inventoryRepo.submitCount).toHaveBeenLastCalledWith(countId, actorId);
  });

  test("answers domain conflicts with their status", async () => {
    inventoryRepo.submitCount.mockImplementationOnce(async () =>
      Err(new InventoryCountNotDraftError()),
    );
    const response = await createTestApp().request(`/v1/inventory-counts/${countId}/submit`, {
      method: "POST",
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: { code: "INVENTORY_COUNT_NOT_DRAFT", message: "Inventory count is not a draft" },
    });
  });

  test("rejects invalid IDs, quantities, duplicate supplies and empty patches", async () => {
    const app = createTestApp();
    const invalidId = await app.request("/v1/inventory-counts/not-a-uuid");
    const negative = await app.request(`/v1/inventory-counts/${countId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: [{ supplyId, closingQuantity: -1 }] }),
    });
    const duplicate = await app.request(`/v1/inventory-counts/${countId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [
          { supplyId, closingQuantity: null },
          { supplyId, closingQuantity: 0 },
        ],
      }),
    });
    const empty = await app.request(`/v1/inventory-counts/${countId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });

    expect([invalidId.status, negative.status, duplicate.status, empty.status]).toEqual([
      400, 400, 400, 400,
    ]);
    expect(inventoryRepo.updateCount).not.toHaveBeenCalled();
  });

  test("keeps managers to their own branch", async () => {
    const app = createTestApp("manager", otherBranchId);
    const days = await app.request(`/v1/inventory-days?branchId=${branchId}`);
    const openDay = await app.request(
      "/v1/inventory-days",
      json("POST", { branchId, businessDate: "2026-10-24" }),
    );
    const getCount = await app.request(`/v1/inventory-counts/${countId}`);
    const submit = await app.request(`/v1/inventory-counts/${countId}/submit`, { method: "POST" });
    const reports = await app.request(`/v1/inventory/last-reports?branchId=${branchId}`);

    expect(days.status).toBe(200);
    expect(inventoryRepo.findDays).toHaveBeenLastCalledWith({ branchId: otherBranchId });
    expect([openDay.status, getCount.status, submit.status, reports.status]).toEqual([
      403, 403, 403, 403,
    ]);
    expect((await getCount.json()).error.code).toBe("BRANCH_ACCESS_DENIED");
    expect(inventoryRepo.openDay).not.toHaveBeenCalled();
    expect(inventoryRepo.submitCount).not.toHaveBeenCalled();
  });

  test("answers 404 for a day or count that does not exist", async () => {
    const app = createTestApp();
    const missingDay = await app.request(
      "/v1/inventory-counts",
      json("POST", { inventoryDayId: "10000000-0000-4000-8000-000000000098" }),
    );
    const missingCount = await app.request(
      "/v1/inventory-counts/10000000-0000-4000-8000-000000000098",
    );

    expect(missingDay.status).toBe(404);
    expect((await missingDay.json()).error.code).toBe("INVENTORY_DAY_NOT_FOUND");
    expect(missingCount.status).toBe(404);
    expect((await missingCount.json()).error.code).toBe("INVENTORY_COUNT_NOT_FOUND");
    expect(inventoryRepo.createCount).not.toHaveBeenCalled();
  });

  test("publishes only the new inventory paths in OpenAPI", async () => {
    const response = await createTestApp().request("/v1/openapi.json");
    const document = (await response.json()) as {
      paths: Record<string, Record<string, { operationId?: string }>>;
      components: {
        schemas: {
          InventoryCountItem: {
            properties: { closingQuantity: { description?: string } };
          };
        };
      };
    };

    expect(document.paths["/v1/inventory-days"]?.get.operationId).toBe("getInventoryDays");
    expect(document.paths["/v1/inventory/supplies"]?.get.operationId).toBe("getInventorySupplies");
    expect(document.paths["/v1/inventory-days/{dayId}"]?.get.operationId).toBe(
      "getInventoryDaysDayId",
    );
    expect(document.paths["/v1/inventory-days"]?.post.operationId).toBe("postInventoryDays");
    expect(document.paths["/v1/inventory-counts"]?.post.operationId).toBe("postInventoryCounts");
    expect(document.paths["/v1/inventory-counts/{countId}"]?.patch.operationId).toBe(
      "patchInventoryCountsCountId",
    );
    expect(document.paths["/v1/inventory-counts/{countId}/submit"]?.post).toBeDefined();
    expect(document.paths["/v1/inventory-counts/{countId}/review"]?.post).toBeDefined();
    expect(document.paths["/v1/inventory-counts/{countId}/comments"]).toBeUndefined();
    expect(
      document.components.schemas.InventoryCountItem.properties.closingQuantity.description,
    ).toContain("thousandths of the base unit");
    expect(document.paths["/v1/inventory-shifts"]).toBeUndefined();
    expect(document.paths["/v1/inventory-closures"]).toBeUndefined();
  });

  test("does not expose legacy routes", async () => {
    const app = createTestApp();
    expect((await app.request("/v1/inventory-shifts")).status).toBe(404);
    expect((await app.request("/v1/inventory-closures")).status).toBe(404);
  });
});
