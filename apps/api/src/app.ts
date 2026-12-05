import { OpenAPIHono } from "@hono/zod-openapi";
import { cors } from "hono/cors";

import { branchSupplySettingsRouter } from "./modules/branch-supply-settings/branch-supply-settings.router.js";
import { branchesRouter } from "./modules/branches/branches.router.js";
import { analyticsRouter } from "./modules/analytics/analytics.router.js";
import { categoriesRouter } from "./modules/categories/categories.router.js";
import { expensesRouter } from "./modules/expenses/expenses.router.js";
import { authRouter } from "./modules/auth/auth.router.js";
import { inventoryRouter } from "./modules/inventory/inventory.router.js";
import { operationsRouter } from "./modules/operations/operations.router.js";
import { incidentsRouter } from "./modules/receipts/incidents.router.js";
import { receiptsRouter } from "./modules/receipts/receipts.router.js";
import { replenishmentsRouter } from "./modules/replenishments/replenishments.router.js";
import { shipmentsRouter } from "./modules/shipments/shipments.router.js";
import { suppliersRouter } from "./modules/suppliers/suppliers.router.js";
import { suppliesRouter } from "./modules/supplies/supplies.router.js";
import { unitsRouter } from "./modules/units/units.router.js";
import { transfersRouter } from "./modules/transfers/transfers.router.js";
import { usagePurposesRouter } from "./modules/usage-purposes/usage-purposes.router.js";
import { usersRouter } from "./modules/users/users.router.js";
import { errorHandler } from "./shared/errors/error-handler.js";
import {
  authenticateRequest,
  authorizeRoleRoutes,
} from "./shared/infrastructure/http/auth-middleware.js";
import { configureOpenApi } from "./shared/infrastructure/http/openapi.js";
import type { State } from "./shared/infrastructure/http/state.js";
import { DB } from "./shared/infrastructure/database/client.js";

export const app = new OpenAPIHono<State>();

app.use(
  "*",
  cors({
    origin: process.env.WEB_ORIGIN ?? "http://localhost:5173",
    credentials: true,
  }),
);
app.use("*", async (context, next) => {
  context.set("db", DB);
  await next();
});
app.use("*", authenticateRequest);
app.use("*", authorizeRoleRoutes);
app.onError(errorHandler);
app.route("/v1/auth", authRouter);
app.route("/v1/users", usersRouter);
app.route("/v1/branches", branchesRouter);
app.route("/v1/branches", branchSupplySettingsRouter);
app.route("/v1/categories", categoriesRouter);
app.route("/v1/expenses", expensesRouter);
app.route("/v1/analytics", analyticsRouter);
app.route("/v1/incidents", incidentsRouter);
app.route("/v1", receiptsRouter);
app.route("/v1/replenishments", replenishmentsRouter);
app.route("/v1/shipments", shipmentsRouter);
app.route("/v1/supplies", suppliesRouter);
app.route("/v1/transfers", transfersRouter);
app.route("/v1/suppliers", suppliersRouter);
app.route("/v1/units", unitsRouter);
app.route("/v1/usage-purposes", usagePurposesRouter);

app.route("/v1", inventoryRouter);
app.route("/v1", operationsRouter);

configureOpenApi(app);
