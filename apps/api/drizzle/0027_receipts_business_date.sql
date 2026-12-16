ALTER TABLE "receipts" ADD COLUMN "business_date" date;--> statement-breakpoint
UPDATE "receipts" SET "business_date" = "inventory_days"."business_date" FROM "inventory_days" WHERE "inventory_days"."id" = "receipts"."inventory_day_id";--> statement-breakpoint
ALTER TABLE "receipts" ALTER COLUMN "business_date" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "receipts_branch_date_idx" ON "receipts" USING btree ("branch_id","business_date");
