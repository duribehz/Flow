-- Without a warehouse, shipments only copied the order; receipts now point at the order (0025).
ALTER TABLE "receipt_items" DROP CONSTRAINT "receipt_items_shipment_item_id_shipment_items_id_fk";--> statement-breakpoint
ALTER TABLE "receipts" DROP CONSTRAINT "receipts_shipment_id_shipments_id_fk";--> statement-breakpoint
DROP INDEX "receipt_items_receipt_shipment_item_unique";--> statement-breakpoint
DROP INDEX "receipts_shipment_unique";--> statement-breakpoint
ALTER TABLE "receipt_items" DROP COLUMN "shipment_item_id";--> statement-breakpoint
ALTER TABLE "receipts" DROP COLUMN "shipment_id";--> statement-breakpoint
DROP TABLE "shipment_items";--> statement-breakpoint
DROP TABLE "shipments";--> statement-breakpoint
DROP TYPE "public"."shipment_status";
