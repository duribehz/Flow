import { and, asc, count, eq, ne } from "drizzle-orm";

import type { Executor } from "@/infrastructure/database/client.js";
import { isPgError, PG_FOREIGN_KEY_VIOLATION } from "@/infrastructure/database/pg-error.js";
import { supplies } from "../../supplies/schema/supplies.js";
import type { NewCategory } from "../entities/category.js";
import type { CategoryRepo, DeleteCategoryOutcome } from "../interfaces/category-repo.js";
import { categories } from "../schema/categories.js";

export class DrizzleCategoryRepo implements CategoryRepo {
  constructor(private readonly conn: Executor) {}

  findAll() {
    return this.conn.select().from(categories).orderBy(asc(categories.name));
  }

  async insert(category: NewCategory) {
    const [created] = await this.conn
      .insert(categories)
      .values(category)
      .onConflictDoNothing({ target: categories.name })
      .returning();
    return created;
  }

  async nameTaken(name: string, exceptId: string) {
    const [match] = await this.conn
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.name, name), ne(categories.id, exceptId)));
    return Boolean(match);
  }

  async update(id: string, changes: NewCategory) {
    const [updated] = await this.conn
      .update(categories)
      .set(changes)
      .where(eq(categories.id, id))
      .returning();
    return updated;
  }

  async countSupplies(id: string) {
    const [row] = await this.conn
      .select({ total: count() })
      .from(supplies)
      .where(eq(supplies.categoryId, id));
    return row?.total ?? 0;
  }

  async delete(id: string): Promise<DeleteCategoryOutcome> {
    try {
      const [deleted] = await this.conn.delete(categories).where(eq(categories.id, id)).returning();
      return deleted ? { status: "deleted", category: deleted } : { status: "not_found" };
    } catch (error) {
      if (isPgError(error, PG_FOREIGN_KEY_VIOLATION)) return { status: "in_use" };
      throw error;
    }
  }
}
