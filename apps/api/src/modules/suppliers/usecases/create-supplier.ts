import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import { createSupplier, type Supplier, type SupplierRuleError } from "../entities/supplier.js";
import type { SupplierRepo } from "../interfaces/supplier-repo.js";
import { SupplierNameConflictError } from "./errors.js";

export const CreateSupplierRequest = z
  .object({
    name: z.string().trim().min(1).max(200),
    phoneNumber: z.string().trim().min(1).max(30).nullable().optional(),
    email: z.string().trim().toLowerCase().pipe(z.email()).nullable().optional(),
  })
  .openapi("CreateSupplier");

export type CreateSupplierRequest = z.infer<typeof CreateSupplierRequest>;

export type CreateSupplierError = SupplierRuleError | SupplierNameConflictError;

export async function createSupplierUseCase(
  data: CreateSupplierRequest,
  deps: { supplierRepo: SupplierRepo },
): Promise<Result<Supplier, CreateSupplierError>> {
  const supplier = createSupplier(data);
  if (supplier.isErr()) return supplier;

  const created = await deps.supplierRepo.insert(supplier.unwrap());
  return created ? Ok(created) : Err(new SupplierNameConflictError());
}
