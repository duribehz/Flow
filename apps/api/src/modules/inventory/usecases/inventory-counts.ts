import { z } from "@hono/zod-openapi";
import type { Result } from "oxide.ts";

import { storedQuantitySchema } from "@/infrastructure/http/contracts.js";
import type { BranchForbiddenError, BranchViewer } from "../../branches/entities/branch.js";
import {
  INVENTORY_COUNT_STATUSES,
  type InventoryCount,
  type InventoryCountDetail,
  type InventoryCountNotFoundError,
} from "../entities/inventory-count.js";
import type {
  CreateCountError,
  InventoryRepo,
  ReviewCountError,
  SubmitCountError,
  UpdateCountError,
} from "../interfaces/inventory-repo.js";
import { findAccessibleCount, scopedBranchId } from "./common.js";
import { getInventoryDayUseCase } from "./inventory-days.js";

const Notes = z.string().trim().min(1).max(1000);

export const CreateInventoryCountRequest = z
  .object({ inventoryDayId: z.uuid(), notes: Notes.nullable().optional() })
  .openapi("CreateInventoryCount");

export const UpdateInventoryCountRequest = z
  .object({
    notes: Notes.nullable().optional(),
    items: z
      .array(
        z.object({
          supplyId: z.uuid(),
          closingQuantity: storedQuantitySchema.nullable(),
          unitId: z
            .uuid()
            .nullable()
            .optional()
            .describe(
              "Unit closingQuantity is expressed in: the base unit or one of the article's extra units. Omitted means the base unit.",
            ),
        }),
      )
      .optional(),
    requestedSupplyIds: z
      .array(z.uuid())
      .max(500)
      .optional()
      .describe("Articles the branch needs, without quantities. Replaces the whole list."),
  })
  .refine(
    (value) =>
      value.notes !== undefined ||
      value.items !== undefined ||
      value.requestedSupplyIds !== undefined,
    { message: "At least one field is required" },
  )
  .refine(
    (value) =>
      !value.items || new Set(value.items.map((item) => item.supplyId)).size === value.items.length,
    { message: "Each supply may appear only once", path: ["items"] },
  )
  .openapi("UpdateInventoryCount");

export const ListInventoryCountsQuery = z.object({
  inventoryDayId: z.uuid().optional(),
  branchId: z.uuid().optional(),
  status: z.enum(INVENTORY_COUNT_STATUSES).optional(),
});

type Deps = { inventoryRepo: InventoryRepo };
type AccessError = InventoryCountNotFoundError | BranchForbiddenError;

/** Starts the count of a day of a branch the viewer may work with. */
export async function createInventoryCountUseCase(
  actorId: string,
  data: z.infer<typeof CreateInventoryCountRequest>,
  viewer: BranchViewer,
  deps: Deps,
): Promise<Result<InventoryCountDetail, CreateCountError | BranchForbiddenError>> {
  const day = await getInventoryDayUseCase(data.inventoryDayId, viewer, deps);
  if (day.isErr()) return day;
  return deps.inventoryRepo.createCount(actorId, data);
}

export function listInventoryCountsUseCase(
  query: z.infer<typeof ListInventoryCountsQuery>,
  viewer: BranchViewer,
  deps: Deps,
): Promise<InventoryCount[]> {
  return deps.inventoryRepo.findCounts({
    ...query,
    branchId: scopedBranchId(viewer, query.branchId),
  });
}

export function getInventoryCountUseCase(
  countId: string,
  viewer: BranchViewer,
  deps: Deps,
): Promise<Result<InventoryCountDetail, AccessError>> {
  return findAccessibleCount(deps.inventoryRepo, countId, viewer);
}

export async function updateInventoryCountUseCase(
  countId: string,
  data: z.infer<typeof UpdateInventoryCountRequest>,
  viewer: BranchViewer,
  deps: Deps,
): Promise<Result<InventoryCountDetail, UpdateCountError | BranchForbiddenError>> {
  const count = await findAccessibleCount(deps.inventoryRepo, countId, viewer);
  if (count.isErr()) return count;
  return deps.inventoryRepo.updateCount(countId, data);
}

/** Submits the count, closing its day and starting the branch's draft order. */
export async function submitInventoryCountUseCase(
  countId: string,
  actorId: string,
  viewer: BranchViewer,
  deps: Deps,
): Promise<Result<InventoryCountDetail, SubmitCountError | BranchForbiddenError>> {
  const count = await findAccessibleCount(deps.inventoryRepo, countId, viewer);
  if (count.isErr()) return count;
  return deps.inventoryRepo.submitCount(countId, actorId);
}

export function reviewInventoryCountUseCase(
  countId: string,
  actorId: string,
  deps: Deps,
): Promise<Result<InventoryCountDetail, ReviewCountError>> {
  return deps.inventoryRepo.reviewCount(countId, actorId);
}
