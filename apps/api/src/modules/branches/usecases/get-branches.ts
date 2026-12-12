import { Err, Ok, type Result } from "oxide.ts";

import { seesAllBranches, type Branch, type BranchViewer } from "../entities/branch.js";
import type { BranchRepo } from "../interfaces/branch-repo.js";
import { BranchNotFoundError } from "./errors.js";

/** Every branch, or for a manager only the branch they run. */
export async function getBranchesUseCase(
  viewer: BranchViewer,
  deps: { branchRepo: BranchRepo },
): Promise<Result<Branch[], BranchNotFoundError>> {
  if (seesAllBranches(viewer)) return Ok(await deps.branchRepo.findAll());
  if (!viewer.branchId) return Ok([]);

  const branch = await deps.branchRepo.findById(viewer.branchId);
  return branch ? Ok([branch]) : Err(new BranchNotFoundError());
}
