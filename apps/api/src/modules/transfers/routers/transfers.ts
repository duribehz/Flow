import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { Context } from "hono";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import type { BranchViewer } from "../../branches/entities/branch.js";
import { DrizzleTransferRepo } from "../repositories/transfer-repo.js";
import { AcceptTransferRequest, acceptTransferUseCase } from "../usecases/accept-transfer.js";
import { cancelTransferUseCase } from "../usecases/cancel-transfer.js";
import { getTransferUseCase } from "../usecases/get-transfer.js";
import {
  ListTransfersQuery,
  listTransferBranchOptionsUseCase,
  listTransfersUseCase,
} from "../usecases/list-transfers.js";
import { CreateTransferRequest, sendTransferUseCase } from "../usecases/send-transfer.js";
import {
  toTransferResponse,
  TransferBranchOptionResponse,
  TransferResponse,
} from "../usecases/transfer-response.js";

export const transfersRouter = new OpenAPIHono<State>({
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
  400: errorDoc("Invalid transfer data"),
  403: errorDoc("Branch access denied"),
  404: errorDoc("Branch, article or transfer not found"),
  409: errorDoc("Transfer or inventory-day state conflict"),
} as const;

const TransferIdParams = z.object({
  transferId: z.uuid().openapi({ param: { name: "transferId", in: "path" } }),
});

const transferBody = { "application/json": { schema: z.object({ data: TransferResponse }) } };

transfersRouter.openapi(
  createRoute({
    method: "get",
    path: "/branches",
    operationId: "getTransferBranches",
    tags: ["Transfers"],
    summary: "List branches available for transfer destinations",
    responses: {
      200: {
        description: "Branch choices",
        content: {
          "application/json": {
            schema: z.object({ data: z.array(TransferBranchOptionResponse) }),
          },
        },
      },
    },
  }),
  async (context) => {
    const branches = await listTransferBranchOptionsUseCase(transferDeps(context.get("db")));
    return context.json({ data: branches }, 200);
  },
);

transfersRouter.openapi(
  createRoute({
    method: "get",
    path: "/",
    operationId: "getTransfers",
    tags: ["Transfers"],
    summary: "List sent or received branch transfers",
    request: { query: ListTransfersQuery },
    responses: {
      200: {
        description: "Branch transfers",
        content: { "application/json": { schema: z.object({ data: z.array(TransferResponse) }) } },
      },
      400: errors[400],
    },
  }),
  async (context) => {
    const transfers = await listTransfersUseCase(
      context.req.valid("query"),
      viewerOf(context),
      transferDeps(context.get("db")),
    );
    return context.json({ data: transfers.map(toTransferResponse) }, 200);
  },
);

transfersRouter.openapi(
  createRoute({
    method: "post",
    path: "/",
    operationId: "postTransfers",
    tags: ["Transfers"],
    summary: "Send a transfer to another branch",
    request: {
      body: { required: true, content: { "application/json": { schema: CreateTransferRequest } } },
    },
    responses: {
      201: { description: "Transfer sent", content: transferBody },
      400: errors[400],
      403: errors[403],
      404: errors[404],
      409: errors[409],
    },
  }),
  async (context) => {
    const result = await sendTransferUseCase(
      context.get("userId"),
      context.req.valid("json"),
      viewerOf(context),
      transferDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toTransferResponse(result.unwrap()) }, 201);
  },
);

transfersRouter.openapi(
  createRoute({
    method: "get",
    path: "/{transferId}",
    operationId: "getTransfersTransferId",
    tags: ["Transfers"],
    summary: "Get a transfer detail",
    request: { params: TransferIdParams },
    responses: {
      200: { description: "Transfer detail", content: transferBody },
      400: errors[400],
      404: errors[404],
    },
  }),
  async (context) => {
    const result = await getTransferUseCase(
      context.req.valid("param").transferId,
      viewerOf(context),
      transferDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toTransferResponse(result.unwrap()) }, 200);
  },
);

transfersRouter.openapi(
  createRoute({
    method: "post",
    path: "/{transferId}/accept",
    operationId: "postTransfersTransferIdAccept",
    tags: ["Transfers"],
    summary: "Accept a transfer at the destination branch",
    request: {
      params: TransferIdParams,
      body: { required: true, content: { "application/json": { schema: AcceptTransferRequest } } },
    },
    responses: {
      200: { description: "Transfer accepted", content: transferBody },
      400: errors[400],
      403: errors[403],
      404: errors[404],
      409: errors[409],
    },
  }),
  async (context) => {
    const result = await acceptTransferUseCase(
      context.req.valid("param").transferId,
      context.get("userId"),
      context.req.valid("json"),
      viewerOf(context),
      transferDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toTransferResponse(result.unwrap()) }, 200);
  },
);

transfersRouter.openapi(
  createRoute({
    method: "post",
    path: "/{transferId}/cancel",
    operationId: "postTransfersTransferIdCancel",
    tags: ["Transfers"],
    summary: "Cancel a pending transfer and return its stock to the origin branch",
    request: { params: TransferIdParams },
    responses: {
      200: { description: "Transfer cancelled", content: transferBody },
      400: errors[400],
      403: errors[403],
      404: errors[404],
      409: errors[409],
    },
  }),
  async (context) => {
    const result = await cancelTransferUseCase(
      context.req.valid("param").transferId,
      context.get("userId"),
      viewerOf(context),
      transferDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toTransferResponse(result.unwrap()) }, 200);
  },
);

function viewerOf(context: Context<State>): BranchViewer {
  return { role: context.get("userRole"), branchId: context.get("branchId") };
}

function transferDeps(db: Executor) {
  return { transferRepo: new DrizzleTransferRepo(db) };
}
