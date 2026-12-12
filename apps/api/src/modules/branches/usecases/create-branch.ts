import { z } from "@hono/zod-openapi";
import { Ok, type Result } from "oxide.ts";

import { createBranch, type Branch, type InvalidBranchNameError } from "../entities/branch.js";
import type { BranchRepo } from "../interfaces/branch-repo.js";

export const CreateBranchRequest = z
  .object({
    name: z.string().trim().min(1).max(50),
  })
  .openapi("CreateBranch");

export type CreateBranchRequest = z.infer<typeof CreateBranchRequest>;

/** Creates a branch; asking again for a name that exists returns that branch. */
export async function createBranchUseCase(
  data: CreateBranchRequest,
  deps: { branchRepo: BranchRepo },
): Promise<Result<Branch, InvalidBranchNameError>> {
  const branch = createBranch(data);
  if (branch.isErr()) return branch;
  return Ok(await deps.branchRepo.upsert(branch.unwrap()));
}
