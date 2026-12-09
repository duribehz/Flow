import { describe, expect, test } from "bun:test";

import {
  entryQuantityToInput,
  formatEntryQuantity,
  fromBaseQuantity,
  supplyUnitOptions,
  toBaseQuantity,
} from "../src/lib/supply-units";

const supply = {
  unit: { id: "kg", name: "Kilogramo", symbol: "kg" },
  extraUnits: [
    { id: "g", name: "Gramo", symbol: "g", baseQuantity: 1 },
    { id: "caja", name: "Caja", symbol: "caja", baseQuantity: 12000 },
  ],
};
const options = supplyUnitOptions(supply);

describe("supply units", () => {
  test("lists the base unit first", () => {
    expect(options.map((option) => [option.symbol, option.isBase])).toEqual([
      ["kg", true],
      ["g", false],
      ["caja", false],
    ]);
  });

  test("converts between a unit and the base unit", () => {
    expect(toBaseQuantity(2000, 12000)).toBe(24000);
    expect(fromBaseQuantity(24000, 12000)).toBe(2000);
    expect(toBaseQuantity(250000, 1)).toBe(250);
  });

  test("formats a line in the unit it was captured in", () => {
    const entry = { entryUnitId: "caja", entryUnitBaseQuantity: 12000 };
    expect(formatEntryQuantity(24000, entry, options)).toBe("2 caja (24 kg)");
    expect(entryQuantityToInput(24000, entry)).toBe("2");
  });

  test("formats base-unit lines and unknown units in the base unit", () => {
    const base = { entryUnitId: null, entryUnitBaseQuantity: null };
    expect(formatEntryQuantity(5000, base, options)).toBe("5 kg");
    const unknown = { entryUnitId: "x", entryUnitBaseQuantity: 3 };
    expect(formatEntryQuantity(5000, unknown, options)).toBe("5 kg");
  });
});
