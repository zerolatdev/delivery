CREATE TABLE "dispatch"."courier_positions" (
	"courier_id" uuid NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"delivery_id" uuid NOT NULL,
	"location" extensions.geography(Point,4326) NOT NULL,
	"accuracy_m" real NOT NULL,
	"speed_mps" real,
	"heading_deg" real,
	CONSTRAINT "courier_positions_courier_id_recorded_at_pk" PRIMARY KEY("courier_id","recorded_at")
);
--> statement-breakpoint
ALTER TABLE "dispatch"."courier_positions" ADD CONSTRAINT "courier_positions_delivery_id_deliveries_id_fk" FOREIGN KEY ("delivery_id") REFERENCES "dispatch"."deliveries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "courier_positions_delivery_idx" ON "dispatch"."courier_positions" USING btree ("delivery_id","recorded_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "courier_positions_recorded_idx" ON "dispatch"."courier_positions" USING btree ("recorded_at");