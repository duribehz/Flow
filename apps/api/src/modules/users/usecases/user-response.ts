import { z } from "@hono/zod-openapi";

import { USER_ROLES, type UserProfile } from "../entities/user.js";

export const UserResponse = z
  .object({
    id: z.uuid(),
    userName: z.string(),
    firstName: z.string().nullable(),
    lastName: z.string().nullable(),
    role: z.enum(USER_ROLES),
    branch: z.object({ id: z.uuid(), name: z.string() }).nullable(),
    active: z.boolean(),
    createdAt: z.iso.datetime(),
  })
  .openapi("User");

export function toUserResponse(user: UserProfile) {
  return { ...user, createdAt: user.createdAt.toISOString() };
}
