ALTER TABLE "replenishment_request_items" ADD COLUMN "supplier_id" uuid;--> statement-breakpoint
ALTER TABLE "replenishment_request_items" ADD CONSTRAINT "replenishment_request_items_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Existing lines are ordered from the article's first supplier by name.
UPDATE "replenishment_request_items" AS ri
SET "supplier_id" = (
  SELECT s."id"
  FROM "supply_suppliers" ss
  JOIN "suppliers" s ON s."id" = ss."supplier_id"
  WHERE ss."supply_id" = ri."supply_id"
  ORDER BY s."name", s."id"
  LIMIT 1
)
WHERE ri."supplier_id" IS NULL;
