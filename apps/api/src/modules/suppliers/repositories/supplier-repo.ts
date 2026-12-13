import { and, asc, count, eq, ne } from "drizzle-orm";

import type { Executor } from "@/infrastructure/database/client.js";
import { isPgError, PG_FOREIGN_KEY_VIOLATION } from "@/infrastructure/database/pg-error.js";
import { purchaseOrders } from "../../purchases/schema/purchases.js";
import { replenishmentRequestItems } from "../../replenishments/schema/replenishments.js";
import { supplySuppliers } from "../../supplies/schema/supplies.js";
import type { NewSupplier } from "../entities/supplier.js";
import type { DeleteSupplierOutcome, SupplierRepo } from "../interfaces/supplier-repo.js";
import { suppliers } from "../schema/suppliers.js";

export class DrizzleSupplierRepo implements SupplierRepo {
  constructor(private readonly conn: Executor) {}

  findAll() {
    return this.conn.select().from(suppliers).orderBy(asc(suppliers.name));
  }

  async findById(id: string) {
    const [supplier] = await this.conn.select().from(suppliers).where(eq(suppliers.id, id));
    return supplier;
  }

  async insert(supplier: NewSupplier) {
    const [created] = await this.conn
      .insert(suppliers)
      .values(supplier)
      .onConflictDoNothing({ target: suppliers.name })
      .returning();
    return created;
  }

  async nameTaken(name: string, exceptId: string) {
    const [match] = await this.conn
      .select({ id: suppliers.id })
      .from(suppliers)
      .where(and(eq(suppliers.name, name), ne(suppliers.id, exceptId)));
    return Boolean(match);
  }

  async update(id: string, changes: NewSupplier) {
    const [updated] = await this.conn
      .update(suppliers)
      .set(changes)
      .where(eq(suppliers.id, id))
      .returning();
    return updated;
  }

  async countUses(id: string) {
    const [[orders], [items]] = await Promise.all([
      this.conn
        .select({ total: count() })
        .from(purchaseOrders)
        .where(eq(purchaseOrders.supplierId, id)),
      this.conn
        .select({ total: count() })
        .from(replenishmentRequestItems)
        .where(eq(replenishmentRequestItems.supplierId, id)),
    ]);
    return (orders?.total ?? 0) + (items?.total ?? 0);
  }

  async delete(id: string): Promise<DeleteSupplierOutcome> {
    try {
      return await this.conn.transaction(async (tx) => {
        await tx.delete(supplySuppliers).where(eq(supplySuppliers.supplierId, id));
        const [deleted] = await tx.delete(suppliers).where(eq(suppliers.id, id)).returning();
        return deleted
          ? { status: "deleted" as const, supplier: deleted }
          : { status: "not_found" as const };
      });
    } catch (error) {
      if (isPgError(error, PG_FOREIGN_KEY_VIOLATION)) return { status: "in_use" };
      throw error;
    }
  }
}
