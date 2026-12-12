/** Errors more than one usage purpose use case returns. */

export class UsagePurposeNotFoundError extends Error {
  readonly code = "USAGE_PURPOSE_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Usage purpose not found");
  }
}

export class UsagePurposeNameConflictError extends Error {
  readonly code = "USAGE_PURPOSE_NAME_CONFLICT";
  readonly kind = "conflict";
  constructor() {
    super("A usage purpose with this name already exists");
  }
}
