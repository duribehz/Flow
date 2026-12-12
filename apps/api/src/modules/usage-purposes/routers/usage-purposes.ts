import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import { DrizzleUsagePurposeRepo } from "../repositories/usage-purpose-repo.js";
import {
  CreateUsagePurposeRequest,
  createUsagePurposeUseCase,
} from "../usecases/create-usage-purpose.js";
import {
  EditUsagePurposeRequest,
  editUsagePurposeUseCase,
} from "../usecases/edit-usage-purpose.js";
import { getUsagePurposeUseCase } from "../usecases/get-usage-purpose.js";
import { GetUsagePurposesQuery, getUsagePurposesUseCase } from "../usecases/get-usage-purposes.js";
import {
  toUsagePurposeResponse,
  UsagePurposeResponse,
} from "../usecases/usage-purpose-response.js";

const UsagePurposeIdParams = z.object({
  usagePurposeId: z.uuid().openapi({ param: { name: "usagePurposeId", in: "path" } }),
});

export const usagePurposesRouter = new OpenAPIHono<State>({
  defaultHook: (result, ctx) => {
    if (!result.success) {
      return ctx.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

usagePurposesRouter.openapi(
  createRoute({
    method: "get",
    path: "/",
    operationId: "getUsagePurposes",
    tags: ["Usage Purposes"],
    summary: "List usage purposes",
    request: { query: GetUsagePurposesQuery },
    responses: {
      200: {
        description: "Usage purposes",
        content: {
          "application/json": { schema: z.object({ data: z.array(UsagePurposeResponse) }) },
        },
      },
      400: {
        description: "Invalid query",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const usagePurposes = await getUsagePurposesUseCase(
      ctx.req.valid("query"),
      usagePurposeDeps(ctx.get("db")),
    );
    return ctx.json({ data: usagePurposes.map(toUsagePurposeResponse) }, 200);
  },
);

usagePurposesRouter.openapi(
  createRoute({
    method: "get",
    path: "/{usagePurposeId}",
    operationId: "getUsagePurposesUsagePurposeId",
    tags: ["Usage Purposes"],
    summary: "Get a usage purpose",
    request: { params: UsagePurposeIdParams },
    responses: {
      200: {
        description: "Usage purpose",
        content: { "application/json": { schema: z.object({ data: UsagePurposeResponse }) } },
      },
      400: {
        description: "Invalid usage purpose ID",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "Usage purpose not found",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const { usagePurposeId } = ctx.req.valid("param");
    const result = await getUsagePurposeUseCase(usagePurposeId, usagePurposeDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toUsagePurposeResponse(result.unwrap()) }, 200);
  },
);

usagePurposesRouter.openapi(
  createRoute({
    method: "post",
    path: "/",
    operationId: "postUsagePurposes",
    tags: ["Usage Purposes"],
    summary: "Create a usage purpose",
    request: {
      body: {
        required: true,
        content: { "application/json": { schema: CreateUsagePurposeRequest } },
      },
    },
    responses: {
      201: {
        description: "Usage purpose created",
        content: { "application/json": { schema: z.object({ data: UsagePurposeResponse }) } },
      },
      400: {
        description: "Invalid request body",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "Usage purpose name already exists",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const result = await createUsagePurposeUseCase(
      ctx.req.valid("json"),
      usagePurposeDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toUsagePurposeResponse(result.unwrap()) }, 201);
  },
);

usagePurposesRouter.openapi(
  createRoute({
    method: "patch",
    path: "/{usagePurposeId}",
    operationId: "patchUsagePurposesUsagePurposeId",
    tags: ["Usage Purposes"],
    summary: "Edit a usage purpose",
    request: {
      params: UsagePurposeIdParams,
      body: {
        required: true,
        content: { "application/json": { schema: EditUsagePurposeRequest } },
      },
    },
    responses: {
      200: {
        description: "Usage purpose edited",
        content: { "application/json": { schema: z.object({ data: UsagePurposeResponse }) } },
      },
      400: {
        description: "Invalid usage purpose ID or request body",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "Usage purpose not found",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "Usage purpose name already exists",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const { usagePurposeId } = ctx.req.valid("param");
    const result = await editUsagePurposeUseCase(
      usagePurposeId,
      ctx.req.valid("json"),
      usagePurposeDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toUsagePurposeResponse(result.unwrap()) }, 200);
  },
);

function usagePurposeDeps(db: Executor) {
  return { usagePurposeRepo: new DrizzleUsagePurposeRepo(db) };
}
