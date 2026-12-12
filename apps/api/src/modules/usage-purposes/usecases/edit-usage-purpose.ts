import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import {
  changeUsagePurpose,
  type EmptyUsagePurposeChangesError,
  type UsagePurpose,
  type UsagePurposeRuleError,
} from "../entities/usage-purpose.js";
import type { UsagePurposeRepo } from "../interfaces/usage-purpose-repo.js";
import { usagePurposeDescriptionSchema, usagePurposeNameSchema } from "./create-usage-purpose.js";
import { UsagePurposeNameConflictError, UsagePurposeNotFoundError } from "./errors.js";

export const EditUsagePurposeRequest = z
  .object({
    name: usagePurposeNameSchema.optional(),
    description: usagePurposeDescriptionSchema.optional(),
    active: z.boolean().optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined || value.description !== undefined || value.active !== undefined,
    { message: "At least one field is required" },
  )
  .openapi("EditUsagePurpose");

export type EditUsagePurposeRequest = z.infer<typeof EditUsagePurposeRequest>;

export type EditUsagePurposeError =
  | UsagePurposeRuleError
  | EmptyUsagePurposeChangesError
  | UsagePurposeNotFoundError
  | UsagePurposeNameConflictError;

export async function editUsagePurposeUseCase(
  usagePurposeId: string,
  data: EditUsagePurposeRequest,
  deps: { usagePurposeRepo: UsagePurposeRepo },
): Promise<Result<UsagePurpose, EditUsagePurposeError>> {
  const changes = changeUsagePurpose(data);
  if (changes.isErr()) return changes;

  const outcome = await deps.usagePurposeRepo.update(usagePurposeId, changes.unwrap());
  switch (outcome.status) {
    case "updated":
      return Ok(outcome.usagePurpose);
    case "not_found":
      return Err(new UsagePurposeNotFoundError());
    case "name_taken":
      return Err(new UsagePurposeNameConflictError());
  }
}
