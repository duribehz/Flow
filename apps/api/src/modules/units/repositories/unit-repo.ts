import { asc, eq } from "drizzle-orm";

import type { Executor } from "@/infrastructure/database/client.js";
import type { NewUnit } from "../entities/unit.js";
import type { UnitRepo } from "../interfaces/unit-repo.js";
import { units } from "../schema/units.js";

export class DrizzleUnitRepo implements UnitRepo {
  constructor(private readonly conn: Executor) {}

  findAll() {
    return this.conn.select().from(units).orderBy(asc(units.name), asc(units.symbol));
  }

  async findById(id: string) {
    const [unit] = await this.conn.select().from(units).where(eq(units.id, id));
    return unit;
  }

  async insert(unit: NewUnit) {
    const [created] = await this.conn.insert(units).values(unit).onConflictDoNothing().returning();
    return created;
  }
}
