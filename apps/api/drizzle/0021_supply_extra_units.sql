CREATE TABLE "supply_units" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"supply_id" uuid NOT NULL,
	"unit_id" uuid NOT NULL,
	"base_quantity" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supply_units_base_quantity_check" CHECK ("supply_units"."base_quantity" between 1 and 9007199254740991)
);
--> statement-breakpoint
ALTER TABLE "inventory_count_items" ADD COLUMN "entry_unit_id" uuid;--> statement-breakpoint
ALTER TABLE "inventory_count_items" ADD COLUMN "entry_unit_base_quantity" bigint;--> statement-breakpoint
ALTER TABLE "receipt_items" ADD COLUMN "entry_unit_id" uuid;--> statement-breakpoint
ALTER TABLE "receipt_items" ADD COLUMN "entry_unit_base_quantity" bigint;--> statement-breakpoint
ALTER TABLE "replenishment_request_items" ADD COLUMN "entry_unit_id" uuid;--> statement-breakpoint
ALTER TABLE "replenishment_request_items" ADD COLUMN "entry_unit_base_quantity" bigint;--> statement-breakpoint
ALTER TABLE "supply_units" ADD CONSTRAINT "supply_units_supply_id_supplies_id_fk" FOREIGN KEY ("supply_id") REFERENCES "public"."supplies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supply_units" ADD CONSTRAINT "supply_units_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "supply_units_supply_unit_unique" ON "supply_units" USING btree ("supply_id","unit_id");--> statement-breakpoint
ALTER TABLE "inventory_count_items" ADD CONSTRAINT "inventory_count_items_entry_unit_id_units_id_fk" FOREIGN KEY ("entry_unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipt_items" ADD CONSTRAINT "receipt_items_entry_unit_id_units_id_fk" FOREIGN KEY ("entry_unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "replenishment_request_items" ADD CONSTRAINT "replenishment_request_items_entry_unit_id_units_id_fk" FOREIGN KEY ("entry_unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_count_items" ADD CONSTRAINT "inventory_count_items_entry_unit_check" CHECK (("inventory_count_items"."entry_unit_id" is null) = ("inventory_count_items"."entry_unit_base_quantity" is null) and ("inventory_count_items"."entry_unit_base_quantity" is null or "inventory_count_items"."entry_unit_base_quantity" > 0));--> statement-breakpoint
ALTER TABLE "receipt_items" ADD CONSTRAINT "receipt_items_entry_unit_check" CHECK (("receipt_items"."entry_unit_id" is null) = ("receipt_items"."entry_unit_base_quantity" is null) and ("receipt_items"."entry_unit_base_quantity" is null or "receipt_items"."entry_unit_base_quantity" > 0));--> statement-breakpoint
ALTER TABLE "replenishment_request_items" ADD CONSTRAINT "replenishment_request_items_entry_unit_check" CHECK (("replenishment_request_items"."entry_unit_id" is null) = ("replenishment_request_items"."entry_unit_base_quantity" is null) and ("replenishment_request_items"."entry_unit_base_quantity" is null or "replenishment_request_items"."entry_unit_base_quantity" > 0));