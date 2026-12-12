import { beforeEach, describe, expect, test } from "bun:test";

import type { CreateSupplyRequest } from "../usecases/create-supply.js";
import { createSupplyUseCase } from "../usecases/create-supply.js";
import { deactivateSupplyUseCase } from "../usecases/deactivate-supply.js";
import { replaceSupplySuppliersUseCase } from "../usecases/replace-supply-suppliers.js";
import { updateSupplyUseCase } from "../usecases/update-supply.js";
import { fakeCodes, InMemorySupplyRepo } from "./fakes.js";

const known = {
  categories: ["category-oils"],
  units: ["unit-litre", "unit-box"],
  suppliers: ["supplier-a", "supplier-b"],
};

const input: CreateSupplyRequest = {
  name: "Aceite vegetal",
  description: null,
  unitId: "unit-litre",
  unitCost: 4200,
  categoryId: "category-oils",
  supplierIds: ["supplier-a"],
  extraUnits: [{ unitId: "unit-box", baseQuantity: 12_000 }],
  active: true,
  trackInventory: false,
};

let supplyRepo: InMemorySupplyRepo;

beforeEach(() => {
  supplyRepo = new InMemorySupplyRepo(known);
});

function create(data: CreateSupplyRequest = input) {
  const generateCode = fakeCodes(["CODE0001", "CODE0002", "CODE0003", "CODE0004"]);
  return createSupplyUseCase(data, { supplyRepo, generateCode });
}

describe("createSupplyUseCase", () => {
  test("stores the supply with a generated code", async () => {
    const result = await create();
    expect(result.unwrap()).toMatchObject({ sku: "CODE0001", name: "Aceite vegetal" });
  });

  test("retries with a new code when one is taken", async () => {
    supplyRepo.takenSkus.add("CODE0001");
    expect((await create()).unwrap().sku).toBe("CODE0002");
  });

  test("gives up after three taken codes", async () => {
    supplyRepo.takenSkus = new Set(["CODE0001", "CODE0002", "CODE0003"]);
    expect((await create()).unwrapErr().code).toBe("SUPPLY_SKU_CONFLICT");
  });

  test("returns an error for each missing reference, storing nothing", async () => {
    expect((await create({ ...input, categoryId: "missing" })).unwrapErr().code).toBe(
      "CATEGORY_NOT_FOUND",
    );
    expect((await create({ ...input, unitId: "missing" })).unwrapErr().message).toBe(
      "Active unit not found",
    );
    expect(
      (await create({ ...input, supplierIds: ["supplier-a", "missing"] })).unwrapErr().code,
    ).toBe("SUPPLIER_NOT_FOUND");
    expect(supplyRepo.byId.size).toBe(0);
  });

  test("returns rule errors before checking references", async () => {
    expect((await create({ ...input, supplierIds: [] })).unwrapErr().code).toBe(
      "SUPPLIER_REQUIRED",
    );
  });
});

describe("updateSupplyUseCase", () => {
  test("drops the new base unit from the extra units", async () => {
    const { id } = (await create()).unwrap();
    const result = await updateSupplyUseCase(id, { unitId: "unit-box" }, { supplyRepo });
    expect(result.unwrap()).toMatchObject({ unit: { id: "unit-box" }, extraUnits: [] });
  });

  test("returns not found for a supply that does not exist", async () => {
    const result = await updateSupplyUseCase("missing", { name: "x" }, { supplyRepo });
    expect(result.unwrapErr().code).toBe("SUPPLY_NOT_FOUND");
  });
});

test("deactivateSupplyUseCase deactivates the supply", async () => {
  const { id } = (await create()).unwrap();
  expect((await deactivateSupplyUseCase(id, { supplyRepo })).unwrap().active).toBe(false);
});

test("replaceSupplySuppliersUseCase replaces the suppliers", async () => {
  const { id } = (await create()).unwrap();
  const result = await replaceSupplySuppliersUseCase(id, ["supplier-b"], { supplyRepo });
  expect(result.unwrap().suppliers).toEqual([{ id: "supplier-b", name: "supplier-b" }]);
});
