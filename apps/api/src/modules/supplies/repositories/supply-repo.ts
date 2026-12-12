import { and, asc, eq, inArray } from "drizzle-orm";

import type { Executor } from "@/infrastructure/database/client.js";
import { inTransaction } from "@/infrastructure/database/transaction.js";
import { suppliers } from "../../suppliers/schema/suppliers.js";
import { Err, Ok, type Result } from "oxide.ts";

import {
  BASE_ENTRY_UNIT,
  entryUnitFor,
  UnitNotAvailableError,
  type EntryUnit,
} from "../entities/entry-unit.js";
import type { NewSupply, Supply } from "../entities/supply.js";
import type { SupplyDetail, SupplyRepo } from "../interfaces/supply-repo.js";
import { supplies, supplySuppliers, supplyUnits } from "../schema/supplies.js";
import { categories } from "../../categories/schema/categories.js";
import { units } from "../../units/schema/units.js";

// Queries run one at a time: inside a transaction they share a single connection.
export class DrizzleSupplyRepo implements SupplyRepo {
  constructor(private readonly conn: Executor) {}

  async findAll() {
    const rows = await this.selectDetails().orderBy(asc(supplies.name), asc(supplies.sku));
    return this.withRelations(rows);
  }

  async findDetailById(id: string) {
    const rows = await this.selectDetails().where(eq(supplies.id, id));
    const [detail] = await this.withRelations(rows);
    return detail;
  }

  async findById(id: string): Promise<Supply | undefined> {
    const [row] = await this.conn.select().from(supplies).where(eq(supplies.id, id));
    if (!row) return undefined;

    const supplierRows = await this.conn
      .select({ supplierId: supplySuppliers.supplierId })
      .from(supplySuppliers)
      .where(eq(supplySuppliers.supplyId, id));
    const unitRows = await this.conn
      .select({ unitId: supplyUnits.unitId, baseQuantity: supplyUnits.baseQuantity })
      .from(supplyUnits)
      .where(eq(supplyUnits.supplyId, id));

    return {
      id: row.id,
      sku: row.sku,
      name: row.name,
      description: row.description,
      baseUnitId: row.unitId,
      unitCost: row.unitCost,
      categoryId: row.categoryId,
      supplierIds: supplierRows.map((supplier) => supplier.supplierId),
      extraUnits: unitRows,
      active: row.active,
      trackInventory: row.trackInventory,
    };
  }

  insert(supply: NewSupply, sku: string) {
    return inTransaction(this.conn, async (conn) => {
      const [created] = await conn
        .insert(supplies)
        .values({ sku, ...columns(supply) })
        .onConflictDoNothing({ target: supplies.sku })
        .returning({ id: supplies.id });
      if (!created) return undefined;

      const stored: Supply = { ...supply, id: created.id, sku };
      await writeRelations(conn, stored);
      return stored;
    });
  }

  async save(supply: Supply) {
    await inTransaction(this.conn, async (conn) => {
      await conn
        .update(supplies)
        .set({ ...columns(supply), updatedAt: new Date() })
        .where(eq(supplies.id, supply.id));
      await conn.delete(supplySuppliers).where(eq(supplySuppliers.supplyId, supply.id));
      await conn.delete(supplyUnits).where(eq(supplyUnits.supplyId, supply.id));
      await writeRelations(conn, supply);
    });
  }

  async findCaptureUnits(supplyId: string) {
    const [supply] = await this.conn
      .select({ unitId: supplies.unitId })
      .from(supplies)
      .where(eq(supplies.id, supplyId));
    if (!supply) return undefined;

    const extraUnits = await this.conn
      .select({ unitId: supplyUnits.unitId, baseQuantity: supplyUnits.baseQuantity })
      .from(supplyUnits)
      .where(eq(supplyUnits.supplyId, supplyId));
    return { baseUnitId: supply.unitId, extraUnits };
  }

  async categoryExists(categoryId: string) {
    const [category] = await this.conn
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, categoryId));
    return Boolean(category);
  }

  async activeUnitsExist(unitIds: readonly string[]) {
    const wanted = new Set(unitIds);
    if (wanted.size === 0) return true;

    const rows = await this.conn
      .select({ id: units.id })
      .from(units)
      .where(and(inArray(units.id, [...wanted]), eq(units.active, true)));
    return rows.length === wanted.size;
  }

  async suppliersExist(supplierIds: readonly string[]) {
    const wanted = new Set(supplierIds);
    if (wanted.size === 0) return true;

    const rows = await this.conn
      .select({ id: suppliers.id })
      .from(suppliers)
      .where(inArray(suppliers.id, [...wanted]));
    return rows.length === wanted.size;
  }

  private selectDetails() {
    return this.conn
      .select({
        id: supplies.id,
        sku: supplies.sku,
        name: supplies.name,
        description: supplies.description,
        unitCost: supplies.unitCost,
        active: supplies.active,
        trackInventory: supplies.trackInventory,
        category: { id: categories.id, name: categories.name },
        unit: { id: units.id, name: units.name, symbol: units.symbol },
        createdAt: supplies.createdAt,
        updatedAt: supplies.updatedAt,
      })
      .from(supplies)
      .innerJoin(categories, eq(supplies.categoryId, categories.id))
      .innerJoin(units, eq(supplies.unitId, units.id));
  }

  private async withRelations(
    rows: Omit<SupplyDetail, "suppliers" | "extraUnits">[],
  ): Promise<SupplyDetail[]> {
    if (rows.length === 0) return [];
    const supplyIds = rows.map((supply) => supply.id);

    const supplierRows = await this.conn
      .select({ supplyId: supplySuppliers.supplyId, id: suppliers.id, name: suppliers.name })
      .from(supplySuppliers)
      .innerJoin(suppliers, eq(supplySuppliers.supplierId, suppliers.id))
      .where(inArray(supplySuppliers.supplyId, supplyIds))
      .orderBy(asc(suppliers.name));
    const unitRows = await this.conn
      .select({
        supplyId: supplyUnits.supplyId,
        id: units.id,
        name: units.name,
        symbol: units.symbol,
        baseQuantity: supplyUnits.baseQuantity,
      })
      .from(supplyUnits)
      .innerJoin(units, eq(supplyUnits.unitId, units.id))
      .where(inArray(supplyUnits.supplyId, supplyIds))
      .orderBy(asc(supplyUnits.baseQuantity));

    const suppliersBySupply = Map.groupBy(supplierRows, (supplier) => supplier.supplyId);
    const unitsBySupply = Map.groupBy(unitRows, (unit) => unit.supplyId);

    return rows.map((supply) => ({
      ...supply,
      suppliers: (suppliersBySupply.get(supply.id) ?? []).map(({ id, name }) => ({ id, name })),
      extraUnits: (unitsBySupply.get(supply.id) ?? []).map(
        ({ id, name, symbol, baseQuantity }) => ({
          id,
          name,
          symbol,
          baseQuantity,
        }),
      ),
    }));
  }
}

function columns(supply: NewSupply) {
  return {
    name: supply.name,
    description: supply.description,
    unitId: supply.baseUnitId,
    unitCost: supply.unitCost,
    categoryId: supply.categoryId,
    active: supply.active,
    trackInventory: supply.trackInventory,
  };
}

async function writeRelations(conn: Executor, supply: Supply) {
  await conn
    .insert(supplySuppliers)
    .values(supply.supplierIds.map((supplierId) => ({ supplyId: supply.id, supplierId })));

  if (supply.extraUnits.length > 0) {
    await conn.insert(supplyUnits).values(
      supply.extraUnits.map((unit) => ({
        supplyId: supply.id,
        unitId: unit.unitId,
        baseQuantity: unit.baseQuantity,
      })),
    );
  }
}

/**
 * The unit a line of `supplyId` is captured in when the person chose `unitId`: the base unit
 * when none is given, or one of the article's units. For the repos of inventory, receipts and
 * replenishments, inside their own transaction.
 */
export async function entryUnitOf(
  conn: Executor,
  supplyId: string,
  unitId: string | null | undefined,
): Promise<Result<EntryUnit, UnitNotAvailableError>> {
  if (!unitId) return Ok(BASE_ENTRY_UNIT);
  const units = await new DrizzleSupplyRepo(conn).findCaptureUnits(supplyId);
  return units ? entryUnitFor(units, unitId) : Err(new UnitNotAvailableError());
}
