import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import { DrizzleShipmentRepo } from "../repositories/shipment-repo.js";
import { getShipmentUseCase } from "../usecases/get-shipment.js";
import { ListShipmentsQuery, listShipmentsUseCase } from "../usecases/list-shipments.js";
import { ShipmentResponse, toShipmentResponse } from "../usecases/shipment-response.js";

const ShipmentIdParams = z.object({
  shipmentId: z.uuid().openapi({ param: { name: "shipmentId", in: "path" } }),
});

export const shipmentsRouter = new OpenAPIHono<State>({
  defaultHook: (result, context) => {
    if (!result.success) {
      return context.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

const errors = {
  400: { description: "Invalid request", content: { "application/json": { schema: errorSchema } } },
  404: {
    description: "Shipment or request not found",
    content: { "application/json": { schema: errorSchema } },
  },
} as const;

shipmentsRouter.openapi(
  createRoute({
    method: "get",
    path: "/",
    operationId: "getShipments",
    tags: ["Shipments"],
    summary: "List shipments",
    request: { query: ListShipmentsQuery },
    responses: {
      200: {
        description: "Shipments",
        content: { "application/json": { schema: z.object({ data: z.array(ShipmentResponse) }) } },
      },
      400: errors[400],
    },
  }),
  async (context) => {
    const shipments = await listShipmentsUseCase(
      context.req.valid("query"),
      shipmentDeps(context.get("db")),
    );
    return context.json({ data: shipments.map(toShipmentResponse) }, 200);
  },
);

shipmentsRouter.openapi(
  createRoute({
    method: "get",
    path: "/{shipmentId}",
    operationId: "getShipmentsShipmentId",
    tags: ["Shipments"],
    summary: "Get shipment detail",
    request: { params: ShipmentIdParams },
    responses: {
      200: {
        description: "Shipment",
        content: { "application/json": { schema: z.object({ data: ShipmentResponse }) } },
      },
      400: errors[400],
      404: errors[404],
    },
  }),
  async (context) => {
    const result = await getShipmentUseCase(
      context.req.valid("param").shipmentId,
      shipmentDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toShipmentResponse(result.unwrap()) }, 200);
  },
);

function shipmentDeps(db: Executor) {
  return { shipmentRepo: new DrizzleShipmentRepo(db) };
}
