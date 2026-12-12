import type { NewSupply, Supply } from "../entities/supply.js";
import type { SupplyDetail, SupplyRepo } from "../interfaces/supply-repo.js";

export const FIXED_DATE = new Date("2026-10-13T10:00:00.000Z");

/** The ids of other modules' records the fake repo treats as existing. */
export type KnownRecords = { categories: string[]; units: string[]; suppliers: string[] };

/** Keeps supplies in memory. Names in the details are the ids, so tests can predict them. */
export class InMemorySupplyRepo implements SupplyRepo {
  readonly byId = new Map<string, Supply>();
  takenSkus = new Set<string>();
  /** When true, every SKU counts as taken. */
  allSkusTaken = false;
  private nextId = 1;

  constructor(private readonly known: KnownRecords) {}

  async findAll() {
    return [...this.byId.values()].map(toDetail);
  }
  async findDetailById(id: string) {
    const supply = this.byId.get(id);
    return supply ? toDetail(supply) : undefined;
  }
  async findById(id: string) {
    return this.byId.get(id);
  }
  async insert(supply: NewSupply, sku: string) {
    if (this.allSkusTaken || this.takenSkus.has(sku)) return undefined;
    this.takenSkus.add(sku);
    const id = `30000000-0000-4000-8000-${String(this.nextId++).padStart(12, "0")}`;
    const stored: Supply = { ...supply, id, sku };
    this.byId.set(stored.id, stored);
    return stored;
  }
  async save(supply: Supply) {
    this.byId.set(supply.id, supply);
  }
  async findCaptureUnits(supplyId: string) {
    const supply = this.byId.get(supplyId);
    return supply && { baseUnitId: supply.baseUnitId, extraUnits: supply.extraUnits };
  }
  async categoryExists(categoryId: string) {
    return this.known.categories.includes(categoryId);
  }
  async activeUnitsExist(unitIds: readonly string[]) {
    return unitIds.every((id) => this.known.units.includes(id));
  }
  async suppliersExist(supplierIds: readonly string[]) {
    return supplierIds.every((id) => this.known.suppliers.includes(id));
  }
}

function toDetail(supply: Supply): SupplyDetail {
  return {
    id: supply.id,
    sku: supply.sku,
    name: supply.name,
    description: supply.description,
    unitCost: supply.unitCost,
    active: supply.active,
    trackInventory: supply.trackInventory,
    category: { id: supply.categoryId, name: supply.categoryId },
    unit: { id: supply.baseUnitId, name: supply.baseUnitId, symbol: supply.baseUnitId },
    suppliers: supply.supplierIds.map((id) => ({ id, name: id })),
    extraUnits: supply.extraUnits.map((unit) => ({
      id: unit.unitId,
      name: unit.unitId,
      symbol: unit.unitId,
      baseQuantity: unit.baseQuantity,
    })),
    createdAt: FIXED_DATE,
    updatedAt: FIXED_DATE,
  };
}

/** Hands out the codes given, in order. */
export function fakeCodes(codes: string[]) {
  const queue = [...codes];
  return () => queue.shift() ?? "EXHAUSTED";
}
