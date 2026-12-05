import { asc, eq, inArray, or, sql, type AnyColumn } from "drizzle-orm";

import type { Executor } from "@/shared/infrastructure/database/client.js";
import type { CreateUserInput, UserRole } from "./users.dto.js";
import { branches } from "../branches/branches.schema.js";
import {
  inventoryCounts,
  inventoryDays,
  inventoryMovements,
} from "../inventory/inventory.schema.js";
import { purchaseOrders } from "../purchases/purchases.schema.js";
import { incidents, receipts } from "../receipts/receipts.schema.js";
import { replenishmentRequests } from "../replenishments/replenishments.schema.js";
import { shipments } from "../shipments/shipments.schema.js";
import { branchTransfers } from "../transfers/transfers.schema.js";
import { users } from "./users.schema.js";

export class UsersRepo {
  constructor(private readonly conn: Executor) {}

  findByUserName(userName: string) {
    return this.conn.query.users.findFirst({ where: eq(users.userName, userName) });
  }

  async getCurrentUser(userId: string) {
    const [user] = await this.conn
      .select({
        id: users.id,
        userName: users.userName,
        role: users.role,
        branch: { id: branches.id, name: branches.name },
        active: users.active,
        createdAt: users.createdAt,
      })
      .from(users)
      .leftJoin(branches, eq(users.branchId, branches.id))
      .where(eq(users.id, userId));
    return user;
  }

  async listUsers() {
    return this.conn
      .select({
        id: users.id,
        userName: users.userName,
        role: users.role,
        branch: { id: branches.id, name: branches.name },
        active: users.active,
        createdAt: users.createdAt,
      })
      .from(users)
      .leftJoin(branches, eq(users.branchId, branches.id))
      .orderBy(asc(users.userName));
  }

  async createUser(input: CreateUserInput, passwordHash: string) {
    const [user] = await this.conn
      .insert(users)
      .values({
        userName: input.userName,
        passwordHash,
        role: input.role,
        branchId: input.role === "manager" ? (input.branchId ?? null) : null,
      })
      .onConflictDoNothing({ target: users.userName })
      .returning({ id: users.id });
    return user ? this.getCurrentUser(user.id) : undefined;
  }

  findById(userId: string) {
    return this.conn.query.users.findFirst({ where: eq(users.id, userId) });
  }

  async updateUser(
    userId: string,
    fields: {
      userName?: string;
      passwordHash?: string;
      role?: UserRole;
      branchId?: string | null;
      active?: boolean;
    },
  ) {
    const [updated] = await this.conn
      .update(users)
      .set(fields)
      .where(eq(users.id, userId))
      .returning({ id: users.id });
    return updated ? this.getCurrentUser(updated.id) : undefined;
  }

  updatePasswordHash(userId: string, passwordHash: string) {
    return this.conn.update(users).set({ passwordHash }).where(eq(users.id, userId));
  }

  async branchExists(branchId: string) {
    const [branch] = await this.conn
      .select({ id: branches.id })
      .from(branches)
      .where(eq(branches.id, branchId));
    return Boolean(branch);
  }

  /**
   * Permanently deletes a user and every record they created or touched, plus the records
   * that depend on those (e.g. a deleted inventory day takes its counts, receipts and orders).
   * Runs in one transaction so it either removes everything or nothing.
   */
  deleteUserWithHistory(userId: string) {
    return this.runInTransaction(async (tx) => {
      const by = (...columns: AnyColumn[]) => or(...columns.map((column) => eq(column, userId)));
      const anyOf = (column: AnyColumn, ids: string[]) =>
        ids.length > 0 ? inArray(column, ids) : sql`false`;
      const idsOf = (rows: Array<{ id: string }>) => rows.map((row) => row.id);

      const dayIds = idsOf(
        await tx
          .select({ id: inventoryDays.id })
          .from(inventoryDays)
          .where(by(inventoryDays.openedBy, inventoryDays.closedBy)),
      );
      const countIds = idsOf(
        await tx
          .select({ id: inventoryCounts.id })
          .from(inventoryCounts)
          .where(
            or(
              by(
                inventoryCounts.createdBy,
                inventoryCounts.submittedBy,
                inventoryCounts.reviewedBy,
              ),
              anyOf(inventoryCounts.inventoryDayId, dayIds),
            ),
          ),
      );
      const requestIds = idsOf(
        await tx
          .select({ id: replenishmentRequests.id })
          .from(replenishmentRequests)
          .where(
            or(
              by(replenishmentRequests.requestedBy),
              anyOf(replenishmentRequests.inventoryCountId, countIds),
            ),
          ),
      );
      const shipmentIds = idsOf(
        await tx
          .select({ id: shipments.id })
          .from(shipments)
          .where(
            or(
              by(shipments.preparedBy, shipments.dispatchedBy),
              anyOf(shipments.replenishmentRequestId, requestIds),
            ),
          ),
      );
      const receiptIds = idsOf(
        await tx
          .select({ id: receipts.id })
          .from(receipts)
          .where(
            or(
              by(receipts.receivedBy),
              anyOf(receipts.shipmentId, shipmentIds),
              anyOf(receipts.inventoryDayId, dayIds),
            ),
          ),
      );
      const transferIds = idsOf(
        await tx
          .select({ id: branchTransfers.id })
          .from(branchTransfers)
          .where(
            or(
              by(branchTransfers.sentBy, branchTransfers.acceptedBy, branchTransfers.cancelledBy),
              anyOf(branchTransfers.acceptedInventoryDayId, dayIds),
            ),
          ),
      );

      // Children first; item tables are removed by their ON DELETE CASCADE foreign keys.
      await tx
        .delete(incidents)
        .where(
          or(
            by(incidents.reportedBy, incidents.assignedTo, incidents.resolvedBy),
            anyOf(incidents.receiptId, receiptIds),
          ),
        );
      await tx
        .delete(inventoryMovements)
        .where(anyOf(inventoryMovements.referenceId, [...receiptIds, ...transferIds]));
      await tx.delete(receipts).where(anyOf(receipts.id, receiptIds));
      await tx.delete(branchTransfers).where(anyOf(branchTransfers.id, transferIds));
      await tx.delete(shipments).where(anyOf(shipments.id, shipmentIds));
      await tx.delete(replenishmentRequests).where(anyOf(replenishmentRequests.id, requestIds));
      await tx.delete(inventoryCounts).where(anyOf(inventoryCounts.id, countIds));
      await tx.delete(inventoryDays).where(anyOf(inventoryDays.id, dayIds));
      await tx.delete(purchaseOrders).where(by(purchaseOrders.createdBy));
      const [deleted] = await tx
        .delete(users)
        .where(eq(users.id, userId))
        .returning({ id: users.id });
      return deleted;
    });
  }

  private runInTransaction<T>(callback: (conn: Executor) => Promise<T>) {
    if ("transaction" in this.conn) return this.conn.transaction(callback);
    return callback(this.conn);
  }
}

export type SafeUser = NonNullable<Awaited<ReturnType<UsersRepo["getCurrentUser"]>>>;
export type AuthUser = {
  id: string;
  userName: string;
  role: UserRole;
  branchId: string | null;
  active: boolean;
  createdAt: Date;
  passwordHash: string;
};
