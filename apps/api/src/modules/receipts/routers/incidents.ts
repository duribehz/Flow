import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { Context } from "hono";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import type { BranchViewer } from "../../branches/entities/branch.js";
import { DrizzleReceiptRepo } from "../repositories/receipt-repo.js";
import { CreateIncidentRequest, createIncidentUseCase } from "../usecases/create-incident.js";
import { getIncidentUseCase } from "../usecases/get-incident.js";
import { IncidentResponse, toIncidentResponse } from "../usecases/incident-response.js";
import { ListIncidentsQuery, listIncidentsUseCase } from "../usecases/list-incidents.js";
import { UpdateIncidentRequest, updateIncidentUseCase } from "../usecases/update-incident.js";

export const incidentsRouter = new OpenAPIHono<State>({
  defaultHook: (result, context) => {
    if (!result.success) {
      return context.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

const errorDoc = (description: string) => ({
  description,
  content: { "application/json": { schema: errorSchema } },
});

const errors = {
  400: errorDoc("Invalid incident data"),
  403: errorDoc("The incident's receipt belongs to another branch"),
  404: errorDoc("Incident or receipt not found"),
  409: errorDoc("Receipt state conflict"),
} as const;

const IncidentIdParams = z.object({
  incidentId: z.uuid().openapi({ param: { name: "incidentId", in: "path" } }),
});

const incidentBody = { "application/json": { schema: z.object({ data: IncidentResponse }) } };

incidentsRouter.openapi(
  createRoute({
    method: "get",
    path: "/",
    operationId: "getIncidents",
    tags: ["Incidents"],
    summary: "List incidents",
    request: { query: ListIncidentsQuery },
    responses: {
      200: {
        description: "Incidents",
        content: { "application/json": { schema: z.object({ data: z.array(IncidentResponse) }) } },
      },
      400: errors[400],
    },
  }),
  async (context) => {
    const incidents = await listIncidentsUseCase(
      context.req.valid("query"),
      viewerOf(context),
      incidentDeps(context.get("db")),
    );
    return context.json({ data: incidents.map(toIncidentResponse) }, 200);
  },
);

incidentsRouter.openapi(
  createRoute({
    method: "post",
    path: "/",
    operationId: "postIncidents",
    tags: ["Incidents"],
    summary: "Report a derived incident for a receipt item",
    request: {
      body: { required: true, content: { "application/json": { schema: CreateIncidentRequest } } },
    },
    responses: {
      201: { description: "Incident created", content: incidentBody },
      400: errors[400],
      403: errors[403],
      404: errors[404],
      409: errors[409],
    },
  }),
  async (context) => {
    const result = await createIncidentUseCase(
      context.get("userId"),
      context.req.valid("json"),
      viewerOf(context),
      incidentDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toIncidentResponse(result.unwrap()) }, 201);
  },
);

incidentsRouter.openapi(
  createRoute({
    method: "get",
    path: "/{incidentId}",
    operationId: "getIncidentsIncidentId",
    tags: ["Incidents"],
    summary: "Get incident detail",
    request: { params: IncidentIdParams },
    responses: {
      200: { description: "Incident", content: incidentBody },
      400: errors[400],
      403: errors[403],
      404: errors[404],
    },
  }),
  async (context) => {
    const result = await getIncidentUseCase(
      context.req.valid("param").incidentId,
      viewerOf(context),
      incidentDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toIncidentResponse(result.unwrap()) }, 200);
  },
);

incidentsRouter.openapi(
  createRoute({
    method: "patch",
    path: "/{incidentId}",
    operationId: "patchIncidentsIncidentId",
    tags: ["Incidents"],
    summary: "Update incident status, assignment or resolution",
    request: {
      params: IncidentIdParams,
      body: { required: true, content: { "application/json": { schema: UpdateIncidentRequest } } },
    },
    responses: {
      200: { description: "Incident updated", content: incidentBody },
      400: errors[400],
      403: errors[403],
      404: errors[404],
      409: errors[409],
    },
  }),
  async (context) => {
    const result = await updateIncidentUseCase(
      context.req.valid("param").incidentId,
      context.get("userId"),
      context.req.valid("json"),
      viewerOf(context),
      incidentDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    return context.json({ data: toIncidentResponse(result.unwrap()) }, 200);
  },
);

function viewerOf(context: Context<State>): BranchViewer {
  return { role: context.get("userRole"), branchId: context.get("branchId") };
}

function incidentDeps(db: Executor) {
  return { receiptRepo: new DrizzleReceiptRepo(db) };
}
