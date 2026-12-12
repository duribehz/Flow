import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import type { Executor } from "@/infrastructure/database/client.js";
import { configureOpenApi } from "@/infrastructure/http/openapi.js";
import type { State } from "@/infrastructure/http/state.js";
import {
  ItemsRequirePositiveQuantityError,
  ReplenishmentNotDraftError,
  type DraftReplenishment,
  type ReplenishmentDetail,
  type SubmittedReplenishment,
} from "../entities/replenishment.js";
import type {
  DraftChangeError,
  NewReplenishmentItem,
  ReplenishmentItemChanges,
  ReplenishmentRepo,
  SubmitError,
} from "../interfaces/replenishment-repo.js";

const submittedReplenishment: SubmittedReplenishment = {
  id: "10000000-0000-4000-8000-000000000001",
  requestNumber: "1A2B3C4D",
  branch: {
    id: "20000000-0000-4000-8000-000000000001",
    name: "Centro",
  },
  status: "submitted",
  requestedBy: {
    id: "30000000-0000-4000-8000-000000000001",
    userName: "requester",
  },
  submittedAt: new Date("2026-10-13T12:00:00.000Z"),
  createdAt: new Date("2026-10-13T11:00:00.000Z"),
};

const replenishmentDetail: ReplenishmentDetail = {
  ...submittedReplenishment,
  inventoryCountId: "40000000-0000-4000-8000-000000000001",
  notes: null,
  updatedAt: new Date("2026-10-13T12:00:00.000Z"),
  items: [],
};

const draftReplenishment: DraftReplenishment = {
  id: replenishmentDetail.id,
  requestNumber: replenishmentDetail.requestNumber,
  inventoryCountId: replenishmentDetail.inventoryCountId,
  status: "draft",
  branch: replenishmentDetail.branch,
  requestedBy: replenishmentDetail.requestedBy,
  createdAt: replenishmentDetail.createdAt,
  updatedAt: replenishmentDetail.updatedAt,
};
const actorId = "00000000-0000-4000-8000-000000000001";
const missingId = "10000000-0000-4000-8000-000000000099";
const found = (id: string) => (id === replenishmentDetail.id ? replenishmentDetail : undefined);

// Only the Drizzle repo is replaced: the routes run the real use cases.
const replenishmentRepo = {
  findSubmitted: mock(async () => [submittedReplenishment]),
  findDrafts: mock(async () => [draftReplenishment]),
  findById: mock(async (id: string) => found(id)),
  updateNotes: mock(
    async (
      _id: string,
      _notes: string | null,
    ): Promise<Result<ReplenishmentDetail, DraftChangeError>> => Ok(replenishmentDetail),
  ),
  addItem: mock(async (_id: string, _item: NewReplenishmentItem) => Ok(replenishmentDetail)),
  updateItem: mock(async (_id: string, _itemId: string, _changes: ReplenishmentItemChanges) =>
    Ok(replenishmentDetail),
  ),
  deleteItem: mock(async (_id: string, _itemId: string) => Ok(replenishmentDetail)),
  adjustItemTotal: mock(async (_id: string, _itemId: string, _total: number) =>
    Ok(replenishmentDetail),
  ),
  submit: mock(
    async (
      _id: string,
      _actorId: string,
      _businessDate: string,
    ): Promise<Result<ReplenishmentDetail, SubmitError>> => Ok(replenishmentDetail),
  ),
} satisfies ReplenishmentRepo;

mock.module("../repositories/replenishment-repo.js", () => ({
  DrizzleReplenishmentRepo: function () {
    return replenishmentRepo;
  },
}));

const { replenishmentsRouter } = await import("../routers/replenishments.js");

function createTestApp() {
  const app = new OpenAPIHono<State>();
  app.use("*", async (context, next) => {
    context.set("db", {} as Executor);
    context.set("userId", actorId);
    await next();
  });
  app.route("/v1/replenishments", replenishmentsRouter);
  configureOpenApi(app);
  return app;
}

const json = (method: string, body: unknown) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

beforeEach(() => {
  for (const fn of Object.values(replenishmentRepo)) fn.mockClear();
});

describe("replenishment routes", () => {
  test("lists submitted replenishments", async () => {
    const response = await createTestApp().request("/v1/replenishments");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: [
        {
          ...submittedReplenishment,
          submittedAt: "2026-10-13T12:00:00.000Z",
          createdAt: "2026-10-13T11:00:00.000Z",
        },
      ],
    });
  });

  test("lists draft requests so they can be edited", async () => {
    const response = await createTestApp().request("/v1/replenishments/drafts");

    expect(response.status).toBe(200);
    expect((await response.json()).data[0]).toMatchObject({
      id: draftReplenishment.id,
      status: "draft",
      createdAt: draftReplenishment.createdAt.toISOString(),
    });
  });

  test("gets a replenishment detail", async () => {
    const response = await createTestApp().request(`/v1/replenishments/${replenishmentDetail.id}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: {
        ...replenishmentDetail,
        submittedAt: "2026-10-13T12:00:00.000Z",
        createdAt: "2026-10-13T11:00:00.000Z",
        updatedAt: "2026-10-13T12:00:00.000Z",
      },
    });
  });

  test("rejects an invalid replenishment ID", async () => {
    const response = await createTestApp().request("/v1/replenishments/not-a-uuid");

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid request parameters" },
    });
  });

  test("returns 404 when the replenishment does not exist", async () => {
    const response = await createTestApp().request(`/v1/replenishments/${missingId}`);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: {
        code: "REPLENISHMENT_NOT_FOUND",
        message: "Replenishment request not found",
      },
    });
  });

  test("supports draft note and line mutations and submits the request", async () => {
    const app = createTestApp();
    const requestId = replenishmentDetail.id;
    const itemId = "50000000-0000-4000-8000-000000000001";
    const patchNotes = await app.request(`/v1/replenishments/${requestId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes: "Urgente" }),
    });
    const addItem = await app.request(`/v1/replenishments/${requestId}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplyId: "50000000-0000-4000-8000-000000000002",
        usagePurposeId: "50000000-0000-4000-8000-000000000003",
        requestedQuantity: 50,
      }),
    });
    const patchItem = await app.request(`/v1/replenishments/${requestId}/items/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestedQuantity: 75 }),
    });
    const deleteItem = await app.request(`/v1/replenishments/${requestId}/items/${itemId}`, {
      method: "DELETE",
    });
    const submit = await app.request(`/v1/replenishments/${requestId}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ businessDate: "2026-10-24" }),
    });

    expect([
      patchNotes.status,
      addItem.status,
      patchItem.status,
      deleteItem.status,
      submit.status,
    ]).toEqual([200, 200, 200, 200, 200]);
    expect(replenishmentRepo.updateNotes).toHaveBeenLastCalledWith(requestId, "Urgente");
    expect(replenishmentRepo.addItem).toHaveBeenCalledTimes(1);
    expect(replenishmentRepo.updateItem).toHaveBeenLastCalledWith(requestId, itemId, {
      requestedQuantity: 75,
    });
    expect(replenishmentRepo.deleteItem).toHaveBeenLastCalledWith(requestId, itemId);
    expect(replenishmentRepo.submit).toHaveBeenLastCalledWith(requestId, actorId, "2026-10-24");
    expect((await submit.json()).data.status).toBe("submitted");
  });

  test("allows zero in draft lines and rejects invalid quantities and empty patches", async () => {
    const app = createTestApp();
    const requestId = replenishmentDetail.id;
    const zeroDraftLine = await app.request(`/v1/replenishments/${requestId}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplyId: "50000000-0000-4000-8000-000000000002",
        usagePurposeId: "50000000-0000-4000-8000-000000000003",
        requestedQuantity: 0,
      }),
    });
    const invalidAdd = await app.request(`/v1/replenishments/${requestId}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplyId: "50000000-0000-4000-8000-000000000002",
        usagePurposeId: "50000000-0000-4000-8000-000000000003",
        requestedQuantity: -1,
      }),
    });
    const emptyItemPatch = await app.request(
      `/v1/replenishments/${requestId}/items/50000000-0000-4000-8000-000000000001`,
      { method: "PATCH", headers: { "Content-Type": "application/json" }, body: "{}" },
    );

    expect(zeroDraftLine.status).toBe(200);
    expect(invalidAdd.status).toBe(400);
    expect(emptyItemPatch.status).toBe(400);
    expect(replenishmentRepo.addItem).toHaveBeenCalledTimes(1);
    expect(replenishmentRepo.updateItem).not.toHaveBeenCalled();
  });

  test("reports the positive-quantity requirement when submitting draft lines", async () => {
    replenishmentRepo.submit.mockImplementationOnce(async () =>
      Err(new ItemsRequirePositiveQuantityError()),
    );
    const response = await createTestApp().request(
      `/v1/replenishments/${replenishmentDetail.id}/submit`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessDate: "2026-10-24" }),
      },
    );

    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe(
      "REPLENISHMENT_ITEMS_REQUIRE_POSITIVE_QUANTITY",
    );
  });

  test("answers 409 when the request is no longer a draft", async () => {
    replenishmentRepo.updateNotes.mockImplementationOnce(async () =>
      Err(new ReplenishmentNotDraftError()),
    );
    const response = await createTestApp().request(
      `/v1/replenishments/${replenishmentDetail.id}`,
      json("PATCH", { notes: "Tarde" }),
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: { code: "REPLENISHMENT_NOT_DRAFT", message: "Replenishment is not a draft" },
    });
  });

  test("publishes the replenishment OpenAPI contract", async () => {
    const response = await createTestApp().request("/v1/openapi.json");
    const document = (await response.json()) as { paths: Record<string, unknown> };

    expect(response.status).toBe(200);
    expect(document.paths).toHaveProperty("/v1/replenishments");
    expect(document.paths).toHaveProperty("/v1/replenishments/drafts");
    expect(document.paths).toHaveProperty("/v1/replenishments/{replenishmentId}");
    expect(document.paths).toHaveProperty("/v1/replenishments/{replenishmentId}/items");
    expect(document.paths).toHaveProperty("/v1/replenishments/{replenishmentId}/items/{itemId}");
    expect(document.paths).toHaveProperty("/v1/replenishments/{replenishmentId}/submit");
    expect(document.paths).not.toHaveProperty("/v1/replenishments/{replenishmentId}/comments");
    expect(document.paths).not.toHaveProperty("/v1/replenishments/{replenishmentId}/approve");
    expect(document.paths).not.toHaveProperty("/v1/replenishments/approved");
  });
});
