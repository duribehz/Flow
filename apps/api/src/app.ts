import { OpenAPIHono } from "@hono/zod-openapi";
import { cors } from "hono/cors";

import { branchSupplySettingsRouter } from "./modules/branch-supply-settings/routers/branch-supply-settings.js";
import { branchesRouter } from "./modules/branches/routers/branches.js";
import { analyticsRouter } from "./modules/analytics/routers/analytics.js";
import { categoriesRouter } from "./modules/categories/routers/categories.js";
import { expensesRouter } from "./modules/expenses/routers/expenses.js";
import { authRouter } from "./modules/auth/routers/auth.js";
import { inventoryRouter } from "./modules/inventory/routers/inventory.js";
import { operationsRouter } from "./modules/operations/routers/operations.js";
import { incidentsRouter } from "./modules/receipts/routers/incidents.js";
import { receiptsRouter } from "./modules/receipts/routers/receipts.js";
import { replenishmentsRouter } from "./modules/replenishments/routers/replenishments.js";
import { shipmentsRouter } from "./modules/shipments/routers/shipments.js";
import { suppliersRouter } from "./modules/suppliers/routers/suppliers.js";
import { suppliesRouter } from "./modules/supplies/routers/supplies.js";
import { unitsRouter } from "./modules/units/routers/units.js";
import { transfersRouter } from "./modules/transfers/routers/transfers.js";
import { usagePurposesRouter } from "./modules/usage-purposes/routers/usage-purposes.js";
import { usersRouter } from "./modules/users/routers/users.js";
import { errorHandler } from "./infrastructure/http/error-handler.js";
import { authenticateRequest, authorizeRoleRoutes } from "./infrastructure/http/auth-middleware.js";
import { configureOpenApi } from "./infrastructure/http/openapi.js";
import type { State } from "./infrastructure/http/state.js";
import { DB } from "./infrastructure/database/client.js";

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
