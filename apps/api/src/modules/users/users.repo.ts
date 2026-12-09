import { asc, eq } from "drizzle-orm";

import type { Executor } from "@/shared/infrastructure/database/client.js";
import type { CreateUserInput, UserRole } from "./users.dto.js";
import { branches } from "../branches/branches.schema.js";
import { expenses } from "../expenses/expenses.schema.js";
import { OperationsRepo } from "../operations/operations.repo.js";
import { purchaseOrders } from "../purchases/purchases.schema.js";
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
        firstName: users.firstName,
        lastName: users.lastName,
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
        firstName: users.firstName,
        lastName: users.lastName,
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
        firstName: input.firstName,
        lastName: input.lastName,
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
      firstName?: string;
      lastName?: string;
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
      await new OperationsRepo(tx).deleteRecords({ userId });
      await tx.delete(purchaseOrders).where(eq(purchaseOrders.createdBy, userId));
      await tx.delete(expenses).where(eq(expenses.createdBy, userId));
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
