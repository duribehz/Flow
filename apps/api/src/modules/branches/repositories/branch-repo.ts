import { eq } from "drizzle-orm";

import type { Executor } from "@/infrastructure/database/client.js";
import type { NewBranch } from "../entities/branch.js";
import type { BranchRepo } from "../interfaces/branch-repo.js";
import { branches } from "../schema/branches.js";

export class DrizzleBranchRepo implements BranchRepo {
  constructor(private readonly conn: Executor) {}

  findAll() {
    return this.conn.select().from(branches);
  }

  async findById(id: string) {
    const [branch] = await this.conn.select().from(branches).where(eq(branches.id, id));
    return branch;
  }

  async upsert(branch: NewBranch) {
    const [stored] = await this.conn
      .insert(branches)
      .values(branch)
      .onConflictDoUpdate({ target: branches.name, set: { name: branch.name } })
      .returning();
    return stored!;
  }
}
