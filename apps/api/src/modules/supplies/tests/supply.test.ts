import { describe, expect, test } from "bun:test";

import {
  BASE_ENTRY_UNIT,
  entryUnitFor,
  quantityInBase,
  UnitNotAvailableError,
} from "../entities/entry-unit.js";
import {
  createSupply,
  deactivateSupply,
  DuplicateExtraUnitsError,
  DuplicateSupplierIdsError,
  InvalidSupplyNameError,
  InvalidUnitEquivalenceError,
  SupplierRequiredError,
  updateSupply,
  type NewSupply,
  type Supply,
} from "../entities/supply.js";

const LITRE = "unit-litre";
const BOX = "unit-box";

const params: NewSupply = {
  name: "  Aceite vegetal ",
  description: null,
  baseUnitId: LITRE,
  unitCost: 4200,
  categoryId: "category-oils",
  supplierIds: ["supplier-a"],
  extraUnits: [{ unitId: BOX, baseQuantity: 12_000 }],
  active: true,
  trackInventory: false,
};

function stored(overrides: Partial<NewSupply> = {}): Supply {
  return { ...createSupply({ ...params, ...overrides }).unwrap(), id: "supply-1", sku: "D4746E79" };
}

function errorOf(result: { isErr(): boolean; unwrapErr(): unknown }) {
  expect(result.isErr()).toBe(true);
  return result.unwrapErr();
}

describe("createSupply", () => {
  test("trims the name", () => {
    expect(createSupply(params).unwrap().name).toBe("Aceite vegetal");
  });

  test("rejects an empty or too long name", () => {
    expect(errorOf(createSupply({ ...params, name: "  " }))).toBeInstanceOf(InvalidSupplyNameError);
    expect(errorOf(createSupply({ ...params, name: "x".repeat(201) }))).toBeInstanceOf(
      InvalidSupplyNameError,
    );
  });

  test("needs at least one supplier, none repeated", () => {
    expect(errorOf(createSupply({ ...params, supplierIds: [] }))).toBeInstanceOf(
      SupplierRequiredError,
    );
    expect(errorOf(createSupply({ ...params, supplierIds: ["a", "a"] }))).toBeInstanceOf(
      DuplicateSupplierIdsError,
    );
  });

  test("rejects repeated extra units and units worth zero", () => {
    const box = { unitId: BOX, baseQuantity: 12_000 };
    expect(errorOf(createSupply({ ...params, extraUnits: [box, box] }))).toBeInstanceOf(
      DuplicateExtraUnitsError,
    );
    expect(
      errorOf(createSupply({ ...params, extraUnits: [{ unitId: BOX, baseQuantity: 0 }] })),
    ).toBeInstanceOf(InvalidUnitEquivalenceError);
  });

  test("leaves the base unit out of the extra units", () => {
    const supply = createSupply({
      ...params,
      extraUnits: [
        { unitId: LITRE, baseQuantity: 1000 },
        { unitId: BOX, baseQuantity: 12_000 },
      ],
    }).unwrap();
    expect(supply.extraUnits.map((unit) => unit.unitId)).toEqual([BOX]);
  });
});

describe("updateSupply", () => {
  test("drops the new base unit from the extra units", () => {
    const updated = updateSupply(stored(), { baseUnitId: BOX }).unwrap();
    expect(updated.baseUnitId).toBe(BOX);
    expect(updated.extraUnits).toEqual([]);
  });

  test("only changes the fields given and keeps the original untouched", () => {
    const supply = stored();
    const updated = updateSupply(supply, { unitCost: 5000 }).unwrap();
    expect(updated.unitCost).toBe(5000);
    expect(updated.name).toBe(supply.name);
    expect(supply.unitCost).toBe(4200);
  });

  test("enforces the same rules as creation", () => {
    expect(errorOf(updateSupply(stored(), { supplierIds: [] }))).toBeInstanceOf(
      SupplierRequiredError,
    );
  });
});

test("deactivateSupply is a logical delete", () => {
  expect(deactivateSupply(stored()).active).toBe(false);
});

describe("entryUnitFor", () => {
  const units = { baseUnitId: LITRE, extraUnits: [{ unitId: BOX, baseQuantity: 12_000 }] };

  test("no unit or the base unit means the base unit", () => {
    expect(entryUnitFor(units, null).unwrap()).toEqual(BASE_ENTRY_UNIT);
    expect(entryUnitFor(units, LITRE).unwrap()).toEqual(BASE_ENTRY_UNIT);
  });

  test("converts quantities captured in an extra unit", () => {
    const box = entryUnitFor(units, BOX).unwrap();
    // 2 boxes of 12 L are 24 L.
    expect(quantityInBase(2000, box)).toBe(24_000);
  });

  test("rejects units the article does not have", () => {
    expect(errorOf(entryUnitFor(units, "unit-bottle"))).toBeInstanceOf(UnitNotAvailableError);
  });
});
