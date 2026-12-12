import type { NewSupplier, Supplier } from "../entities/supplier.js";

export interface SupplierRepo {
  /** All suppliers, ordered by name. */
  findAll(): Promise<Supplier[]>;
  findById(id: string): Promise<Supplier | undefined>;
  /** Stores a new supplier. Returns undefined, storing nothing, when the name is taken. */
  insert(supplier: NewSupplier): Promise<Supplier | undefined>;
  /** Whether another supplier than `exceptId` already has `name`. */
  nameTaken(name: string, exceptId: string): Promise<boolean>;
  /** Returns undefined when the supplier does not exist. */
  update(id: string, changes: NewSupplier): Promise<Supplier | undefined>;
}
