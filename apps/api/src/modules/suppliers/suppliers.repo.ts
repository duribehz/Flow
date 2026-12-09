import { and, asc, eq, ne } from "drizzle-orm";

import type { Executor } from "@/shared/infrastructure/database/client.js";
import { suppliers } from "./suppliers.schema.js";

export type CreateSupplierInput = Pick<
  typeof suppliers.$inferInsert,
  "name" | "phoneNumber" | "email"
>;

export class SuppliersRepo {
  constructor(private readonly conn: Executor) {}

  getSuppliers() {
    return this.conn.select().from(suppliers).orderBy(asc(suppliers.name));
  }

  async getSupplierById(supplierId: string) {
    const [supplier] = await this.conn.select().from(suppliers).where(eq(suppliers.id, supplierId));

    return supplier;
  }

  async createSupplier(input: CreateSupplierInput) {
    const [supplier] = await this.conn
      .insert(suppliers)
      .values(input)
      .onConflictDoNothing({ target: suppliers.name })
      .returning();

    return supplier;
  }

  async nameTaken(name: string, exceptId: string) {
    const [match] = await this.conn
      .select({ id: suppliers.id })
      .from(suppliers)
      .where(and(eq(suppliers.name, name), ne(suppliers.id, exceptId)));
    return Boolean(match);
  }

  async updateSupplier(supplierId: string, input: CreateSupplierInput) {
    const [supplier] = await this.conn
      .update(suppliers)
      .set(input)
      .where(eq(suppliers.id, supplierId))
      .returning();
    return supplier;
  }
}

export type Supplier = Awaited<ReturnType<SuppliersRepo["getSuppliers"]>>[number];
