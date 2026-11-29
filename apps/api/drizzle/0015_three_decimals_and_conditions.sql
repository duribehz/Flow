-- Receipt condition uses the incident type catalog (+ "good"). "not_arrived" becomes "missing".
ALTER TABLE "receipt_items" DROP CONSTRAINT IF EXISTS "receipt_items_quantities_check";--> statement-breakpoint
ALTER TABLE "receipt_items" ALTER COLUMN "condition" DROP DEFAULT;--> statement-breakpoint
CREATE TYPE "public"."receipt_item_condition_new" AS ENUM('good', 'missing', 'damaged', 'excess', 'expired', 'incorrect', 'other');--> statement-breakpoint
ALTER TABLE "receipt_items" ALTER COLUMN "condition" TYPE "public"."receipt_item_condition_new" USING (CASE WHEN "condition"::text = 'not_arrived' THEN 'missing' ELSE "condition"::text END)::"public"."receipt_item_condition_new";--> statement-breakpoint
DROP TYPE "public"."receipt_item_condition";--> statement-breakpoint
ALTER TYPE "public"."receipt_item_condition_new" RENAME TO "receipt_item_condition";--> statement-breakpoint
ALTER TABLE "receipt_items" ALTER COLUMN "condition" SET DEFAULT 'good';--> statement-breakpoint
ALTER TABLE "receipt_items" ADD CONSTRAINT "receipt_items_quantities_check" CHECK ("expected_quantity" between 0 and 9007199254740991 and "received_quantity" between 0 and 9007199254740991 and "unit_price_at_receipt" between 0 and 9007199254740991 and "received_amount" between 0 and 9007199254740991);--> statement-breakpoint
-- Stored quantities move from hundredths to thousandths (x10). Money columns are unchanged.
UPDATE "branch_transfer_items" SET "quantity" = "quantity" * 10;--> statement-breakpoint
UPDATE "purchase_order_items" SET "ordered_quantity" = "ordered_quantity" * 10, "received_quantity" = "received_quantity" * 10;--> statement-breakpoint
UPDATE "shipment_items" SET "planned_quantity" = "planned_quantity" * 10, "shipped_quantity" = "shipped_quantity" * 10;--> statement-breakpoint
UPDATE "inventory_count_items" SET "opening_quantity" = "opening_quantity" * 10, "received_quantity" = "received_quantity" * 10, "closing_quantity" = "closing_quantity" * 10;--> statement-breakpoint
UPDATE "inventory_movements" SET "quantity" = "quantity" * 10;--> statement-breakpoint
UPDATE "replenishment_request_items" SET "suggested_quantity" = "suggested_quantity" * 10, "requested_quantity" = "requested_quantity" * 10, "fulfilled_quantity" = "fulfilled_quantity" * 10;--> statement-breakpoint
UPDATE "receipt_items" SET "expected_quantity" = "expected_quantity" * 10, "received_quantity" = "received_quantity" * 10;--> statement-breakpoint
UPDATE "branch_supply_weekly_targets" SET "target_quantity" = "target_quantity" * 10;
