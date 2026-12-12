import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { Context } from "hono";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import type { BranchViewer } from "../../branches/entities/branch.js";
import { DrizzleInventoryRepo } from "../repositories/inventory-repo.js";
import {
  CreateInventoryCountRequest,
  createInventoryCountUseCase,
  getInventoryCountUseCase,
  ListInventoryCountsQuery,
  listInventoryCountsUseCase,
  reviewInventoryCountUseCase,
  submitInventoryCountUseCase,
  UpdateInventoryCountRequest,
  updateInventoryCountUseCase,
} from "../usecases/inventory-counts.js";
import {
  getInventoryDayUseCase,
  ListInventoryDaysQuery,
  listInventoryDaysUseCase,
  OpenInventoryDayRequest,
  openInventoryDayUseCase,
} from "../usecases/inventory-days.js";
import {
  InventoryCountDetailResponse,
  InventoryCountResponse,
  InventoryDayResponse,
  InventorySupplyResponse,
  LastReportResponse,
  toInventoryCountDetailResponse,
  toInventoryCountResponse,
  toInventoryDayResponse,
} from "../usecases/inventory-response.js";
import {
  LastReportsQuery,
  listInventorySuppliesUseCase,
  listLastReportsUseCase,
} from "../usecases/inventory-stock.js";

const errorDoc = (description: string) => ({
  description,
  content: { "application/json": { schema: errorSchema } },
});

const errors = {
  400: errorDoc("Invalid request"),
  403: errorDoc("The day or count belongs to another branch"),
  404: errorDoc("Inventory resource not found"),
  409: errorDoc("Inventory state conflict"),
} as const;

export const inventoryRouter = new OpenAPIHono<State>({
  defaultHook: (result, ctx) => {
    if (!result.success) {
      return ctx.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

const DayIdParams = z.object({
  dayId: z.uuid().openapi({ param: { name: "dayId", in: "path" } }),
});

const CountIdParams = z.object({
  countId: z.uuid().openapi({ param: { name: "countId", in: "path" } }),
});

const dayBody = { "application/json": { schema: z.object({ data: InventoryDayResponse }) } };
const countBody = {
  "application/json": { schema: z.object({ data: InventoryCountDetailResponse }) },
};

inventoryRouter.openapi(
  createRoute({
    method: "get",
    path: "/inventory/supplies",
    operationId: "getInventorySupplies",
    tags: ["Inventory"],
    summary: "List article details needed for inventory counts",
    responses: {
      200: {
        description: "Inventory article catalog",
        content: {
          "application/json": { schema: z.object({ data: z.array(InventorySupplyResponse) }) },
        },
      },
    },
  }),
  async (ctx) => {
    const supplies = await listInventorySuppliesUseCase(inventoryDeps(ctx.get("db")));
    return ctx.json({ data: supplies }, 200);
  },
);

inventoryRouter.openapi(
  createRoute({
    method: "get",
    path: "/inventory/last-reports",
    operationId: "getInventoryLastReports",
    tags: ["Inventory"],
    summary: "Last reported stock per article for a branch",
    request: { query: LastReportsQuery },
    responses: {
      200: {
        description: "Last reported stock per article",
        content: {
          "application/json": { schema: z.object({ data: z.array(LastReportResponse) }) },
        },
      },
      400: errors[400],
      403: errors[403],
    },
  }),
  async (ctx) => {
    const result = await listLastReportsUseCase(
      ctx.req.valid("query").branchId,
      viewerOf(ctx),
      inventoryDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: result.unwrap() }, 200);
  },
);

inventoryRouter.openapi(
  createRoute({
    method: "post",
    path: "/inventory-days",
    operationId: "postInventoryDays",
    tags: ["Inventory"],
    summary: "Open or get an operational day",
    request: {
      body: {
        required: true,
        content: { "application/json": { schema: OpenInventoryDayRequest } },
      },
    },
    responses: {
      200: { description: "Existing operational day returned", content: dayBody },
      201: { description: "Operational day opened", content: dayBody },
      400: errors[400],
      403: errors[403],
      404: errors[404],
      409: errors[409],
    },
  }),
  async (ctx) => {
    const result = await openInventoryDayUseCase(
      ctx.get("userId"),
      ctx.req.valid("json"),
      viewerOf(ctx),
      inventoryDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    const { day, created } = result.unwrap();
    return ctx.json({ data: toInventoryDayResponse(day) }, created ? 201 : 200);
  },
);

inventoryRouter.openapi(
  createRoute({
    method: "get",
    path: "/inventory-days",
    operationId: "getInventoryDays",
    tags: ["Inventory"],
    summary: "List inventory days",
    request: { query: ListInventoryDaysQuery },
    responses: {
      200: {
        description: "Inventory days",
        content: {
          "application/json": { schema: z.object({ data: z.array(InventoryDayResponse) }) },
        },
      },
      400: errors[400],
    },
  }),
  async (ctx) => {
    const days = await listInventoryDaysUseCase(
      ctx.req.valid("query"),
      viewerOf(ctx),
      inventoryDeps(ctx.get("db")),
    );
    return ctx.json({ data: days.map(toInventoryDayResponse) }, 200);
  },
);

inventoryRouter.openapi(
  createRoute({
    method: "get",
    path: "/inventory-days/{dayId}",
    operationId: "getInventoryDaysDayId",
    tags: ["Inventory"],
    summary: "Get an inventory day",
    request: { params: DayIdParams },
    responses: {
      200: { description: "Inventory day", content: dayBody },
      400: errors[400],
      403: errors[403],
      404: errors[404],
    },
  }),
  async (ctx) => {
    const result = await getInventoryDayUseCase(
      ctx.req.valid("param").dayId,
      viewerOf(ctx),
      inventoryDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toInventoryDayResponse(result.unwrap()) }, 200);
  },
);

inventoryRouter.openapi(
  createRoute({
    method: "post",
    path: "/inventory-counts",
    operationId: "postInventoryCounts",
    tags: ["Inventory"],
    summary: "Create a draft inventory count",
    request: {
      body: {
        required: true,
        content: { "application/json": { schema: CreateInventoryCountRequest } },
      },
    },
    responses: {
      201: { description: "Inventory count created", content: countBody },
      400: errors[400],
      403: errors[403],
      404: errors[404],
      409: errors[409],
    },
  }),
  async (ctx) => {
    const result = await createInventoryCountUseCase(
      ctx.get("userId"),
      ctx.req.valid("json"),
      viewerOf(ctx),
      inventoryDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toInventoryCountDetailResponse(result.unwrap()) }, 201);
  },
);

inventoryRouter.openapi(
  createRoute({
    method: "get",
    path: "/inventory-counts",
    operationId: "getInventoryCounts",
    tags: ["Inventory"],
    summary: "List inventory counts",
    request: { query: ListInventoryCountsQuery },
    responses: {
      200: {
        description: "Inventory counts",
        content: {
          "application/json": { schema: z.object({ data: z.array(InventoryCountResponse) }) },
        },
      },
      400: errors[400],
    },
  }),
  async (ctx) => {
    const counts = await listInventoryCountsUseCase(
      ctx.req.valid("query"),
      viewerOf(ctx),
      inventoryDeps(ctx.get("db")),
    );
    return ctx.json({ data: counts.map(toInventoryCountResponse) }, 200);
  },
);

inventoryRouter.openapi(
  createRoute({
    method: "get",
    path: "/inventory-counts/{countId}",
    operationId: "getInventoryCountsCountId",
    tags: ["Inventory"],
    summary: "Get an inventory count",
    request: { params: CountIdParams },
    responses: {
      200: { description: "Inventory count", content: countBody },
      400: errors[400],
      403: errors[403],
      404: errors[404],
    },
  }),
  async (ctx) => {
    const result = await getInventoryCountUseCase(
      ctx.req.valid("param").countId,
      viewerOf(ctx),
      inventoryDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toInventoryCountDetailResponse(result.unwrap()) }, 200);
  },
);

inventoryRouter.openapi(
  createRoute({
    method: "patch",
    path: "/inventory-counts/{countId}",
    operationId: "patchInventoryCountsCountId",
    tags: ["Inventory"],
    summary: "Update a draft inventory count",
    request: {
      params: CountIdParams,
      body: {
        required: true,
        content: { "application/json": { schema: UpdateInventoryCountRequest } },
      },
    },
    responses: {
      200: { description: "Inventory count updated", content: countBody },
      400: errors[400],
      403: errors[403],
      404: errors[404],
      409: errors[409],
    },
  }),
  async (ctx) => {
    const result = await updateInventoryCountUseCase(
      ctx.req.valid("param").countId,
      ctx.req.valid("json"),
      viewerOf(ctx),
      inventoryDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toInventoryCountDetailResponse(result.unwrap()) }, 200);
  },
);

inventoryRouter.openapi(
  createRoute({
    method: "post",
    path: "/inventory-counts/{countId}/submit",
    operationId: "postInventoryCountsCountIdSubmit",
    tags: ["Inventory"],
    summary: "Submit an inventory count and close its day",
    request: { params: CountIdParams },
    responses: {
      200: { description: "Inventory count submitted", content: countBody },
      400: errors[400],
      403: errors[403],
      404: errors[404],
      409: errors[409],
    },
  }),
  async (ctx) => {
    const result = await submitInventoryCountUseCase(
      ctx.req.valid("param").countId,
      ctx.get("userId"),
      viewerOf(ctx),
      inventoryDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toInventoryCountDetailResponse(result.unwrap()) }, 200);
  },
);

inventoryRouter.openapi(
  createRoute({
    method: "post",
    path: "/inventory-counts/{countId}/review",
    operationId: "postInventoryCountsCountIdReview",
    tags: ["Inventory"],
    summary: "Review a submitted inventory count",
    request: { params: CountIdParams },
    responses: {
      200: { description: "Inventory count reviewed", content: countBody },
      400: errors[400],
      404: errors[404],
      409: errors[409],
    },
  }),
  async (ctx) => {
    const result = await reviewInventoryCountUseCase(
      ctx.req.valid("param").countId,
      ctx.get("userId"),
      inventoryDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toInventoryCountDetailResponse(result.unwrap()) }, 200);
  },
);

function viewerOf(ctx: Context<State>): BranchViewer {
  return { role: ctx.get("userRole"), branchId: ctx.get("branchId") };
}

function inventoryDeps(db: Executor) {
  return { inventoryRepo: new DrizzleInventoryRepo(db) };
}
