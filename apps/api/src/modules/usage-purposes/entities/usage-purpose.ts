import { Err, Ok, type Result } from "oxide.ts";

const MAX_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 500;

/** Why an article left the shelf, e.g. "Consumo interno". */
export type UsagePurpose = {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  createdAt: Date;
};

export type NewUsagePurpose = Pick<UsagePurpose, "name" | "description" | "active">;

export type UsagePurposeChanges = Partial<NewUsagePurpose>;

// Rules: a usage purpose has a name of 1 to 100 characters and, optionally, a description of
// 1 to 500. Text is trimmed; names are unique without regard to case.

export class InvalidUsagePurposeNameError extends Error {
  readonly code = "INVALID_USAGE_PURPOSE_NAME";
  readonly kind = "invalid";
  constructor() {
    super(`Usage purpose name must have between 1 and ${MAX_NAME_LENGTH} characters`);
  }
}

export class InvalidUsagePurposeDescriptionError extends Error {
  readonly code = "INVALID_USAGE_PURPOSE_DESCRIPTION";
  readonly kind = "invalid";
  constructor() {
    super(`Usage purpose description must have between 1 and ${MAX_DESCRIPTION_LENGTH} characters`);
  }
}

export class EmptyUsagePurposeChangesError extends Error {
  readonly code = "EMPTY_USAGE_PURPOSE_CHANGES";
  readonly kind = "invalid";
  constructor() {
    super("At least one field is required");
  }
}

export type UsagePurposeRuleError =
  | InvalidUsagePurposeNameError
  | InvalidUsagePurposeDescriptionError;

export function createUsagePurpose(
  data: NewUsagePurpose,
): Result<NewUsagePurpose, UsagePurposeRuleError> {
  const changes = checkChanges(data);
  if (changes.isErr()) return changes;
  return Ok({ ...data, ...changes.unwrap() });
}

/** Checks the fields being changed; at least one must be. */
export function changeUsagePurpose(
  changes: UsagePurposeChanges,
): Result<UsagePurposeChanges, UsagePurposeRuleError | EmptyUsagePurposeChangesError> {
  const defined = Object.fromEntries(
    Object.entries(changes).filter(([, value]) => value !== undefined),
  ) as UsagePurposeChanges;
  if (Object.keys(defined).length === 0) return Err(new EmptyUsagePurposeChangesError());
  return checkChanges(defined);
}

function checkChanges(
  changes: UsagePurposeChanges,
): Result<UsagePurposeChanges, UsagePurposeRuleError> {
  const checked = { ...changes };

  if (checked.name !== undefined) {
    checked.name = checked.name.trim();
    if (checked.name.length === 0 || checked.name.length > MAX_NAME_LENGTH) {
      return Err(new InvalidUsagePurposeNameError());
    }
  }

  if (checked.description !== undefined && checked.description !== null) {
    checked.description = checked.description.trim();
    if (checked.description.length === 0 || checked.description.length > MAX_DESCRIPTION_LENGTH) {
      return Err(new InvalidUsagePurposeDescriptionError());
    }
  }

  return Ok(checked);
}
