import { z } from "@hono/zod-openapi";

import type { UsagePurpose } from "../entities/usage-purpose.js";

export const UsagePurposeResponse = z
  .object({
    id: z.uuid(),
    name: z.string(),
    description: z.string().nullable(),
    active: z.boolean(),
    createdAt: z.iso.datetime(),
  })
  .openapi("UsagePurpose");

export function toUsagePurposeResponse(usagePurpose: UsagePurpose) {
  return { ...usagePurpose, createdAt: usagePurpose.createdAt.toISOString() };
}
