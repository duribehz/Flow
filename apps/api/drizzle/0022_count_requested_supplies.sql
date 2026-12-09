CREATE TABLE "inventory_count_requested_supplies" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"inventory_count_id" uuid NOT NULL,
	"supply_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "inventory_count_requested_supplies" ADD CONSTRAINT "inventory_count_requested_supplies_inventory_count_id_inventory_counts_id_fk" FOREIGN KEY ("inventory_count_id") REFERENCES "public"."inventory_counts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_count_requested_supplies" ADD CONSTRAINT "inventory_count_requested_supplies_supply_id_supplies_id_fk" FOREIGN KEY ("supply_id") REFERENCES "public"."supplies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_count_requested_supplies_unique" ON "inventory_count_requested_supplies" USING btree ("inventory_count_id","supply_id");