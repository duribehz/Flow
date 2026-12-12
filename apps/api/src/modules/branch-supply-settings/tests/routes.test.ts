import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import { errorHandler } from "@/infrastructure/http/error-handler.js";
import type { Executor } from "@/infrastructure/database/client.js";
import { configureOpenApi } from "@/infrastructure/http/openapi.js";
import type { State } from "@/infrastructure/http/state.js";
import type {
  BranchSupplySetting,
  NewBranchSupplySetting,
} from "../entities/branch-supply-setting.js";
import type { BranchSupplySettingRepo } from "../interfaces/branch-supply-setting-repo.js";

const branchId = "10000000-0000-4000-8000-000000000001";
const supplyId = "10000000-0000-4000-8000-000000000002";
const purposeId = "10000000-0000-4000-8000-000000000003";
const now = new Date("2026-10-24T12:00:00.000Z");

const setting: BranchSupplySetting = {
  id: "10000000-0000-4000-8000-000000000004",
  branchId,
  supplyId,
  mode: "fixed",
  defaultUsagePurposeId: purposeId,
  active: true,
  createdAt: now,
  updatedAt: now,
  weeklyTargets: [
    { weekday: 5, targetQuantity: 0 },
    { weekday: 1, targetQuantity: 20 },
  ],
};

// Only the Drizzle repo is replaced: the routes run the real use cases and entity rules.
const settingRepo = {
  findAll: mock(async (_branchId: string) => [setting]),
  find: mock(
    async (_branchId: string, _supplyId: string): Promise<BranchSupplySetting | undefined> =>
      setting,
  ),
  save: mock(async (input: NewBranchSupplySetting) => ({ ...setting, ...input })),
  branchExists: mock(async (_branchId: string) => true),
  supplyExists: mock(async (_supplyId: string) => true),
  usagePurposeActive: mock(async (_id: string): Promise<boolean | undefined> => true),
} satisfies BranchSupplySettingRepo;

mock.module("../repositories/branch-supply-setting-repo.js", () => ({
  DrizzleBranchSupplySettingRepo: function () {
    return settingRepo;
  },
}));

const { branchSupplySettingsRouter } = await import("../routers/branch-supply-settings.js");

function createTestApp() {
  const app = new OpenAPIHono<State>();
  app.use("*", async (ctx, next) => {
    ctx.set("db", {} as Executor);
    await next();
  });
  app.onError(errorHandler);
  app.route("/v1/branches", branchSupplySettingsRouter);
  configureOpenApi(app);
  return app;
}

function put(body: unknown, path = `/v1/branches/${branchId}/supply-settings/${supplyId}`) {
  return createTestApp().request(path, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  for (const fn of Object.values(settingRepo)) fn.mockClear();
});

describe("branch supply settings routes", () => {
  test("lists settings and orders weekly targets", async () => {
    const response = await createTestApp().request(`/v1/branches/${branchId}/supply-settings`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: [
        {
          ...setting,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
          weeklyTargets: [
            { weekday: 1, targetQuantity: 20 },
            { weekday: 5, targetQuantity: 0 },
          ],
        },
      ],
    });
    expect(settingRepo.findAll).toHaveBeenCalledWith(branchId);
  });

  test("gets one setting from the nested branch path", async () => {
    const response = await createTestApp().request(
      `/v1/branches/${branchId}/supply-settings/${supplyId}`,
    );

    expect(response.status).toBe(200);
    expect((await response.json()).data.id).toBe(setting.id);
    expect(settingRepo.find).toHaveBeenCalledWith(branchId, supplyId);
  });

  test("replaces a fixed setting and accepts a zero target", async () => {
    const body = {
      mode: "fixed",
      defaultUsagePurposeId: purposeId,
      active: true,
      weeklyTargets: [{ weekday: 7, targetQuantity: 0 }],
    };
    const response = await put(body);

    expect(response.status).toBe(200);
    expect(settingRepo.save).toHaveBeenCalledWith({ branchId, supplyId, ...body });
    expect((await response.json()).data.weeklyTargets).toEqual([{ weekday: 7, targetQuantity: 0 }]);
  });

  test("accepts on-demand only with an empty target array", async () => {
    const body = {
      mode: "on_demand",
      defaultUsagePurposeId: purposeId,
      active: false,
      weeklyTargets: [],
    };
    const response = await put(body);

    expect(response.status).toBe(200);
    expect(settingRepo.save).toHaveBeenCalledWith({ branchId, supplyId, ...body });
  });

  test("rejects fixed without targets and on-demand with targets", async () => {
    const fixed = await put({
      mode: "fixed",
      defaultUsagePurposeId: purposeId,
      active: true,
      weeklyTargets: [],
    });
    const onDemand = await put({
      mode: "on_demand",
      defaultUsagePurposeId: purposeId,
      active: true,
      weeklyTargets: [{ weekday: 1, targetQuantity: 0 }],
    });

    expect([fixed.status, onDemand.status]).toEqual([400, 400]);
    expect(settingRepo.save).not.toHaveBeenCalled();
  });

  test("rejects duplicate and out-of-range weekdays", async () => {
    const duplicate = await put({
      mode: "fixed",
      defaultUsagePurposeId: purposeId,
      active: true,
      weeklyTargets: [
        { weekday: 2, targetQuantity: 1 },
        { weekday: 2, targetQuantity: 2 },
      ],
    });
    const invalidWeekday = await put({
      mode: "fixed",
      defaultUsagePurposeId: purposeId,
      active: true,
      weeklyTargets: [{ weekday: 8, targetQuantity: 1 }],
    });

    expect([duplicate.status, invalidWeekday.status]).toEqual([400, 400]);
    expect(settingRepo.save).not.toHaveBeenCalled();
  });

  test("rejects negative, fractional, and unsafe quantities", async () => {
    const statuses = await Promise.all(
      [-1, 1.5, Number.MAX_SAFE_INTEGER + 1].map(
        async (targetQuantity) =>
          (
            await put({
              mode: "fixed",
              defaultUsagePurposeId: purposeId,
              active: true,
              weeklyTargets: [{ weekday: 1, targetQuantity }],
            })
          ).status,
      ),
    );

    expect(statuses).toEqual([400, 400, 400]);
    expect(settingRepo.save).not.toHaveBeenCalled();
  });

  test("requires the complete body and valid path UUIDs", async () => {
    const incomplete = await put({
      mode: "on_demand",
      defaultUsagePurposeId: purposeId,
      weeklyTargets: [],
    });
    const invalidPath = await put(
      {
        mode: "on_demand",
        defaultUsagePurposeId: purposeId,
        active: true,
        weeklyTargets: [],
      },
      "/v1/branches/not-a-uuid/supply-settings/not-a-uuid",
    );

    expect([incomplete.status, invalidPath.status]).toEqual([400, 400]);
    expect(settingRepo.save).not.toHaveBeenCalled();
  });

  test("refuses an inactive default usage purpose", async () => {
    settingRepo.usagePurposeActive.mockImplementationOnce(async () => false);
    const response = await put({
      mode: "on_demand",
      defaultUsagePurposeId: purposeId,
      active: true,
      weeklyTargets: [],
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: { code: "USAGE_PURPOSE_INACTIVE", message: "Usage purpose is inactive" },
    });
  });

  test("lets an inactive setting keep its inactive usage purpose", async () => {
    settingRepo.usagePurposeActive.mockImplementationOnce(async () => false);
    const response = await put({
      mode: "on_demand",
      defaultUsagePurposeId: purposeId,
      active: false,
      weeklyTargets: [],
    });

    expect(response.status).toBe(200);
  });

  test("answers 404 for a missing setting, branch, supply or usage purpose", async () => {
    settingRepo.find.mockImplementationOnce(async () => undefined);
    const missingSetting = await createTestApp().request(
      `/v1/branches/${branchId}/supply-settings/${supplyId}`,
    );
    const body = {
      mode: "on_demand",
      defaultUsagePurposeId: purposeId,
      active: true,
      weeklyTargets: [],
    };
    settingRepo.branchExists.mockImplementationOnce(async () => false);
    const missingBranch = await put(body);
    settingRepo.supplyExists.mockImplementationOnce(async () => false);
    const missingSupply = await put(body);
    settingRepo.usagePurposeActive.mockImplementationOnce(async () => undefined);
    const missingPurpose = await put(body);

    const codes = await Promise.all(
      [missingSetting, missingBranch, missingSupply, missingPurpose].map(async (response) => [
        response.status,
        (await response.json()).error.code,
      ]),
    );
    expect(codes).toEqual([
      [404, "BRANCH_SUPPLY_SETTING_NOT_FOUND"],
      [404, "BRANCH_NOT_FOUND"],
      [404, "SUPPLY_NOT_FOUND"],
      [404, "USAGE_PURPOSE_NOT_FOUND"],
    ]);
  });

  test("publishes list, get, and put operations in OpenAPI", async () => {
    const response = await createTestApp().request("/v1/openapi.json");
    const document = (await response.json()) as {
      paths: Record<string, Record<string, { operationId?: string }>>;
    };

    const listPath = document.paths["/v1/branches/{branchId}/supply-settings"];
    const detailPath = document.paths["/v1/branches/{branchId}/supply-settings/{supplyId}"];
    expect(listPath?.get.operationId).toBe("getBranchSupplySettings");
    expect(detailPath?.get.operationId).toBe("getBranchSupplySetting");
    expect(detailPath?.put.operationId).toBe("putBranchSupplySetting");
  });
});
