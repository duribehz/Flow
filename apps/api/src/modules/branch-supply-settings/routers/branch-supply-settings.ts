import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import { DrizzleBranchSupplySettingRepo } from "../repositories/branch-supply-setting-repo.js";
import {
  BranchSupplySettingResponse,
  toBranchSupplySettingResponse,
} from "../usecases/branch-supply-setting-response.js";
import { getBranchSupplySettingUseCase } from "../usecases/get-branch-supply-setting.js";
import { listBranchSupplySettingsUseCase } from "../usecases/list-branch-supply-settings.js";
import {
  UpsertBranchSupplySettingRequest,
  upsertBranchSupplySettingUseCase,
} from "../usecases/upsert-branch-supply-setting.js";

const BranchParams = z.object({
  branchId: z.uuid().openapi({ param: { name: "branchId", in: "path" } }),
});

const BranchSupplyParams = BranchParams.extend({
  supplyId: z.uuid().openapi({ param: { name: "supplyId", in: "path" } }),
});

const errors = {
  400: {
    description: "Invalid request",
    content: { "application/json": { schema: errorSchema } },
  },
  404: {
    description: "Branch, supply, usage purpose, or setting not found",
    content: { "application/json": { schema: errorSchema } },
  },
  409: {
    description: "Usage purpose is inactive",
    content: { "application/json": { schema: errorSchema } },
  },
} as const;

export const branchSupplySettingsRouter = new OpenAPIHono<State>({
  defaultHook: (result, ctx) => {
    if (!result.success) {
      return ctx.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

branchSupplySettingsRouter.openapi(
  createRoute({
    method: "get",
    path: "/{branchId}/supply-settings",
    operationId: "getBranchSupplySettings",
    tags: ["Branch supply settings"],
    summary: "List a branch's supply settings",
    request: { params: BranchParams },
    responses: {
      200: {
        description: "Branch supply settings",
        content: {
          "application/json": { schema: z.object({ data: z.array(BranchSupplySettingResponse) }) },
        },
      },
      400: errors[400],
    },
  }),
  async (ctx) => {
    const settings = await listBranchSupplySettingsUseCase(
      ctx.req.valid("param").branchId,
      settingDeps(ctx.get("db")),
    );
    return ctx.json({ data: settings.map(toBranchSupplySettingResponse) }, 200);
  },
);

branchSupplySettingsRouter.openapi(
  createRoute({
    method: "get",
    path: "/{branchId}/supply-settings/{supplyId}",
    operationId: "getBranchSupplySetting",
    tags: ["Branch supply settings"],
    summary: "Get a branch supply setting",
    request: { params: BranchSupplyParams },
    responses: {
      200: {
        description: "Branch supply setting",
        content: {
          "application/json": { schema: z.object({ data: BranchSupplySettingResponse }) },
        },
      },
      400: errors[400],
      404: errors[404],
    },
  }),
  async (ctx) => {
    const { branchId, supplyId } = ctx.req.valid("param");
    const result = await getBranchSupplySettingUseCase(
      branchId,
      supplyId,
      settingDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toBranchSupplySettingResponse(result.unwrap()) }, 200);
  },
);

branchSupplySettingsRouter.openapi(
  createRoute({
    method: "put",
    path: "/{branchId}/supply-settings/{supplyId}",
    operationId: "putBranchSupplySetting",
    tags: ["Branch supply settings"],
    summary: "Create or replace a branch supply setting",
    request: {
      params: BranchSupplyParams,
      body: {
        required: true,
        content: { "application/json": { schema: UpsertBranchSupplySettingRequest } },
      },
    },
    responses: {
      200: {
        description: "Branch supply setting saved",
        content: {
          "application/json": { schema: z.object({ data: BranchSupplySettingResponse }) },
        },
      },
      400: errors[400],
      404: errors[404],
      409: errors[409],
    },
  }),
  async (ctx) => {
    const { branchId, supplyId } = ctx.req.valid("param");
    const result = await upsertBranchSupplySettingUseCase(
      branchId,
      supplyId,
      ctx.req.valid("json"),
      settingDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toBranchSupplySettingResponse(result.unwrap()) }, 200);
  },
);

function settingDeps(db: Executor) {
  return { settingRepo: new DrizzleBranchSupplySettingRepo(db) };
}
