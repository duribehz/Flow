import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import { generateShortCode } from "@/infrastructure/short-code.js";
import type { State } from "@/infrastructure/http/state.js";
import { CreateSupplyRequest } from "../usecases/create-supply.js";
import { ReplaceSupplySuppliersRequest } from "../usecases/replace-supply-suppliers.js";
import { SupplyResponse, toSupplyResponse } from "../usecases/supply-response.js";
import { UpdateSupplyInventoryTrackingRequest } from "../usecases/update-supply-inventory-tracking.js";
import { UpdateSupplyRequest } from "../usecases/update-supply.js";
import { createSupplyUseCase } from "../usecases/create-supply.js";
import { deactivateSupplyUseCase } from "../usecases/deactivate-supply.js";
import { getSuppliesUseCase } from "../usecases/get-supplies.js";
import { replaceSupplySuppliersUseCase } from "../usecases/replace-supply-suppliers.js";
import { updateSupplyInventoryTrackingUseCase } from "../usecases/update-supply-inventory-tracking.js";
import { updateSupplyUseCase } from "../usecases/update-supply.js";
import { DrizzleSupplyRepo } from "../repositories/supply-repo.js";

export const SupplyIdParams = z.object({
  supplyId: z.uuid().openapi({ param: { name: "supplyId", in: "path" } }),
});

export type SupplyIdParams = z.infer<typeof SupplyIdParams>;

export const suppliesRouter = new OpenAPIHono<State>({
  defaultHook: (result, ctx) => {
    if (!result.success) {
      return ctx.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

const supplyResponse = {
  content: { "application/json": { schema: z.object({ data: SupplyResponse }) } },
};

function errorDoc(description: string) {
  return { description, content: { "application/json": { schema: errorSchema } } };
}

suppliesRouter.openapi(
  createRoute({
    method: "get",
    path: "/",
    operationId: "getSupplies",
    tags: ["Supplies"],
    summary: "List supplies",
    responses: {
      200: {
        description: "Supplies",
        content: { "application/json": { schema: z.object({ data: z.array(SupplyResponse) }) } },
      },
    },
  }),
  async (ctx) => {
    const supplies = await getSuppliesUseCase(supplyDeps(ctx.get("db")));
    return ctx.json({ data: supplies.map(toSupplyResponse) }, 200);
  },
);

suppliesRouter.openapi(
  createRoute({
    method: "post",
    path: "/",
    operationId: "postSupplies",
    tags: ["Supplies"],
    summary: "Create a supply",
    request: {
      body: { required: true, content: { "application/json": { schema: CreateSupplyRequest } } },
    },
    responses: {
      201: { description: "Supply created", ...supplyResponse },
      400: errorDoc("Invalid request body"),
      404: errorDoc("Category, active unit, or supplier not found"),
      409: errorDoc("Supply SKU already exists"),
    },
  }),
  async (ctx) => {
    const result = await createSupplyUseCase(ctx.req.valid("json"), supplyDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toSupplyResponse(result.unwrap()) }, 201);
  },
);

suppliesRouter.openapi(
  createRoute({
    method: "patch",
    path: "/{supplyId}",
    operationId: "patchSuppliesSupplyId",
    tags: ["Supplies"],
    summary: "Update a supply",
    request: {
      params: SupplyIdParams,
      body: { required: true, content: { "application/json": { schema: UpdateSupplyRequest } } },
    },
    responses: {
      200: { description: "Supply updated", ...supplyResponse },
      400: errorDoc("Invalid request body"),
      404: errorDoc("Supply, category, unit, or supplier not found"),
      409: errorDoc("Supply SKU already exists"),
    },
  }),
  async (ctx) => {
    const { supplyId } = ctx.req.valid("param");
    const result = await updateSupplyUseCase(
      supplyId,
      ctx.req.valid("json"),
      supplyDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toSupplyResponse(result.unwrap()) }, 200);
  },
);

suppliesRouter.openapi(
  createRoute({
    method: "delete",
    path: "/{supplyId}",
    operationId: "deleteSuppliesSupplyId",
    tags: ["Supplies"],
    summary: "Deactivate a supply (logical delete)",
    request: { params: SupplyIdParams },
    responses: {
      200: { description: "Supply deactivated", ...supplyResponse },
      404: errorDoc("Supply not found"),
    },
  }),
  async (ctx) => {
    const { supplyId } = ctx.req.valid("param");
    const result = await deactivateSupplyUseCase(supplyId, supplyDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toSupplyResponse(result.unwrap()) }, 200);
  },
);

suppliesRouter.openapi(
  createRoute({
    method: "put",
    path: "/{supplyId}/inventory-tracking",
    operationId: "putSuppliesSupplyIdInventoryTracking",
    tags: ["Supplies"],
    summary: "Update whether a supply is counted in inventory",
    request: {
      params: SupplyIdParams,
      body: {
        required: true,
        content: { "application/json": { schema: UpdateSupplyInventoryTrackingRequest } },
      },
    },
    responses: {
      200: { description: "Supply inventory tracking updated", ...supplyResponse },
      400: errorDoc("Invalid supply ID or request body"),
      404: errorDoc("Supply not found"),
    },
  }),
  async (ctx) => {
    const { supplyId } = ctx.req.valid("param");
    const { trackInventory } = ctx.req.valid("json");
    const result = await updateSupplyInventoryTrackingUseCase(
      supplyId,
      trackInventory,
      supplyDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toSupplyResponse(result.unwrap()) }, 200);
  },
);

suppliesRouter.openapi(
  createRoute({
    method: "put",
    path: "/{supplyId}/suppliers",
    operationId: "putSuppliesSupplyIdSuppliers",
    tags: ["Supplies"],
    summary: "Replace a supply's suppliers",
    request: {
      params: SupplyIdParams,
      body: {
        required: true,
        content: { "application/json": { schema: ReplaceSupplySuppliersRequest } },
      },
    },
    responses: {
      200: { description: "Supply suppliers replaced", ...supplyResponse },
      400: errorDoc("Invalid supply ID or request body"),
      404: errorDoc("Supply or supplier not found"),
    },
  }),
  async (ctx) => {
    const { supplyId } = ctx.req.valid("param");
    const { supplierIds } = ctx.req.valid("json");
    const result = await replaceSupplySuppliersUseCase(
      supplyId,
      supplierIds,
      supplyDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toSupplyResponse(result.unwrap()) }, 200);
  },
);

/** The Drizzle implementations the supply use cases run on, bound to the request's connection. */
function supplyDeps(db: Executor) {
  return {
    supplyRepo: new DrizzleSupplyRepo(db),
    generateCode: generateShortCode,
  };
}
