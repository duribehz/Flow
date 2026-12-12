import { asc, eq } from "drizzle-orm";

import type { Executor } from "@/infrastructure/database/client.js";
import { isPgError, PG_UNIQUE_VIOLATION } from "@/infrastructure/database/pg-error.js";
import { inTransaction } from "@/infrastructure/database/transaction.js";
import { branches } from "../../branches/schema/branches.js";
import { expenses } from "../../expenses/schema/expenses.js";
import { DrizzleOperationsRepo } from "../../operations/repositories/operations-repo.js";
import { purchaseOrders } from "../../purchases/schema/purchases.js";
import type { NewUser, UserChanges } from "../entities/user.js";
import type { UpdateUserOutcome, UserRepo } from "../interfaces/user-repo.js";
import { users } from "../schema/users.js";

const profileColumns = {
  id: users.id,
  userName: users.userName,
  firstName: users.firstName,
  lastName: users.lastName,
  role: users.role,
  branch: { id: branches.id, name: branches.name },
  active: users.active,
  createdAt: users.createdAt,
};

export class DrizzleUserRepo implements UserRepo {
  constructor(private readonly conn: Executor) {}

  findAll() {
    return this.conn
      .select(profileColumns)
      .from(users)
      .leftJoin(branches, eq(users.branchId, branches.id))
      .orderBy(asc(users.userName));
  }

  async findById(id: string) {
    const [user] = await this.conn.select().from(users).where(eq(users.id, id));
    return user;
  }

  async insert(user: NewUser) {
    const [created] = await this.conn
      .insert(users)
      .values(user)
      .onConflictDoNothing({ target: users.userName })
      .returning({ id: users.id });
    return created ? this.findProfile(created.id) : undefined;
  }

  async update(id: string, changes: UserChanges): Promise<UpdateUserOutcome> {
    try {
      const [updated] = await this.conn
        .update(users)
        .set(changes)
        .where(eq(users.id, id))
        .returning({ id: users.id });
      const profile = updated && (await this.findProfile(updated.id));
      return profile ? { status: "updated", user: profile } : { status: "not_found" };
    } catch (error) {
      if (isPgError(error, PG_UNIQUE_VIOLATION)) return { status: "user_name_taken" };
      throw error;
    }
  }

  async branchExists(branchId: string) {
    const [branch] = await this.conn
      .select({ id: branches.id })
      .from(branches)
      .where(eq(branches.id, branchId));
    return Boolean(branch);
  }

  deleteWithHistory(id: string) {
    return inTransaction(this.conn, async (tx) => {
      await new DrizzleOperationsRepo(tx).deleteRecords({ userId: id });
      await tx.delete(purchaseOrders).where(eq(purchaseOrders.createdBy, id));
      await tx.delete(expenses).where(eq(expenses.createdBy, id));
      const [deleted] = await tx.delete(users).where(eq(users.id, id)).returning({ id: users.id });
      return deleted;
    });
  }

  private async findProfile(id: string) {
    const [profile] = await this.conn
      .select(profileColumns)
      .from(users)
      .leftJoin(branches, eq(users.branchId, branches.id))
      .where(eq(users.id, id));
    return profile;
  }
}
