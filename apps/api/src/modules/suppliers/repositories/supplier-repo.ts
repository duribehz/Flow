import { and, asc, eq, ne } from "drizzle-orm";

import type { Executor } from "@/infrastructure/database/client.js";
import type { NewSupplier } from "../entities/supplier.js";
import type { SupplierRepo } from "../interfaces/supplier-repo.js";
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
}
