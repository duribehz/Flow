import { and, asc, count, eq, ne } from "drizzle-orm";

import type { Executor } from "@/shared/infrastructure/database/client.js";
import { categories, supplies } from "../supplies/supplies.schema.js";

export type CreateCategoryInput = Pick<typeof categories.$inferInsert, "name">;

export class CategoriesRepo {
  constructor(private readonly conn: Executor) {}

  getCategories() {
    return this.conn.select().from(categories).orderBy(asc(categories.name));
  }

  async createCategory(input: CreateCategoryInput) {
    const [category] = await this.conn
      .insert(categories)
      .values(input)
      .onConflictDoNothing({ target: categories.name })
      .returning();

    return category;
  }

  async nameTaken(name: string, exceptId: string) {
    const [match] = await this.conn
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.name, name), ne(categories.id, exceptId)));
    return Boolean(match);
  }

  async updateCategory(categoryId: string, input: CreateCategoryInput) {
    const [category] = await this.conn
      .update(categories)
      .set(input)
      .where(eq(categories.id, categoryId))
      .returning();
    return category;
  }

  async countSupplies(categoryId: string) {
    const [row] = await this.conn
      .select({ total: count() })
      .from(supplies)
      .where(eq(supplies.categoryId, categoryId));
    return row?.total ?? 0;
  }

  async deleteCategory(categoryId: string) {
    const [category] = await this.conn
      .delete(categories)
      .where(eq(categories.id, categoryId))
      .returning();
    return category;
  }
}

export type Category = Awaited<ReturnType<CategoriesRepo["getCategories"]>>[number];
