CREATE SCHEMA "dispatch";
--> statement-breakpoint
CREATE TABLE "dispatch"."deliveries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"order_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"merchant_name" text NOT NULL,
	"pickup_point" extensions.geography(Point,4326) NOT NULL,
	"dropoff_point" extensions.geography(Point,4326) NOT NULL,
	"dropoff_reference" text NOT NULL,
	"dropoff_street" text,
	"dropoff_neighborhood" text,
	"cash_to_collect_cents" integer NOT NULL,
	"status" text NOT NULL,
	"courier_id" uuid,
	"version" integer NOT NULL,
	"opened_at" timestamp with time zone NOT NULL,
	"assigned_at" timestamp with time zone,
	"picked_up_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deliveries_status_ck" CHECK ("dispatch"."deliveries"."status" in ('OPEN', 'ASSIGNED', 'PICKED_UP', 'DELIVERED', 'FAILED', 'CANCELLED')),
	CONSTRAINT "deliveries_cash_ck" CHECK ("dispatch"."deliveries"."cash_to_collect_cents" >= 0),
	CONSTRAINT "deliveries_open_no_courier_ck" CHECK ("dispatch"."deliveries"."status" <> 'OPEN' or "dispatch"."deliveries"."courier_id" is null),
	CONSTRAINT "deliveries_taken_has_courier_ck" CHECK ("dispatch"."deliveries"."status" not in ('ASSIGNED', 'PICKED_UP', 'DELIVERED', 'FAILED') or "dispatch"."deliveries"."courier_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "dispatch"."delivery_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"delivery_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"from_status" text,
	"to_status" text NOT NULL,
	"actor_type" text NOT NULL,
	"actor_id" uuid,
	"reason_code" text,
	"note" text,
	"idempotency_key" text,
	"occurred_at" timestamp with time zone NOT NULL,
	CONSTRAINT "delivery_events_actor_ck" CHECK ("dispatch"."delivery_events"."actor_type" in ('courier', 'system', 'admin'))
);
--> statement-breakpoint
ALTER TABLE "dispatch"."delivery_events" ADD CONSTRAINT "delivery_events_delivery_id_deliveries_id_fk" FOREIGN KEY ("delivery_id") REFERENCES "dispatch"."deliveries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "deliveries_order_id_uq" ON "dispatch"."deliveries" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "deliveries_open_idx" ON "dispatch"."deliveries" USING btree ("opened_at") WHERE "dispatch"."deliveries"."status" = 'OPEN';--> statement-breakpoint
CREATE UNIQUE INDEX "deliveries_courier_active_uq" ON "dispatch"."deliveries" USING btree ("courier_id") WHERE "dispatch"."deliveries"."status" in ('ASSIGNED', 'PICKED_UP');--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_events_version_uq" ON "dispatch"."delivery_events" USING btree ("delivery_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_events_idempotency_uq" ON "dispatch"."delivery_events" USING btree ("delivery_id","idempotency_key") WHERE "dispatch"."delivery_events"."idempotency_key" is not null;--> statement-breakpoint
-- Línea de tiempo de la entrega: prueba de qué pasó (CLAUDE.md regla 13). REVOKE no protege: trigger de 0003.
create trigger delivery_events_append_only before update or delete on dispatch.delivery_events
  for each row execute function platform.forbid_mutation();
--> statement-breakpoint
create trigger delivery_events_no_truncate before truncate on dispatch.delivery_events
  for each statement execute function platform.forbid_mutation();
