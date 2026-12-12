import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import type { OperationalRecordKind } from "../entities/operational-record.js";
import { DrizzleOperationsRepo } from "../repositories/operations-repo.js";
import { deleteOperationalRecordUseCase } from "../usecases/delete-operational-record.js";

export const operationsRouter = new OpenAPIHono<State>({
  defaultHook: (result, ctx) => {
    if (!result.success) {
      return ctx.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

const deletedRecordsSchema = z
  .object({
    days: z.number().int(),
    counts: z.number().int(),
    requests: z.number().int(),
    shipments: z.number().int(),
    receipts: z.number().int(),
    incidents: z.number().int(),
    transfers: z.number().int(),
  })
  .openapi("DeletedOperationalRecords");

const deletions: Array<{
  kind: OperationalRecordKind;
  path: string;
  param: string;
  operationId: string;
  tag: string;
  summary: string;
}> = [
  {
    kind: "inventoryDay",
    path: "/inventory-days/{dayId}",
    param: "dayId",
    operationId: "deleteInventoryDaysDayId",
    tag: "Inventory",
    summary: "Delete an inventory day, its counts and everything that depends on them",
  },
  {
    kind: "replenishment",
    path: "/replenishments/{replenishmentId}",
    param: "replenishmentId",
    operationId: "deleteReplenishmentsReplenishmentId",
    tag: "Replenishments",
    summary: "Delete an order with its shipments, receipts and incidents",
  },
  {
    kind: "receipt",
    path: "/receipts/{receiptId}",
    param: "receiptId",
    operationId: "deleteReceiptsReceiptId",
    tag: "Receipts",
    summary: "Delete a receipt with its incidents and stock movements",
  },
  {
    kind: "incident",
    path: "/incidents/{incidentId}",
    param: "incidentId",
    operationId: "deleteIncidentsIncidentId",
    tag: "Incidents",
    summary: "Delete an incident",
  },
  {
    kind: "transfer",
    path: "/transfers/{transferId}",
    param: "transferId",
    operationId: "deleteTransfersTransferId",
    tag: "Transfers",
    summary: "Delete a transfer with its stock movements",
  },
];

for (const deletion of deletions) {
  operationsRouter.openapi(
    createRoute({
      method: "delete",
      path: deletion.path,
      operationId: deletion.operationId,
      tags: [deletion.tag],
      summary: `${deletion.summary} (admins only)`,
      request: {
        params: z.object({
          [deletion.param]: z.uuid().openapi({ param: { name: deletion.param, in: "path" } }),
        }),
      },
      responses: {
        200: {
          description: "Deleted records, by kind",
          content: { "application/json": { schema: z.object({ data: deletedRecordsSchema }) } },
        },
        400: {
          description: "Invalid id",
          content: { "application/json": { schema: errorSchema } },
        },
        403: {
          description: "Only admins can delete operational records",
          content: { "application/json": { schema: errorSchema } },
        },
        404: {
          description: "Record not found",
          content: { "application/json": { schema: errorSchema } },
        },
      },
    }),
    async (context) => {
      // Defense in depth: the role middleware already blocks DELETE for managers.
      const id = (context.req.valid("param") as Record<string, string>)[deletion.param]!;
      const result = await deleteOperationalRecordUseCase(
        deletion.kind,
        id,
        context.get("userRole"),
        { operationsRepo: new DrizzleOperationsRepo(context.get("db")) },
      );
      if (result.isErr()) {
        const { body, status } = errorResponse(result.unwrapErr());
        return context.json(body, status);
      }
      const deleted = result.unwrap();
      return context.json({ data: deleted }, 200);
    },
  );
}
