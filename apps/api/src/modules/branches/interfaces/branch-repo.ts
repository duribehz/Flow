import type { Branch, NewBranch } from "../entities/branch.js";

export interface BranchRepo {
  findAll(): Promise<Branch[]>;
  findById(id: string): Promise<Branch | undefined>;
  /** Stores a new branch, or returns the one that already has its name. */
  upsert(branch: NewBranch): Promise<Branch>;
}
