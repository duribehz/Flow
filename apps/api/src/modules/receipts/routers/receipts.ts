import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { Context } from "hono";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorSchema } from "@/shared/contracts.js";
import { errorResponse } from "@/shared/errors.js";
import type { State } from "@/shared/state.js";
import type { BranchViewer } from "../../branches/entities/branch.js";
import { DrizzleReceiptRepo } from "../repositories/receipt-repo.js";
import { completeReceiptUseCase } from "../usecases/complete-receipt.js";
import { CreateReceiptRequest, createReceiptUseCase } from "../usecases/create-receipt.js";
import { getReceiptUseCase } from "../usecases/get-receipt.js";
import {
  ListReceivableOrdersQuery,
  listReceivableOrdersUseCase,
  ReceivableOrderResponse,
  toReceivableOrderResponse,
} from "../usecases/list-receivable-orders.js";
import { ListReceiptsQuery, listReceiptsUseCase } from "../usecases/list-receipts.js";
import { ReceiptResponse, toReceiptResponse } from "../usecases/receipt-response.js";
import {
  UpdateReceiptItemRequest,
  updateReceiptItemUseCase,
} from "../usecases/update-receipt-item.js";
import {
  UpdateReceiptNotesRequest,
  updateReceiptNotesUseCase,
} from "../usecases/update-receipt-notes.js";

export const receiptsRouter = new OpenAPIHono<State>({
  defaultHook: (result, context) => {
    if (!result.success) {
      return context.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

const errorDoc = (description: string) => ({
  description,
  content: { "application/json": { schema: errorSchema } },
});

const errors = {
  400: errorDoc("Invalid receipt data"),
  403: errorDoc("The receipt or order belongs to another branch"),
  404: errorDoc("Receipt, order or item not found"),
  409: errorDoc("Receipt, order or inventory day state conflict"),
} as const;

const ReceiptIdParams = z.object({
  receiptId: z.uuid().openapi({ param: { name: "receiptId", in: "path" } }),
});

const ReceiptItemParams = ReceiptIdParams.extend({
  itemId: z.uuid().openapi({ param: { name: "itemId", in: "path" } }),
});

const receiptBody = { "application/json": { schema: z.object({ data: ReceiptResponse }) } };

receiptsRouter.openapi(
  createRoute({
    method: "get",
    path: "/receipts",
    operationId: "getReceipts",
    tags: ["Receipts"],
    summary: "List receipts",
    request: { query: ListReceiptsQuery },
    responses: {
      200: {
        description: "Receipts",
        content: { "application/json": { schema: z.object({ data: z.array(ReceiptResponse) }) } },
      },
      400: errors[400],
    },
  }),
  async (context) => {
    const receipts = await listReceiptsUseCase(
      context.req.valid("query"),
      viewerOf(context),
      receiptDeps(context.get("db")),
    );
    return context.json({ data: receipts.map(toReceiptResponse) }, 200);
  },
);

receiptsRouter.openapi(
  createRoute({
    method: "get",
    path: "/receivable-orders",
    operationId: "getReceivableOrders",
    tags: ["Receipts"],
    summary: "List submitted orders waiting to be received",
    request: { query: ListReceivableOrdersQuery },
    responses: {
      200: {
        description: "Orders waiting for their receipt",
        content: {
          "application/json": { schema: z.object({ data: z.array(ReceivableOrderResponse) }) },
        },
      },
      400: errors[400],
    },
  }),
  async (context) => {
    const orders = await listReceivableOrdersUseCase(
      context.req.valid("query"),
      viewerOf(context),
      receiptDeps(context.get("db")),
    );
    return context.json({ data: orders.map(toReceivableOrderResponse) }, 200);
  },
);

receiptsRouter.openapi(
  createRoute({
    method: "post",
    path: "/replenishments/{replenishmentId}/receipts",
    operationId: "postReplenishmentsReplenishmentIdReceipts",
    tags: ["Receipts"],
    summary: "Start receiving a submitted order",
    request: {
      params: z.object({
        replenishmentId: z.uuid().openapi({ param: { name: "replenishmentId", in: "path" } }),
      }),
      body: { required: true, content: { "application/json": { schema: CreateReceiptRequest } } },
    },
    responses: {
      201: { description: "Receipt started", content: receiptBody },
      400: errors[400],
      403: errors[403],
      404: errors[404],
      409: errors[409],
    },
  }),
  async (context) => {
    const result = await createReceiptUseCase(
      context.req.valid("param").replenishmentId,
      context.get("userId"),
      context.req.valid("json"),
      viewerOf(context),
      receiptDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toReceiptResponse(result.unwrap()) }, 201);
  },
);

receiptsRouter.openapi(
  createRoute({
    method: "get",
    path: "/receipts/{receiptId}",
    operationId: "getReceiptsReceiptId",
    tags: ["Receipts"],
    summary: "Get receipt detail",
    request: { params: ReceiptIdParams },
    responses: {
      200: { description: "Receipt", content: receiptBody },
      400: errors[400],
      403: errors[403],
      404: errors[404],
    },
  }),
  async (context) => {
    const result = await getReceiptUseCase(
      context.req.valid("param").receiptId,
      viewerOf(context),
      receiptDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toReceiptResponse(result.unwrap()) }, 200);
  },
);

receiptsRouter.openapi(
  createRoute({
    method: "patch",
    path: "/receipts/{receiptId}",
    operationId: "patchReceiptsReceiptId",
    tags: ["Receipts"],
    summary: "Update receipt notes",
    request: {
      params: ReceiptIdParams,
      body: {
        required: true,
        content: { "application/json": { schema: UpdateReceiptNotesRequest } },
      },
    },
    responses: {
      200: { description: "Receipt updated", content: receiptBody },
      400: errors[400],
      403: errors[403],
      404: errors[404],
      409: errors[409],
    },
  }),
  async (context) => {
    const result = await updateReceiptNotesUseCase(
      context.req.valid("param").receiptId,
      context.req.valid("json").notes,
      viewerOf(context),
      receiptDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toReceiptResponse(result.unwrap()) }, 200);
  },
);

receiptsRouter.openapi(
  createRoute({
    method: "patch",
    path: "/receipts/{receiptId}/items/{itemId}",
    operationId: "patchReceiptsReceiptIdItemsItemId",
    tags: ["Receipts"],
    summary: "Record received quantity and condition",
    request: {
      params: ReceiptItemParams,
      body: {
        required: true,
        content: { "application/json": { schema: UpdateReceiptItemRequest } },
      },
    },
    responses: {
      200: { description: "Receipt item updated", content: receiptBody },
      400: errors[400],
      403: errors[403],
      404: errors[404],
      409: errors[409],
    },
  }),
  async (context) => {
    const { receiptId, itemId } = context.req.valid("param");
    const result = await updateReceiptItemUseCase(
      receiptId,
      itemId,
      context.req.valid("json"),
      viewerOf(context),
      receiptDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toReceiptResponse(result.unwrap()) }, 200);
  },
);

receiptsRouter.openapi(
  createRoute({
    method: "post",
    path: "/receipts/{receiptId}/complete",
    operationId: "postReceiptsReceiptIdComplete",
    tags: ["Receipts"],
    summary: "Complete a receipt and post accepted quantities to inventory",
    request: { params: ReceiptIdParams },
    responses: {
      200: { description: "Receipt completed", content: receiptBody },
      400: errors[400],
      403: errors[403],
      404: errors[404],
      409: errors[409],
    },
  }),
  async (context) => {
    const result = await completeReceiptUseCase(
      context.req.valid("param").receiptId,
      viewerOf(context),
      receiptDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toReceiptResponse(result.unwrap()) }, 200);
  },
);

function viewerOf(context: Context<State>): BranchViewer {
  return { role: context.get("userRole"), branchId: context.get("branchId") };
}

function receiptDeps(db: Executor) {
  return { receiptRepo: new DrizzleReceiptRepo(db) };
}
