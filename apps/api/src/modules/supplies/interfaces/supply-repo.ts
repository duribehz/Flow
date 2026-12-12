import type { CaptureUnits } from "../entities/entry-unit.js";
import type { NewSupply, Supply } from "../entities/supply.js";

/** A supply as it is shown: with the names of its category, units and suppliers. */
export type SupplyDetail = {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  unitCost: number;
  active: boolean;
  trackInventory: boolean;
  category: { id: string; name: string };
  unit: { id: string; name: string; symbol: string };
  suppliers: { id: string; name: string }[];
  extraUnits: { id: string; name: string; symbol: string; baseQuantity: number }[];
  createdAt: Date;
  updatedAt: Date;
};

export interface SupplyRepo {
  /** All supplies, ordered by name, for display. */
  findAll(): Promise<SupplyDetail[]>;
  findDetailById(id: string): Promise<SupplyDetail | undefined>;
  findById(id: string): Promise<Supply | undefined>;
  /** Stores a new supply. Returns undefined, storing nothing, when the SKU is already taken. */
  insert(supply: NewSupply, sku: string): Promise<Supply | undefined>;
  save(supply: Supply): Promise<void>;
  /** The units an article can be captured in, or undefined if the supply does not exist. */
  findCaptureUnits(supplyId: string): Promise<CaptureUnits | undefined>;

  // Records owned by other modules that a supply points to.
  categoryExists(categoryId: string): Promise<boolean>;
  /** True when every unit exists and is active. True for an empty list. */
  activeUnitsExist(unitIds: readonly string[]): Promise<boolean>;
  /** True when every supplier exists. */
  suppliersExist(supplierIds: readonly string[]): Promise<boolean>;
}
