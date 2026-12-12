import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import type { Executor } from "@/infrastructure/database/client.js";
import { configureOpenApi } from "@/infrastructure/http/openapi.js";
import type { State } from "@/infrastructure/http/state.js";
import type { BranchViewer } from "../../branches/entities/branch.js";
import { InventoryDayClosedError } from "../../inventory/entities/inventory-day.js";
import type { Transfer } from "../entities/transfer.js";
import type {
  AcceptError,
  CancelError,
  NewTransfer,
  SendError,
  TransferFilters,
  TransferRepo,
} from "../interfaces/transfer-repo.js";

const senderId = "00000000-0000-4000-8000-000000000001";
const sourceBranchId = "10000000-0000-4000-8000-000000000001";
const destinationBranchId = "10000000-0000-4000-8000-000000000002";
const transferId = "20000000-0000-4000-8000-000000000001";
const now = new Date("2026-11-14T12:00:00.000Z");

const transfer: Transfer = {
  id: transferId,
  transferNumber: "7E8F9A0B",
  fromBranch: { id: sourceBranchId, name: "Centro" },
  toBranch: { id: destinationBranchId, name: "Norte" },
  sentBusinessDate: "2026-11-14",
  status: "pending",
  sentBy: { id: senderId, userName: "manager" },
  acceptedBy: null,
  acceptedInventoryDayId: null,
  sentAt: now,
  acceptedAt: null,
  createdAt: now,
  items: [
    {
      id: "30000000-0000-4000-8000-000000000001",
      supply: {
        id: "40000000-0000-4000-8000-000000000001",
        sku: "TOM-1",
        name: "Jitomate",
        unit: { symbol: "kg" },
      },
      quantity: 250,
    },
  ],
};

const accepted: Transfer = {
  ...transfer,
  status: "accepted",
  acceptedBy: { id: senderId, userName: "manager" },
  acceptedInventoryDayId: "50000000-0000-4000-8000-000000000001",
  acceptedAt: now,
};

// Only the Drizzle repo is replaced: the routes run the real use cases and entity rules.
const transferRepo = {
  findBranchOptions: mock(async () => [
    { id: sourceBranchId, name: "Centro" },
    { id: destinationBranchId, name: "Norte" },
  ]),
  findAll: mock(async (_filters: TransferFilters) => [transfer]),
  findById: mock(async (id: string) => (id === transferId ? transfer : undefined)),
  send: mock(
    async (
      _senderId: string,
      _transfer: NewTransfer,
      _viewer: BranchViewer,
    ): Promise<Result<Transfer, SendError>> => Ok(transfer),
  ),
  accept: mock(
    async (
      _id: string,
      _actorId: string,
      _businessDate: string,
      _viewer: BranchViewer,
    ): Promise<Result<Transfer, AcceptError>> => Ok(accepted),
  ),
  cancel: mock(
    async (
      _id: string,
      _actorId: string,
      _viewer: BranchViewer,
    ): Promise<Result<Transfer, CancelError>> => Ok({ ...transfer, status: "cancelled" }),
  ),
} satisfies TransferRepo;

mock.module("../repositories/transfer-repo.js", () => ({
  DrizzleTransferRepo: function () {
    return transferRepo;
  },
}));

const { transfersRouter } = await import("../routers/transfers.js");

function createTestApp(branchId = sourceBranchId) {
  const app = new OpenAPIHono<State>();
  app.use("*", async (context, next) => {
    context.set("db", {} as Executor);
    context.set("userId", senderId);
    context.set("userRole", "manager");
    context.set("branchId", branchId);
    await next();
  });
  app.route("/v1/transfers", transfersRouter);
  configureOpenApi(app);
  return app;
}

const json = (method: string, body: unknown) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

beforeEach(() => {
  for (const fn of Object.values(transferRepo)) fn.mockClear();
});

describe("transfer routes", () => {
  test("lists transfer branch choices and the manager's outgoing transfers", async () => {
    const app = createTestApp();
    const branches = await app.request("/v1/transfers/branches");
    const outgoing = await app.request("/v1/transfers?direction=sent&status=pending");

    expect(branches.status).toBe(200);
    expect((await branches.json()).data).toHaveLength(2);
    expect(outgoing.status).toBe(200);
    expect(transferRepo.findAll).toHaveBeenLastCalledWith({
      direction: "sent",
      status: "pending",
      branchId: sourceBranchId,
    });
  });

  test("sends transfer lines from the manager's own branch", async () => {
    const items = [{ supplyId: transfer.items[0]!.supply.id, quantity: 250 }];
    const response = await createTestApp().request(
      "/v1/transfers",
      json("POST", { toBranchId: destinationBranchId, businessDate: "2026-11-14", items }),
    );

    expect(response.status).toBe(201);
    expect((await response.json()).data).toMatchObject({ status: "pending" });
    expect(transferRepo.send).toHaveBeenLastCalledWith(
      senderId,
      { toBranchId: destinationBranchId, businessDate: "2026-11-14", items },
      { role: "manager", branchId: sourceBranchId },
    );
  });

  test("rejects a transfer to the same branch and repeated articles", async () => {
    const app = createTestApp();
    const item = { supplyId: transfer.items[0]!.supply.id, quantity: 250 };
    const sameBranch = await app.request(
      "/v1/transfers",
      json("POST", {
        fromBranchId: sourceBranchId,
        toBranchId: sourceBranchId,
        businessDate: "2026-11-14",
        items: [item],
      }),
    );
    const repeated = await app.request(
      "/v1/transfers",
      json("POST", {
        toBranchId: destinationBranchId,
        businessDate: "2026-11-14",
        items: [item, item],
      }),
    );

    expect(sameBranch.status).toBe(400);
    expect(repeated.status).toBe(400);
    expect(transferRepo.send).not.toHaveBeenCalled();
  });

  test("accepts a pending incoming transfer", async () => {
    const response = await createTestApp(destinationBranchId).request(
      `/v1/transfers/${transferId}/accept`,
      json("POST", { businessDate: "2026-11-14" }),
    );

    expect(response.status).toBe(200);
    expect((await response.json()).data).toMatchObject({ status: "accepted" });
    expect(transferRepo.accept).toHaveBeenLastCalledWith(transferId, senderId, "2026-11-14", {
      role: "manager",
      branchId: destinationBranchId,
    });
  });

  test("reports a closed destination day", async () => {
    transferRepo.accept.mockImplementationOnce(async () =>
      Err(new InventoryDayClosedError("Destination inventory day is closed")),
    );
    const response = await createTestApp(destinationBranchId).request(
      `/v1/transfers/${transferId}/accept`,
      json("POST", { businessDate: "2026-11-14" }),
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: { code: "INVENTORY_DAY_CLOSED", message: "Destination inventory day is closed" },
    });
  });

  test("hides transfers between other branches as not found", async () => {
    const own = await createTestApp().request(`/v1/transfers/${transferId}`);
    const foreign = await createTestApp("10000000-0000-4000-8000-000000000003").request(
      `/v1/transfers/${transferId}`,
    );
    const missing = await createTestApp().request(
      "/v1/transfers/20000000-0000-4000-8000-000000000099",
    );

    expect(own.status).toBe(200);
    expect(foreign.status).toBe(404);
    expect(await foreign.json()).toEqual({
      error: { code: "BRANCH_ACCESS_DENIED", message: "Transfer not found" },
    });
    expect(missing.status).toBe(404);
    expect((await missing.json()).error.code).toBe("TRANSFER_NOT_FOUND");
  });

  test("cancels a pending transfer", async () => {
    const response = await createTestApp().request(`/v1/transfers/${transferId}/cancel`, {
      method: "POST",
    });

    expect(response.status).toBe(200);
    expect((await response.json()).data.status).toBe("cancelled");
  });
});
