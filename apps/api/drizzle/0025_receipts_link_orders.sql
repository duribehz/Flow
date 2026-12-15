-- Receipts hang from their order directly; copy the link that went through the shipment.
ALTER TABLE "receipt_items" ADD COLUMN "replenishment_request_item_id" uuid;--> statement-breakpoint
ALTER TABLE "receipts" ADD COLUMN "replenishment_request_id" uuid;--> statement-breakpoint
UPDATE "receipts" SET "replenishment_request_id" = "shipments"."replenishment_request_id" FROM "shipments" WHERE "shipments"."id" = "receipts"."shipment_id";--> statement-breakpoint
UPDATE "receipt_items" SET "replenishment_request_item_id" = "shipment_items"."replenishment_request_item_id" FROM "shipment_items" WHERE "shipment_items"."id" = "receipt_items"."shipment_item_id";--> statement-breakpoint
ALTER TABLE "receipt_items" ALTER COLUMN "replenishment_request_item_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "receipts" ALTER COLUMN "replenishment_request_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "receipt_items" ADD CONSTRAINT "receipt_items_replenishment_request_item_id_replenishment_request_items_id_fk" FOREIGN KEY ("replenishment_request_item_id") REFERENCES "public"."replenishment_request_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_replenishment_request_id_replenishment_requests_id_fk" FOREIGN KEY ("replenishment_request_id") REFERENCES "public"."replenishment_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "receipt_items_receipt_request_item_unique" ON "receipt_items" USING btree ("receipt_id","replenishment_request_item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "receipts_replenishment_request_unique" ON "receipts" USING btree ("replenishment_request_id");
