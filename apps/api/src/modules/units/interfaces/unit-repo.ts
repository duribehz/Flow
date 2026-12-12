import type { NewUnit, Unit } from "../entities/unit.js";

export interface UnitRepo {
  /** All units, ordered by name and symbol. */
  findAll(): Promise<Unit[]>;
  findById(id: string): Promise<Unit | undefined>;
  /** Stores a new unit. Returns undefined, storing nothing, when its name or symbol is taken. */
  insert(unit: NewUnit): Promise<Unit | undefined>;
}
