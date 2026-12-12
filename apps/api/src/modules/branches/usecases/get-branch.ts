import { Err, Ok, type Result } from "oxide.ts";

import { seesAllBranches, type Branch, type BranchViewer } from "../entities/branch.js";
import type { BranchRepo } from "../interfaces/branch-repo.js";
import { BranchAccessDeniedError, BranchNotFoundError } from "./errors.js";

export async function getBranchUseCase(
  branchId: string,
  viewer: BranchViewer,
  deps: { branchRepo: BranchRepo },
): Promise<Result<Branch, BranchNotFoundError | BranchAccessDeniedError>> {
  if (!seesAllBranches(viewer) && viewer.branchId !== branchId) {
    return Err(new BranchAccessDeniedError());
  }

  const branch = await deps.branchRepo.findById(branchId);
  return branch ? Ok(branch) : Err(new BranchNotFoundError());
}
