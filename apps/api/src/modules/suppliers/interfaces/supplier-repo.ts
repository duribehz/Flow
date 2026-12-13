import type { NewSupplier, Supplier } from "../entities/supplier.js";

/** What deleting a supplier ended in. */
export type DeleteSupplierOutcome =
  | { status: "deleted"; supplier: Supplier }
  | { status: "not_found" }
  /** An order referenced it while it was being deleted. */
  | { status: "in_use" };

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
  /** How many purchase orders and replenishment items name the supplier. */
  countUses(id: string): Promise<number>;
  /** Deletes the supplier along with its links to articles. */
  delete(id: string): Promise<DeleteSupplierOutcome>;
}
