import { and, asc, eq, inArray } from "drizzle-orm";

import type { Executor } from "@/infrastructure/database/client.js";
import { inTransaction } from "@/infrastructure/database/transaction.js";
import { branches } from "../../branches/schema/branches.js";
import { supplies } from "../../supplies/schema/supplies.js";
import { usagePurposes } from "../../usage-purposes/schema/usage-purposes.js";
import type { NewBranchSupplySetting } from "../entities/branch-supply-setting.js";
import type { BranchSupplySettingRepo } from "../interfaces/branch-supply-setting-repo.js";
import {
  branchSupplySettings,
  branchSupplyWeeklyTargets,
} from "../schema/branch-supply-settings.js";

export class DrizzleBranchSupplySettingRepo implements BranchSupplySettingRepo {
  constructor(private readonly conn: Executor) {}

  async findAll(branchId: string) {
    const settings = await this.conn
      .select()
      .from(branchSupplySettings)
      .where(eq(branchSupplySettings.branchId, branchId))
      .orderBy(asc(branchSupplySettings.supplyId));
    return withWeeklyTargets(this.conn, settings);
  }

  find(branchId: string, supplyId: string) {
    return findSetting(this.conn, branchId, supplyId);
  }

  save(setting: NewBranchSupplySetting) {
    return inTransaction(this.conn, async (tx) => {
      const fields = {
        mode: setting.mode,
        defaultUsagePurposeId: setting.defaultUsagePurposeId,
        active: setting.active,
      };
      const [saved] = await tx
        .insert(branchSupplySettings)
        .values({ branchId: setting.branchId, supplyId: setting.supplyId, ...fields })
        .onConflictDoUpdate({
          target: [branchSupplySettings.branchId, branchSupplySettings.supplyId],
          set: { ...fields, updatedAt: new Date() },
        })
        .returning({ id: branchSupplySettings.id });

      await tx
        .delete(branchSupplyWeeklyTargets)
        .where(eq(branchSupplyWeeklyTargets.branchSupplySettingId, saved!.id));
      if (setting.weeklyTargets.length > 0) {
        await tx.insert(branchSupplyWeeklyTargets).values(
          setting.weeklyTargets.map((target) => ({
            branchSupplySettingId: saved!.id,
            weekday: target.weekday,
            targetQuantity: target.targetQuantity,
          })),
        );
      }

      return (await findSetting(tx, setting.branchId, setting.supplyId))!;
    });
  }

  async branchExists(branchId: string) {
    const [branch] = await this.conn
      .select({ id: branches.id })
      .from(branches)
      .where(eq(branches.id, branchId));
    return Boolean(branch);
  }

  async supplyExists(supplyId: string) {
    const [supply] = await this.conn
      .select({ id: supplies.id })
      .from(supplies)
      .where(eq(supplies.id, supplyId));
    return Boolean(supply);
  }

  async usagePurposeActive(usagePurposeId: string) {
    const [purpose] = await this.conn
      .select({ active: usagePurposes.active })
      .from(usagePurposes)
      .where(eq(usagePurposes.id, usagePurposeId));
    return purpose?.active;
  }
}

async function findSetting(conn: Executor, branchId: string, supplyId: string) {
  const [setting] = await conn
    .select()
    .from(branchSupplySettings)
    .where(
      and(eq(branchSupplySettings.branchId, branchId), eq(branchSupplySettings.supplyId, supplyId)),
    );
  if (!setting) return undefined;
  const [withTargets] = await withWeeklyTargets(conn, [setting]);
  return withTargets;
}

async function withWeeklyTargets<T extends { id: string }>(conn: Executor, settings: T[]) {
  if (settings.length === 0) return [];

  const targets = await conn
    .select()
    .from(branchSupplyWeeklyTargets)
    .where(
      inArray(
        branchSupplyWeeklyTargets.branchSupplySettingId,
        settings.map((setting) => setting.id),
      ),
    )
    .orderBy(asc(branchSupplyWeeklyTargets.weekday));
  const targetsBySetting = Map.groupBy(targets, (target) => target.branchSupplySettingId);

  return settings.map((setting) => ({
    ...setting,
    weeklyTargets: (targetsBySetting.get(setting.id) ?? []).map(({ weekday, targetQuantity }) => ({
      weekday,
      targetQuantity,
    })),
  }));
}
