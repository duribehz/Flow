ALTER TABLE "receipts" DROP CONSTRAINT "receipts_inventory_day_id_inventory_days_id_fk";
--> statement-breakpoint
DROP INDEX "receipts_inventory_day_id_idx";--> statement-breakpoint
ALTER TABLE "receipts" DROP COLUMN "inventory_day_id";--> statement-breakpoint
-- Receipts used to open the branch's day; those days have nothing counted on them.
DELETE FROM "inventory_days" WHERE NOT EXISTS (SELECT 1 FROM "inventory_counts" WHERE "inventory_counts"."inventory_day_id" = "inventory_days"."id") AND NOT EXISTS (SELECT 1 FROM "branch_transfers" WHERE "branch_transfers"."accepted_inventory_day_id" = "inventory_days"."id");
