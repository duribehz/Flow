import { and, asc, desc, eq, inArray, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Err, Ok, type Result } from "oxide.ts";

import type { Executor } from "@/infrastructure/database/client.js";
import { inTransactionResult } from "@/infrastructure/database/transaction.js";
import { generateShortCode } from "@/infrastructure/short-code.js";
import type { BranchViewer } from "../../branches/entities/branch.js";
import { branches } from "../../branches/schema/branches.js";
import {
  InventoryCountInProgressError,
  InventoryDayClosedError,
} from "../../inventory/entities/inventory-day.js";
import {
  inventoryCounts,
  inventoryDays,
  inventoryMovements,
} from "../../inventory/schema/inventory.js";
import { supplies } from "../../supplies/schema/supplies.js";
import { units } from "../../units/schema/units.js";
import { users } from "../../users/schema/users.js";
import {
  checkCanAccept,
  checkCanCancel,
  sourceBranchFor,
  SupplyNotAvailableError,
  TransferBranchNotFoundError,
  TransferNotFoundError,
  TransferNotPendingAcceptanceError,
  TransferNotPendingError,
  type Transfer,
} from "../entities/transfer.js";
import type {
  AcceptError,
  CancelError,
  NewTransfer,
  SendError,
  TransferFilters,
  TransferRepo,
} from "../interfaces/transfer-repo.js";
import { branchTransferItems, branchTransfers } from "../schema/transfers.js";

const sourceBranches = alias(branches, "transfer_source_branches");
const destinationBranches = alias(branches, "transfer_destination_branches");
const senders = alias(users, "transfer_senders");
const receivers = alias(users, "transfer_receivers");

export class DrizzleTransferRepo implements TransferRepo {
  constructor(private readonly conn: Executor) {}

  findBranchOptions() {
    return this.conn
      .select({ id: branches.id, name: branches.name })
      .from(branches)
      .orderBy(asc(branches.name));
  }

  async findAll(filters: TransferFilters) {
    const { branchId, direction } = filters;
    const branchFilter = !branchId
      ? undefined
      : direction === "sent"
        ? eq(branchTransfers.fromBranchId, branchId)
        : direction === "received"
          ? eq(branchTransfers.toBranchId, branchId)
          : or(
              eq(branchTransfers.fromBranchId, branchId),
              eq(branchTransfers.toBranchId, branchId),
            );
    const rows = await this.conn
      .select({ id: branchTransfers.id })
      .from(branchTransfers)
      .where(
        and(branchFilter, filters.status ? eq(branchTransfers.status, filters.status) : undefined),
      )
      .orderBy(desc(branchTransfers.sentAt));
    const details = [];
    for (const row of rows) details.push(await findTransfer(this.conn, row.id));
    return details.filter((transfer) => transfer !== undefined);
  }

  findById(id: string) {
    return findTransfer(this.conn, id);
  }

  send(
    senderId: string,
    transfer: NewTransfer,
    viewer: BranchViewer,
  ): Promise<Result<Transfer, SendError>> {
    return inTransactionResult<Transfer, SendError>(this.conn, async (tx) => {
      const source = sourceBranchFor(viewer, transfer.fromBranchId, transfer.toBranchId);
      if (source.isErr()) return source;
      const fromBranchId = source.unwrap();

      const found = await tx
        .select({ id: branches.id })
        .from(branches)
        .where(inArray(branches.id, [fromBranchId, transfer.toBranchId]));
      if (found.length !== 2) return Err(new TransferBranchNotFoundError());

      // The source's day need not be open yet, but it must not be closed or being counted.
      const [sourceDay] = await tx
        .select({ id: inventoryDays.id, status: inventoryDays.status })
        .from(inventoryDays)
        .where(
          and(
            eq(inventoryDays.branchId, fromBranchId),
            eq(inventoryDays.businessDate, transfer.businessDate),
          ),
        )
        .for("update");
      if (sourceDay?.status === "closed") {
        return Err(
          new InventoryDayClosedError(
            "Transfers must be sent before the source branch closes inventory",
          ),
        );
      }
      if (sourceDay && (await countInProgress(tx, sourceDay.id))) {
        return Err(
          new InventoryCountInProgressError("Transfers must be sent before counting inventory"),
        );
      }

      const supplyIds = transfer.items.map((item) => item.supplyId);
      const active = await tx
        .select({ id: supplies.id })
        .from(supplies)
        .where(and(inArray(supplies.id, supplyIds), eq(supplies.active, true)));
      if (active.length !== supplyIds.length) return Err(new SupplyNotAvailableError());

      const [created] = await tx
        .insert(branchTransfers)
        .values({
          transferNumber: generateShortCode(),
          fromBranchId,
          toBranchId: transfer.toBranchId,
          sentBusinessDate: transfer.businessDate,
          sentBy: senderId,
          status: "pending",
        })
        .returning({ id: branchTransfers.id });
      await tx.insert(branchTransferItems).values(
        transfer.items.map((item) => ({
          transferId: created!.id,
          supplyId: item.supplyId,
          quantity: item.quantity,
        })),
      );
      await tx.insert(inventoryMovements).values(
        transfer.items.map((item) => ({
          branchId: fromBranchId,
          supplyId: item.supplyId,
          kind: "transfer_out" as const,
          quantity: -item.quantity,
          referenceId: created!.id,
        })),
      );
      return Ok((await findTransfer(tx, created!.id))!);
    });
  }

  accept(
    id: string,
    actorId: string,
    businessDate: string,
    viewer: BranchViewer,
  ): Promise<Result<Transfer, AcceptError>> {
    return inTransactionResult<Transfer, AcceptError>(this.conn, async (tx) => {
      const [transfer] = await tx
        .select()
        .from(branchTransfers)
        .where(eq(branchTransfers.id, id))
        .for("update");
      if (!transfer) return Err(new TransferNotFoundError());
      const acceptable = checkCanAccept(viewer, transfer);
      if (acceptable.isErr()) return acceptable;

      const findDay = async () =>
        (
          await tx
            .select()
            .from(inventoryDays)
            .where(
              and(
                eq(inventoryDays.branchId, transfer.toBranchId),
                eq(inventoryDays.businessDate, businessDate),
              ),
            )
            .for("update")
        )[0];
      let day = await findDay();
      if (day?.status === "closed") {
        return Err(
          new InventoryDayClosedError(
            "Transfers must be accepted before the destination branch closes inventory",
          ),
        );
      }
      if (!day) {
        const [created] = await tx
          .insert(inventoryDays)
          .values({ branchId: transfer.toBranchId, businessDate, openedBy: actorId })
          .onConflictDoNothing({ target: [inventoryDays.branchId, inventoryDays.businessDate] })
          .returning();
        day = created ?? (await findDay());
        if (!day || day.status === "closed") {
          return Err(new InventoryDayClosedError("Destination inventory day is closed"));
        }
      }
      if (await countInProgress(tx, day.id)) {
        return Err(
          new InventoryCountInProgressError("Transfers must be accepted before counting inventory"),
        );
      }

      const [accepted] = await tx
        .update(branchTransfers)
        .set({
          status: "accepted",
          acceptedBy: actorId,
          acceptedInventoryDayId: day.id,
          acceptedAt: new Date(),
        })
        .where(and(eq(branchTransfers.id, id), eq(branchTransfers.status, "pending")))
        .returning({ id: branchTransfers.id });
      if (!accepted) return Err(new TransferNotPendingAcceptanceError());
      await moveItems(tx, id, transfer.toBranchId, "transfer_in");
      return Ok((await findTransfer(tx, id))!);
    });
  }

  cancel(
    id: string,
    actorId: string,
    viewer: BranchViewer,
  ): Promise<Result<Transfer, CancelError>> {
    return inTransactionResult<Transfer, CancelError>(this.conn, async (tx) => {
      const [transfer] = await tx
        .select()
        .from(branchTransfers)
        .where(eq(branchTransfers.id, id))
        .for("update");
      if (!transfer) return Err(new TransferNotFoundError());
      const cancellable = checkCanCancel(viewer, transfer);
      if (cancellable.isErr()) return cancellable;

      const [cancelled] = await tx
        .update(branchTransfers)
        .set({ status: "cancelled", cancelledBy: actorId, cancelledAt: new Date() })
        .where(and(eq(branchTransfers.id, id), eq(branchTransfers.status, "pending")))
        .returning({ id: branchTransfers.id });
      if (!cancelled) return Err(new TransferNotPendingError());
      await moveItems(tx, id, transfer.fromBranchId, "transfer_cancel");
      return Ok((await findTransfer(tx, id))!);
    });
  }
}

async function countInProgress(tx: Executor, inventoryDayId: string) {
  const [draft] = await tx
    .select({ id: inventoryCounts.id })
    .from(inventoryCounts)
    .where(
      and(eq(inventoryCounts.inventoryDayId, inventoryDayId), eq(inventoryCounts.status, "draft")),
    );
  return draft !== undefined;
}

/** Puts the transfer's items into `branchId`'s inventory. */
async function moveItems(
  tx: Executor,
  transferId: string,
  branchId: string,
  kind: "transfer_in" | "transfer_cancel",
) {
  const items = await tx
    .select({ supplyId: branchTransferItems.supplyId, quantity: branchTransferItems.quantity })
    .from(branchTransferItems)
    .where(eq(branchTransferItems.transferId, transferId));
  await tx.insert(inventoryMovements).values(
    items.map((item) => ({
      branchId,
      supplyId: item.supplyId,
      kind,
      quantity: item.quantity,
      referenceId: transferId,
    })),
  );
}

async function findTransfer(conn: Executor, id: string): Promise<Transfer | undefined> {
  const [transfer] = await conn
    .select({
      id: branchTransfers.id,
      transferNumber: branchTransfers.transferNumber,
      fromBranch: { id: sourceBranches.id, name: sourceBranches.name },
      toBranch: { id: destinationBranches.id, name: destinationBranches.name },
      sentBusinessDate: branchTransfers.sentBusinessDate,
      status: branchTransfers.status,
      sentBy: { id: senders.id, userName: senders.userName },
      acceptedBy: { id: receivers.id, userName: receivers.userName },
      acceptedInventoryDayId: branchTransfers.acceptedInventoryDayId,
      sentAt: branchTransfers.sentAt,
      acceptedAt: branchTransfers.acceptedAt,
      createdAt: branchTransfers.createdAt,
    })
    .from(branchTransfers)
    .innerJoin(sourceBranches, eq(branchTransfers.fromBranchId, sourceBranches.id))
    .innerJoin(destinationBranches, eq(branchTransfers.toBranchId, destinationBranches.id))
    .innerJoin(senders, eq(branchTransfers.sentBy, senders.id))
    .leftJoin(receivers, eq(branchTransfers.acceptedBy, receivers.id))
    .where(eq(branchTransfers.id, id));
  if (!transfer) return undefined;

  const items = await conn
    .select({
      id: branchTransferItems.id,
      supplyId: supplies.id,
      sku: supplies.sku,
      name: supplies.name,
      unitSymbol: units.symbol,
      quantity: branchTransferItems.quantity,
    })
    .from(branchTransferItems)
    .innerJoin(supplies, eq(branchTransferItems.supplyId, supplies.id))
    .innerJoin(units, eq(supplies.unitId, units.id))
    .where(eq(branchTransferItems.transferId, id))
    .orderBy(asc(supplies.name));
  return {
    ...transfer,
    items: items.map((item) => ({
      id: item.id,
      supply: {
        id: item.supplyId,
        sku: item.sku,
        name: item.name,
        unit: { symbol: item.unitSymbol },
      },
      quantity: item.quantity,
    })),
  };
}
