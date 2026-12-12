import { Err, Ok, type Result } from "oxide.ts";

const MAX_NAME_LENGTH = 50;

/** A store of the business, e.g. "Sucursal Centro". */
export type Branch = {
  id: string;
  name: string;
};

export type NewBranch = Pick<Branch, "name">;

/** Who is looking at branches: a manager sees only the branch they run. */
export type BranchViewer = {
  role: string;
  branchId: string | null;
};

// Rule: a branch has a name of 1 to 50 characters, trimmed.

export class InvalidBranchNameError extends Error {
  readonly code = "INVALID_BRANCH_NAME";
  readonly kind = "invalid";
  constructor() {
    super(`Branch name must have between 1 and ${MAX_NAME_LENGTH} characters`);
  }
}

export function createBranch(data: NewBranch): Result<NewBranch, InvalidBranchNameError> {
  const name = data.name.trim();
  if (name.length === 0 || name.length > MAX_NAME_LENGTH) return Err(new InvalidBranchNameError());
  return Ok({ name });
}

/** Whether the viewer may see every branch rather than only their own. */
export function seesAllBranches(viewer: BranchViewer) {
  return viewer.role !== "manager";
}

/** A manager reached for a record of a branch they do not run. */
export class BranchForbiddenError extends Error {
  readonly code = "BRANCH_ACCESS_DENIED";
  readonly kind = "forbidden";
  constructor() {
    super("This user cannot access another branch");
  }
}

/** Whether the viewer may work with records of `branchId`: a manager only with their own. */
export function checkBranchAccess(
  viewer: BranchViewer,
  branchId: string,
): Result<void, BranchForbiddenError> {
  if (seesAllBranches(viewer) || viewer.branchId === branchId) return Ok(undefined);
  return Err(new BranchForbiddenError());
}
