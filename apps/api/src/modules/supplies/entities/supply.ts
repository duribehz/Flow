import { Err, Ok, type Result } from "oxide.ts";

const MAX_NAME_LENGTH = 200;

/** Another unit the article can be handled in, e.g. a box that holds 12 litres. */
export type ExtraUnit = {
  unitId: string;
  /** How much one of this unit equals in the base unit, in thousandths. */
  baseQuantity: number;
};

/** An article the business buys and stocks. */
export type Supply = {
  id: string;
  /** The code people see, e.g. "D4746E79". */
  sku: string;
  name: string;
  description: string | null;
  /** The unit stock is counted and costed in. */
  baseUnitId: string;
  /** Cost of one base unit, in cents. */
  unitCost: number;
  categoryId: string;
  supplierIds: string[];
  extraUnits: ExtraUnit[];
  active: boolean;
  /** Whether the article is counted in inventory. */
  trackInventory: boolean;
};

/** A supply that has not been stored yet: it gets its id and SKU when it is. */
export type NewSupply = Omit<Supply, "id" | "sku">;

/** Only the fields present change. */
export type SupplyChanges = Partial<NewSupply>;

// ---------------------------------------------------------------------------------------------
// Rules. A supply always has:
// - a name of 1 to 200 characters;
// - a unit cost in whole, nonnegative cents;
// - at least one supplier, none repeated;
// - extra units that are not repeated, each worth more than zero, and never the base unit.
// ---------------------------------------------------------------------------------------------

export class InvalidSupplyNameError extends Error {
  readonly code = "INVALID_SUPPLY_NAME";
  readonly kind = "invalid";
  constructor() {
    super(`Supply name must have between 1 and ${MAX_NAME_LENGTH} characters`);
  }
}

export class InvalidUnitCostError extends Error {
  readonly code = "INVALID_UNIT_COST";
  readonly kind = "invalid";
  constructor() {
    super("Unit cost must be a whole, nonnegative number of cents");
  }
}

export class SupplierRequiredError extends Error {
  readonly code = "SUPPLIER_REQUIRED";
  readonly kind = "invalid";
  constructor() {
    super("At least one supplier is required");
  }
}

export class DuplicateSupplierIdsError extends Error {
  readonly code = "DUPLICATE_SUPPLIER_IDS";
  readonly kind = "invalid";
  constructor() {
    super("Supplier IDs must be unique");
  }
}

export class DuplicateExtraUnitsError extends Error {
  readonly code = "DUPLICATE_EXTRA_UNITS";
  readonly kind = "invalid";
  constructor() {
    super("Extra units must be unique");
  }
}

export class InvalidUnitEquivalenceError extends Error {
  readonly code = "INVALID_UNIT_EQUIVALENCE";
  readonly kind = "invalid";
  constructor() {
    super("An extra unit must equal a whole number of thousandths greater than zero");
  }
}

export type SupplyRuleError =
  | InvalidSupplyNameError
  | InvalidUnitCostError
  | SupplierRequiredError
  | DuplicateSupplierIdsError
  | DuplicateExtraUnitsError
  | InvalidUnitEquivalenceError;

export function createSupply(data: NewSupply): Result<NewSupply, SupplyRuleError> {
  return checkRules(data);
}

/** Applies `changes` and checks the result against the same rules as a new supply. */
export function updateSupply(
  supply: Supply,
  changes: SupplyChanges,
): Result<Supply, SupplyRuleError> {
  const present = Object.fromEntries(
    Object.entries(changes).filter(([, value]) => value !== undefined),
  );
  return checkRules({ ...supply, ...present });
}

/** Logical delete: the article stays for history but is no longer offered. */
export function deactivateSupply(supply: Supply): Supply {
  return { ...supply, active: false };
}

export function setSupplyInventoryTracking(supply: Supply, trackInventory: boolean): Supply {
  return { ...supply, trackInventory };
}

/** Tidies the supply (trimmed text, base unit left out of the extra units) and checks the rules. */
function checkRules<T extends NewSupply>(supply: T): Result<T, SupplyRuleError> {
  const name = supply.name.trim();
  if (name.length === 0 || name.length > MAX_NAME_LENGTH) return Err(new InvalidSupplyNameError());

  if (!Number.isSafeInteger(supply.unitCost) || supply.unitCost < 0) {
    return Err(new InvalidUnitCostError());
  }

  if (supply.supplierIds.length === 0) return Err(new SupplierRequiredError());
  if (new Set(supply.supplierIds).size !== supply.supplierIds.length) {
    return Err(new DuplicateSupplierIdsError());
  }

  const unitIds = supply.extraUnits.map((unit) => unit.unitId);
  if (new Set(unitIds).size !== unitIds.length) return Err(new DuplicateExtraUnitsError());
  const worthNothing = supply.extraUnits.some(
    (unit) => !Number.isSafeInteger(unit.baseQuantity) || unit.baseQuantity <= 0,
  );
  if (worthNothing) return Err(new InvalidUnitEquivalenceError());

  const description = supply.description?.trim();
  return Ok({
    ...supply,
    name,
    description: description ? description : null,
    supplierIds: [...supply.supplierIds],
    // The base unit is always available already, so it is never kept as an extra unit.
    extraUnits: supply.extraUnits.filter((unit) => unit.unitId !== supply.baseUnitId),
  });
}
