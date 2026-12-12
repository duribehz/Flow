import { asc, eq } from "drizzle-orm";

import type { Executor } from "@/infrastructure/database/client.js";
import { isPgError, PG_UNIQUE_VIOLATION } from "@/infrastructure/database/pg-error.js";
import type { NewUsagePurpose, UsagePurposeChanges } from "../entities/usage-purpose.js";
import type {
  UpdateUsagePurposeOutcome,
  UsagePurposeRepo,
} from "../interfaces/usage-purpose-repo.js";
import { usagePurposes } from "../schema/usage-purposes.js";

export class DrizzleUsagePurposeRepo implements UsagePurposeRepo {
  constructor(private readonly conn: Executor) {}

  findAll(filters: { active?: boolean }) {
    return this.conn
      .select()
      .from(usagePurposes)
      .where(filters.active === undefined ? undefined : eq(usagePurposes.active, filters.active))
      .orderBy(asc(usagePurposes.name));
  }

  async findById(id: string) {
    const [usagePurpose] = await this.conn
      .select()
      .from(usagePurposes)
      .where(eq(usagePurposes.id, id));
    return usagePurpose;
  }

  async insert(usagePurpose: NewUsagePurpose) {
    const [created] = await this.conn
      .insert(usagePurposes)
      .values(usagePurpose)
      .onConflictDoNothing()
      .returning();
    return created;
  }

  async update(id: string, changes: UsagePurposeChanges): Promise<UpdateUsagePurposeOutcome> {
    try {
      const [updated] = await this.conn
        .update(usagePurposes)
        .set(changes)
        .where(eq(usagePurposes.id, id))
        .returning();
      return updated ? { status: "updated", usagePurpose: updated } : { status: "not_found" };
    } catch (error) {
      if (isPgError(error, PG_UNIQUE_VIOLATION)) return { status: "name_taken" };
      throw error;
    }
  }
}
