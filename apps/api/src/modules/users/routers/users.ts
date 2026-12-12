import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import { hashPassword } from "@/infrastructure/password.js";
import { DrizzleUserRepo } from "../repositories/user-repo.js";
import { CreateUserRequest, createUserUseCase } from "../usecases/create-user.js";
import { deactivateUserUseCase } from "../usecases/deactivate-user.js";
import { deleteUserPermanentlyUseCase } from "../usecases/delete-user-permanently.js";
import { listUsersUseCase } from "../usecases/list-users.js";
import { UpdateUserRequest, updateUserUseCase } from "../usecases/update-user.js";
import { toUserResponse, UserResponse } from "../usecases/user-response.js";

const UserIdParams = z.object({
  userId: z.uuid().openapi({ param: { name: "userId", in: "path" } }),
});

export const usersRouter = new OpenAPIHono<State>({
  defaultHook: (result, context) => {
    if (!result.success) {
      return context.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

usersRouter.openapi(
  createRoute({
    method: "get",
    path: "/",
    operationId: "getUsers",
    tags: ["Users"],
    summary: "List users",
    responses: {
      200: {
        description: "Users",
        content: { "application/json": { schema: z.object({ data: z.array(UserResponse) }) } },
      },
      401: {
        description: "Sign in required",
        content: { "application/json": { schema: errorSchema } },
      },
      403: {
        description: "Super admin role required",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (context) => {
    const users = await listUsersUseCase(userDeps(context.get("db")));
    context.header("Cache-Control", "no-store");
    return context.json({ data: users.map(toUserResponse) }, 200);
  },
);

usersRouter.openapi(
  createRoute({
    method: "patch",
    path: "/{userId}",
    operationId: "patchUsersUserId",
    tags: ["Users"],
    summary: "Update a user's name, password, role or branch",
    request: {
      params: UserIdParams,
      body: { required: true, content: { "application/json": { schema: UpdateUserRequest } } },
    },
    responses: {
      200: {
        description: "User updated",
        content: { "application/json": { schema: z.object({ data: UserResponse }) } },
      },
      400: {
        description: "Invalid user data",
        content: { "application/json": { schema: errorSchema } },
      },
      403: {
        description: "Protected user",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "User or branch not found",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "User name already exists",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (context) => {
    const { userId } = context.req.valid("param");
    const result = await updateUserUseCase(
      userId,
      context.req.valid("json"),
      userDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    context.header("Cache-Control", "no-store");
    return context.json({ data: toUserResponse(result.unwrap()) }, 200);
  },
);

usersRouter.openapi(
  createRoute({
    method: "delete",
    path: "/{userId}",
    operationId: "deleteUsersUserId",
    tags: ["Users"],
    summary: "Deactivate a user (logical delete)",
    request: {
      params: UserIdParams,
    },
    responses: {
      200: {
        description: "User deactivated",
        content: { "application/json": { schema: z.object({ data: UserResponse }) } },
      },
      400: {
        description: "Cannot deactivate yourself",
        content: { "application/json": { schema: errorSchema } },
      },
      403: {
        description: "Protected user",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "User not found",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (context) => {
    const { userId } = context.req.valid("param");
    const result = await deactivateUserUseCase(
      context.get("userId"),
      userId,
      userDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    context.header("Cache-Control", "no-store");
    return context.json({ data: toUserResponse(result.unwrap()) }, 200);
  },
);

usersRouter.openapi(
  createRoute({
    method: "delete",
    path: "/{userId}/permanent",
    operationId: "deleteUsersUserIdPermanent",
    tags: ["Users"],
    summary: "Permanently delete a deactivated user and all of their records",
    request: {
      params: UserIdParams,
    },
    responses: {
      200: {
        description: "User and their records deleted",
        content: {
          "application/json": { schema: z.object({ data: z.object({ id: z.uuid() }) }) },
        },
      },
      400: {
        description: "Cannot delete yourself",
        content: { "application/json": { schema: errorSchema } },
      },
      403: {
        description: "Protected user",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "User not found",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "User is still active",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (context) => {
    const { userId } = context.req.valid("param");
    const result = await deleteUserPermanentlyUseCase(
      context.get("userId"),
      userId,
      userDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    context.header("Cache-Control", "no-store");
    return context.json({ data: result.unwrap() }, 200);
  },
);

usersRouter.openapi(
  createRoute({
    method: "post",
    path: "/",
    operationId: "postUsers",
    tags: ["Users"],
    summary: "Create a user and assign a role",
    request: {
      body: { required: true, content: { "application/json": { schema: CreateUserRequest } } },
    },
    responses: {
      201: {
        description: "User created",
        content: { "application/json": { schema: z.object({ data: UserResponse }) } },
      },
      400: {
        description: "Invalid user data",
        content: { "application/json": { schema: errorSchema } },
      },
      403: {
        description: "Super admin role required",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "Branch not found",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "User name already exists",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (context) => {
    const result = await createUserUseCase(context.req.valid("json"), userDeps(context.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    context.header("Cache-Control", "no-store");
    return context.json({ data: toUserResponse(result.unwrap()) }, 201);
  },
);

function userDeps(db: Executor) {
  return { userRepo: new DrizzleUserRepo(db), hashPassword };
}
