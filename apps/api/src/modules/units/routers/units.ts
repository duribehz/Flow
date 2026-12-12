import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import { createSelectSchema } from "drizzle-zod";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import type { Unit } from "../entities/unit.js";
import { DrizzleUnitRepo } from "../repositories/unit-repo.js";
import { units } from "../schema/units.js";
import { CreateUnitRequest, createUnitUseCase } from "../usecases/create-unit.js";
import { getUnitUseCase } from "../usecases/get-unit.js";
import { getUnitsUseCase } from "../usecases/get-units.js";

const UnitResponse = createSelectSchema(units).openapi("Unit");

const UnitIdParams = z.object({
  unitId: z.uuid().openapi({ param: { name: "unitId", in: "path" } }),
});

export const unitsRouter = new OpenAPIHono<State>({
  defaultHook: (result, ctx) => {
    if (!result.success) {
      return ctx.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

unitsRouter.openapi(
  createRoute({
    method: "get",
    path: "/",
    operationId: "getUnits",
    tags: ["Units"],
    summary: "List units",
    responses: {
      200: {
        description: "Units",
        content: {
          "application/json": { schema: z.object({ data: z.array(UnitResponse) }) },
        },
      },
    },
  }),
  async (ctx) => {
    const allUnits = await getUnitsUseCase(unitDeps(ctx.get("db")));
    return ctx.json({ data: allUnits.map(toUnitResponse) }, 200);
  },
);

unitsRouter.openapi(
  createRoute({
    method: "get",
    path: "/{unitId}",
    operationId: "getUnitsUnitId",
    tags: ["Units"],
    summary: "Get a unit",
    request: { params: UnitIdParams },
    responses: {
      200: {
        description: "Unit",
        content: { "application/json": { schema: z.object({ data: UnitResponse }) } },
      },
      400: {
        description: "Invalid unit ID",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "Unit not found",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const { unitId } = ctx.req.valid("param");
    const result = await getUnitUseCase(unitId, unitDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toUnitResponse(result.unwrap()) }, 200);
  },
);

unitsRouter.openapi(
  createRoute({
    method: "post",
    path: "/",
    operationId: "postUnits",
    tags: ["Units"],
    summary: "Create a unit",
    request: {
      body: {
        required: true,
        content: { "application/json": { schema: CreateUnitRequest } },
      },
    },
    responses: {
      201: {
        description: "Unit created",
        content: { "application/json": { schema: z.object({ data: UnitResponse }) } },
      },
      400: {
        description: "Invalid request body",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "Unit name or symbol already exists",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const result = await createUnitUseCase(ctx.req.valid("json"), unitDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toUnitResponse(result.unwrap()) }, 201);
  },
);

function toUnitResponse(unit: Unit) {
  return {
    ...unit,
    createdAt: unit.createdAt.toISOString(),
    updatedAt: unit.updatedAt.toISOString(),
  };
}

function unitDeps(db: Executor) {
  return { unitRepo: new DrizzleUnitRepo(db) };
}
