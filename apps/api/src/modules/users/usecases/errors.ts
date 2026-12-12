/** Errors more than one user use case returns. */

export class UserNotFoundError extends Error {
  readonly code = "USER_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("User not found");
  }
}

export class UserBranchNotFoundError extends Error {
  readonly code = "BRANCH_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Branch not found");
  }
}

export class UserNameConflictError extends Error {
  readonly code = "USER_NAME_CONFLICT";
  readonly kind = "conflict";
  constructor() {
    super("User name already exists");
  }
}
