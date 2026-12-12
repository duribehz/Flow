import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import { DrizzleReplenishmentRepo } from "../repositories/replenishment-repo.js";
import {
  AddReplenishmentItemRequest,
  addReplenishmentItemUseCase,
} from "../usecases/add-replenishment-item.js";
import {
  AdjustReplenishmentItemTotalRequest,
  adjustReplenishmentItemTotalUseCase,
} from "../usecases/adjust-replenishment-item-total.js";
import { deleteReplenishmentItemUseCase } from "../usecases/delete-replenishment-item.js";
import { getReplenishmentUseCase } from "../usecases/get-replenishment.js";
import {
  listDraftReplenishmentsUseCase,
  listSubmittedReplenishmentsUseCase,
} from "../usecases/list-replenishments.js";
import {
  DraftReplenishmentResponse,
  ReplenishmentResponse,
  SubmittedReplenishmentResponse,
  toDraftReplenishmentResponse,
  toReplenishmentResponse,
  toSubmittedReplenishmentResponse,
} from "../usecases/replenishment-response.js";
import {
  SubmitReplenishmentRequest,
  submitReplenishmentUseCase,
} from "../usecases/submit-replenishment.js";
import {
  UpdateReplenishmentItemRequest,
  updateReplenishmentItemUseCase,
} from "../usecases/update-replenishment-item.js";
import {
  UpdateReplenishmentNotesRequest,
  updateReplenishmentNotesUseCase,
} from "../usecases/update-replenishment-notes.js";

export const replenishmentsRouter = new OpenAPIHono<State>({
  defaultHook: (result, context) => {
    if (!result.success) {
      return context.json(
        { error: { code: "VALIDATION_ERROR", message: "Invalid request parameters" } },
        400,
      );
    }
  },
});

const errorDoc = (description: string) => ({
  description,
  content: { "application/json": { schema: errorSchema } },
});

const mutationErrors = {
  400: errorDoc("Invalid replenishment data or state"),
  404: errorDoc("Replenishment, item, supply or usage purpose not found"),
  409: errorDoc("Replenishment is no longer a draft"),
} as const;

const ReplenishmentIdParams = z.object({
  replenishmentId: z.uuid().openapi({ param: { name: "replenishmentId", in: "path" } }),
});

const ReplenishmentItemParams = ReplenishmentIdParams.extend({
  itemId: z.uuid().openapi({ param: { name: "itemId", in: "path" } }),
});

const detailBody = { "application/json": { schema: z.object({ data: ReplenishmentResponse }) } };

replenishmentsRouter.openapi(
  createRoute({
    method: "get",
    path: "/drafts",
    operationId: "getDraftReplenishments",
    tags: ["Replenishments"],
    summary: "List draft replenishment requests",
    responses: {
      200: {
        description: "Draft replenishment requests",
        content: {
          "application/json": {
            schema: z.object({ data: z.array(DraftReplenishmentResponse) }),
          },
        },
      },
    },
  }),
  async (context) => {
    const requests = await listDraftReplenishmentsUseCase(replenishmentDeps(context.get("db")));
    return context.json({ data: requests.map(toDraftReplenishmentResponse) }, 200);
  },
);

replenishmentsRouter.openapi(
  createRoute({
    method: "get",
    path: "/",
    operationId: "getReplenishments",
    tags: ["Replenishments"],
    summary: "List submitted replenishment requests",
    responses: {
      200: {
        description: "Submitted replenishment requests",
        content: {
          "application/json": {
            schema: z.object({ data: z.array(SubmittedReplenishmentResponse) }),
          },
        },
      },
    },
  }),
  async (context) => {
    const requests = await listSubmittedReplenishmentsUseCase(replenishmentDeps(context.get("db")));
    return context.json({ data: requests.map(toSubmittedReplenishmentResponse) }, 200);
  },
);

replenishmentsRouter.openapi(
  createRoute({
    method: "get",
    path: "/{replenishmentId}",
    operationId: "getReplenishmentsReplenishmentId",
    tags: ["Replenishments"],
    summary: "Get a replenishment request",
    request: { params: ReplenishmentIdParams },
    responses: {
      200: { description: "Replenishment request detail", content: detailBody },
      400: errorDoc("Invalid replenishment request ID"),
      404: errorDoc("Replenishment request not found"),
    },
  }),
  async (context) => {
    const result = await getReplenishmentUseCase(
      context.req.valid("param").replenishmentId,
      replenishmentDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toReplenishmentResponse(result.unwrap()) }, 200);
  },
);

replenishmentsRouter.openapi(
  createRoute({
    method: "patch",
    path: "/{replenishmentId}",
    operationId: "patchReplenishmentsReplenishmentId",
    tags: ["Replenishments"],
    summary: "Update draft replenishment notes",
    request: {
      params: ReplenishmentIdParams,
      body: {
        required: true,
        content: { "application/json": { schema: UpdateReplenishmentNotesRequest } },
      },
    },
    responses: {
      200: { description: "Replenishment updated", content: detailBody },
      400: mutationErrors[400],
      404: mutationErrors[404],
      409: mutationErrors[409],
    },
  }),
  async (context) => {
    const result = await updateReplenishmentNotesUseCase(
      context.req.valid("param").replenishmentId,
      context.req.valid("json").notes,
      replenishmentDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toReplenishmentResponse(result.unwrap()) }, 200);
  },
);

replenishmentsRouter.openapi(
  createRoute({
    method: "post",
    path: "/{replenishmentId}/items",
    operationId: "postReplenishmentsReplenishmentIdItems",
    tags: ["Replenishments"],
    summary: "Add a line to a draft replenishment",
    request: {
      params: ReplenishmentIdParams,
      body: {
        required: true,
        content: { "application/json": { schema: AddReplenishmentItemRequest } },
      },
    },
    responses: {
      200: { description: "Replenishment line added", content: detailBody },
      400: mutationErrors[400],
      404: mutationErrors[404],
      409: mutationErrors[409],
    },
  }),
  async (context) => {
    const result = await addReplenishmentItemUseCase(
      context.req.valid("param").replenishmentId,
      context.req.valid("json"),
      replenishmentDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toReplenishmentResponse(result.unwrap()) }, 200);
  },
);

replenishmentsRouter.openapi(
  createRoute({
    method: "patch",
    path: "/{replenishmentId}/items/{itemId}",
    operationId: "patchReplenishmentsReplenishmentIdItemsItemId",
    tags: ["Replenishments"],
    summary: "Update a draft replenishment line",
    request: {
      params: ReplenishmentItemParams,
      body: {
        required: true,
        content: { "application/json": { schema: UpdateReplenishmentItemRequest } },
      },
    },
    responses: {
      200: { description: "Replenishment line updated", content: detailBody },
      400: mutationErrors[400],
      404: mutationErrors[404],
      409: mutationErrors[409],
    },
  }),
  async (context) => {
    const { replenishmentId, itemId } = context.req.valid("param");
    const result = await updateReplenishmentItemUseCase(
      replenishmentId,
      itemId,
      context.req.valid("json"),
      replenishmentDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toReplenishmentResponse(result.unwrap()) }, 200);
  },
);

replenishmentsRouter.openapi(
  createRoute({
    method: "patch",
    path: "/{replenishmentId}/items/{itemId}/line-total",
    operationId: "patchReplenishmentsReplenishmentIdItemsItemIdLineTotal",
    tags: ["Replenishments"],
    summary: "Correct a line subtotal of a sent or received replenishment",
    request: {
      params: ReplenishmentItemParams,
      body: {
        required: true,
        content: { "application/json": { schema: AdjustReplenishmentItemTotalRequest } },
      },
    },
    responses: {
      200: { description: "Line subtotal corrected", content: detailBody },
      400: mutationErrors[400],
      404: mutationErrors[404],
      409: mutationErrors[409],
    },
  }),
  async (context) => {
    const { replenishmentId, itemId } = context.req.valid("param");
    const result = await adjustReplenishmentItemTotalUseCase(
      replenishmentId,
      itemId,
      context.req.valid("json").lineTotal,
      replenishmentDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toReplenishmentResponse(result.unwrap()) }, 200);
  },
);

replenishmentsRouter.openapi(
  createRoute({
    method: "delete",
    path: "/{replenishmentId}/items/{itemId}",
    operationId: "deleteReplenishmentsReplenishmentIdItemsItemId",
    tags: ["Replenishments"],
    summary: "Remove a line from a draft replenishment",
    request: { params: ReplenishmentItemParams },
    responses: {
      200: { description: "Replenishment line removed", content: detailBody },
      400: mutationErrors[400],
      404: mutationErrors[404],
      409: mutationErrors[409],
    },
  }),
  async (context) => {
    const { replenishmentId, itemId } = context.req.valid("param");
    const result = await deleteReplenishmentItemUseCase(
      replenishmentId,
      itemId,
      replenishmentDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toReplenishmentResponse(result.unwrap()) }, 200);
  },
);

replenishmentsRouter.openapi(
  createRoute({
    method: "post",
    path: "/{replenishmentId}/submit",
    operationId: "postReplenishmentsReplenishmentIdSubmit",
    tags: ["Replenishments"],
    summary: "Submit a replenishment request and start its receipt",
    request: {
      params: ReplenishmentIdParams,
      body: {
        required: true,
        content: { "application/json": { schema: SubmitReplenishmentRequest } },
      },
    },
    responses: {
      200: { description: "Replenishment submitted", content: detailBody },
      400: mutationErrors[400],
      404: mutationErrors[404],
      409: mutationErrors[409],
    },
  }),
  async (context) => {
    const result = await submitReplenishmentUseCase(
      context.req.valid("param").replenishmentId,
      context.get("userId"),
      context.req.valid("json"),
      replenishmentDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toReplenishmentResponse(result.unwrap()) }, 200);
  },
);

function replenishmentDeps(db: Executor) {
  return { replenishmentRepo: new DrizzleReplenishmentRepo(db) };
}
