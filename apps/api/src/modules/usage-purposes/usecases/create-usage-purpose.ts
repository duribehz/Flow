import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import {
  createUsagePurpose,
  type UsagePurpose,
  type UsagePurposeRuleError,
} from "../entities/usage-purpose.js";
import type { UsagePurposeRepo } from "../interfaces/usage-purpose-repo.js";
import { UsagePurposeNameConflictError } from "./errors.js";

export const usagePurposeNameSchema = z.string().trim().min(1).max(100);
export const usagePurposeDescriptionSchema = z.string().trim().min(1).max(500).nullable();

export const CreateUsagePurposeRequest = z
  .object({
    name: usagePurposeNameSchema,
    description: usagePurposeDescriptionSchema.optional(),
    active: z.boolean().default(true),
  })
  .openapi("CreateUsagePurpose");

export type CreateUsagePurposeRequest = z.infer<typeof CreateUsagePurposeRequest>;

export type CreateUsagePurposeError = UsagePurposeRuleError | UsagePurposeNameConflictError;

export async function createUsagePurposeUseCase(
  data: CreateUsagePurposeRequest,
  deps: { usagePurposeRepo: UsagePurposeRepo },
): Promise<Result<UsagePurpose, CreateUsagePurposeError>> {
  const usagePurpose = createUsagePurpose({ ...data, description: data.description ?? null });
  if (usagePurpose.isErr()) return usagePurpose;

  const created = await deps.usagePurposeRepo.insert(usagePurpose.unwrap());
  return created ? Ok(created) : Err(new UsagePurposeNameConflictError());
}
