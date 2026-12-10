import { DB, type Executor } from "@/shared/infrastructure/database/client.js";
import { ReplenishmentsRepo } from "../replenishments.repo.js";

export function adjustReplenishmentItemTotalUseCase(
  replenishmentId: string,
  itemId: string,
  lineTotal: number,
  db: Executor = DB,
) {
  return new ReplenishmentsRepo(db).adjustItemTotal(replenishmentId, itemId, lineTotal);
}
