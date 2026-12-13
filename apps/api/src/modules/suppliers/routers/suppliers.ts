import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import { createSelectSchema } from "drizzle-zod";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import { DrizzleSupplierRepo } from "../repositories/supplier-repo.js";
import { suppliers } from "../schema/suppliers.js";
import { CreateSupplierRequest, createSupplierUseCase } from "../usecases/create-supplier.js";
import { deleteSupplierUseCase } from "../usecases/delete-supplier.js";
import { getSupplierUseCase } from "../usecases/get-supplier.js";
import { getSuppliersUseCase } from "../usecases/get-suppliers.js";
import { UpdateSupplierRequest, updateSupplierUseCase } from "../usecases/update-supplier.js";

const SupplierResponse = createSelectSchema(suppliers).openapi("Supplier");

const SupplierIdParams = z.object({
  supplierId: z.uuid().openapi({ param: { name: "supplierId", in: "path" } }),
});

export const suppliersRouter = new OpenAPIHono<State>({
  defaultHook: (result, context) => {
    if (!result.success) {
      return context.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

suppliersRouter.openapi(
  createRoute({
    method: "get",
    path: "/",
    operationId: "getSuppliers",
    tags: ["Suppliers"],
    summary: "List suppliers",
    responses: {
      200: {
        description: "Suppliers",
        content: { "application/json": { schema: z.object({ data: z.array(SupplierResponse) }) } },
      },
    },
  }),
  async (ctx) => {
    const allSuppliers = await getSuppliersUseCase(supplierDeps(ctx.get("db")));
    return ctx.json({ data: allSuppliers }, 200);
  },
);

suppliersRouter.openapi(
  createRoute({
    method: "get",
    path: "/{supplierId}",
    operationId: "getSuppliersSupplierId",
    tags: ["Suppliers"],
    summary: "Get a supplier",
    request: { params: SupplierIdParams },
    responses: {
      200: {
        description: "Supplier",
        content: { "application/json": { schema: z.object({ data: SupplierResponse }) } },
      },
      400: {
        description: "Invalid supplier ID",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "Supplier not found",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const { supplierId } = ctx.req.valid("param");
    const result = await getSupplierUseCase(supplierId, supplierDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: result.unwrap() }, 200);
  },
);

suppliersRouter.openapi(
  createRoute({
    method: "post",
    path: "/",
    operationId: "postSuppliers",
    tags: ["Suppliers"],
    summary: "Create a supplier",
    request: {
      body: {
        required: true,
        content: { "application/json": { schema: CreateSupplierRequest } },
      },
    },
    responses: {
      201: {
        description: "Supplier created",
        content: { "application/json": { schema: z.object({ data: SupplierResponse }) } },
      },
      400: {
        description: "Invalid request body",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "Supplier name already exists",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const result = await createSupplierUseCase(ctx.req.valid("json"), supplierDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: result.unwrap() }, 201);
  },
);

suppliersRouter.openapi(
  createRoute({
    method: "patch",
    path: "/{supplierId}",
    operationId: "patchSuppliersSupplierId",
    tags: ["Suppliers"],
    summary: "Update a supplier",
    request: {
      params: SupplierIdParams,
      body: {
        required: true,
        content: { "application/json": { schema: UpdateSupplierRequest } },
      },
    },
    responses: {
      200: {
        description: "Supplier updated",
        content: { "application/json": { schema: z.object({ data: SupplierResponse }) } },
      },
      400: {
        description: "Invalid request",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "Supplier not found",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "Supplier name already exists",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const { supplierId } = ctx.req.valid("param");
    const result = await updateSupplierUseCase(
      supplierId,
      ctx.req.valid("json"),
      supplierDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: result.unwrap() }, 200);
  },
);

suppliersRouter.openapi(
  createRoute({
    method: "delete",
    path: "/{supplierId}",
    operationId: "deleteSuppliersSupplierId",
    tags: ["Suppliers"],
    summary: "Delete a supplier that no order uses",
    request: { params: SupplierIdParams },
    responses: {
      200: {
        description: "Supplier deleted",
        content: { "application/json": { schema: z.object({ data: SupplierResponse }) } },
      },
      404: {
        description: "Supplier not found",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "Supplier has purchase orders or replenishment requests",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const { supplierId } = ctx.req.valid("param");
    const result = await deleteSupplierUseCase(supplierId, supplierDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: result.unwrap() }, 200);
  },
);

function supplierDeps(db: Executor) {
  return { supplierRepo: new DrizzleSupplierRepo(db) };
}
