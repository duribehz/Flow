/** Errors more than one branch use case returns. */

export class BranchNotFoundError extends Error {
  readonly code = "BRANCH_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Branch not found");
  }
}

/** A manager asked for a branch they do not run; it reads as not found to them. */
export class BranchAccessDeniedError extends Error {
  readonly code = "BRANCH_ACCESS_DENIED";
  readonly kind = "not_found";
  constructor() {
    super("Branch not found");
  }
}
