import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import { configureOpenApi } from "@/infrastructure/http/openapi.js";
import type { State } from "@/infrastructure/http/state.js";
import type { ShipmentDetail, ShipmentStatus } from "../entities/shipment.js";
import type { ShipmentRepo } from "../interfaces/shipment-repo.js";

const actorId = "00000000-0000-4000-8000-000000000001";
const shipmentId = "10000000-0000-4000-8000-000000000001";
const missingId = "10000000-0000-4000-8000-000000000099";
const now = new Date("2026-10-24T12:00:00.000Z");
const shipment: ShipmentDetail = {
  id: shipmentId,
  shipmentNumber: "5E6F7A8B",
  branch: { id: "10000000-0000-4000-8000-000000000003", name: "Centro" },
  replenishmentRequestId: "10000000-0000-4000-8000-000000000002",
  status: "dispatched",
  preparedBy: { id: actorId, userName: "warehouse" },
  dispatchedBy: { id: actorId, userName: "warehouse" },
  preparedAt: now,
  dispatchedAt: now,
  notes: null,
  createdAt: now,
  updatedAt: now,
  items: [
    {
      id: "10000000-0000-4000-8000-000000000004",
      replenishmentRequestItemId: "10000000-0000-4000-8000-000000000005",
      supply: { id: "10000000-0000-4000-8000-000000000006", sku: "TOM-1", name: "Jitomate" },
      usagePurposeId: "10000000-0000-4000-8000-000000000007",
      usagePurposeName: "Cocina general",
      plannedQuantity: 300,
      shippedQuantity: 300,
      createdAt: now,
    },
  ],
};

// Only the Drizzle repo is replaced: the routes run the real use cases.
const shipmentRepo = {
  findAll: mock(async (_status?: ShipmentStatus) => [shipment]),
  findById: mock(async (id: string) => (id === shipmentId ? shipment : undefined)),
} satisfies ShipmentRepo;

mock.module("../repositories/shipment-repo.js", () => ({
  DrizzleShipmentRepo: function () {
    return shipmentRepo;
  },
}));

const { shipmentsRouter } = await import("../routers/shipments.js");

function createTestApp() {
  const app = new OpenAPIHono<State>();
  app.use("*", async (context, next) => {
    context.set("db", {} as Executor);
    context.set("userId", actorId);
    await next();
  });
  app.route("/v1/shipments", shipmentsRouter);
  configureOpenApi(app);
  return app;
}

beforeEach(() => {
  for (const fn of Object.values(shipmentRepo)) fn.mockClear();
});

describe("shipment routes", () => {
  test("lists shipments by status and gets one", async () => {
    const app = createTestApp();
    const list = await app.request("/v1/shipments?status=dispatched");
    const get = await app.request(`/v1/shipments/${shipmentId}`);

    expect(list.status).toBe(200);
    expect(shipmentRepo.findAll).toHaveBeenLastCalledWith("dispatched");
    expect(get.status).toBe(200);
    const body = await get.json();
    expect(body.data.status).toBe("dispatched");
    expect(body.data.dispatchedAt).toBe(now.toISOString());
  });

  test("answers 404 for a shipment that does not exist", async () => {
    const response = await createTestApp().request(`/v1/shipments/${missingId}`);

    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("SHIPMENT_NOT_FOUND");
  });

  test("rejects removed preparation filters and publishes read-only OpenAPI routes", async () => {
    const app = createTestApp();
    const invalid = await app.request("/v1/shipments?status=preparing");
    const document = (await (await app.request("/v1/openapi.json")).json()) as {
      paths: Record<string, unknown>;
    };

    expect(invalid.status).toBe(400);
    expect(shipmentRepo.findAll).not.toHaveBeenCalled();
    expect(document.paths).toHaveProperty("/v1/shipments");
    expect(document.paths).toHaveProperty("/v1/shipments/{shipmentId}");
    expect(document.paths).not.toHaveProperty("/v1/shipments/{shipmentId}/dispatch");
  });
});
