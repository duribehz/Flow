import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import type { Context } from "hono";
import { createSelectSchema } from "drizzle-zod";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import type { BranchViewer } from "../entities/branch.js";
import { DrizzleBranchRepo } from "../repositories/branch-repo.js";
import { branches } from "../schema/branches.js";
import { CreateBranchRequest, createBranchUseCase } from "../usecases/create-branch.js";
import { getBranchUseCase } from "../usecases/get-branch.js";
import { getBranchesUseCase } from "../usecases/get-branches.js";

const BranchResponse = createSelectSchema(branches).openapi("Branch");

const BranchIdParams = z.object({
  branchId: z.uuid().openapi({ param: { name: "branchId", in: "path" } }),
});

export const branchesRouter = new OpenAPIHono<State>({
  defaultHook: (result, ctx) => {
    if (!result.success) {
      return ctx.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

branchesRouter.openapi(
  createRoute({
    method: "get",
    path: "/",
    operationId: "getBranches",
    tags: ["Branches"],
    summary: "Get branches",
    responses: {
      200: {
        description: "List of branches",
        content: {
          "application/json": {
            schema: z.object({ data: z.array(BranchResponse) }),
          },
        },
      },
      404: {
        description: "The manager's branch no longer exists",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const result = await getBranchesUseCase(viewerOf(ctx), branchDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: result.unwrap() }, 200);
  },
);

branchesRouter.openapi(
  createRoute({
    method: "post",
    path: "/",
    operationId: "postBranches",
    tags: ["Branches"],
    summary: "Create a branch",
    request: {
      body: {
        required: true,
        content: { "application/json": { schema: CreateBranchRequest } },
      },
    },
    responses: {
      201: {
        description: "Branch created",
        content: { "application/json": { schema: z.object({ data: BranchResponse }) } },
      },
      400: {
        description: "Invalid request body",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const result = await createBranchUseCase(ctx.req.valid("json"), branchDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: result.unwrap() }, 201);
  },
);

branchesRouter.openapi(
  createRoute({
    method: "get",
    path: "/{branchId}",
    operationId: "getBranchesBranchId",
    tags: ["Branches"],
    summary: "Get a branch by ID",
    request: { params: BranchIdParams },
    responses: {
      200: {
        description: "Branch",
        content: { "application/json": { schema: z.object({ data: BranchResponse }) } },
      },
      400: {
        description: "Invalid branch ID",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "Branch not found",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const { branchId } = ctx.req.valid("param");
    const result = await getBranchUseCase(branchId, viewerOf(ctx), branchDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: result.unwrap() }, 200);
  },
);

function viewerOf(ctx: Context<State>): BranchViewer {
  return { role: ctx.get("userRole"), branchId: ctx.get("branchId") };
}

function branchDeps(db: Executor) {
  return { branchRepo: new DrizzleBranchRepo(db) };
}
