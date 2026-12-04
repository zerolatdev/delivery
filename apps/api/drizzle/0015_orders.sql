CREATE SCHEMA "orders";
--> statement-breakpoint
CREATE TABLE "orders"."order_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"order_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"type" text NOT NULL,
	"from_status" text,
	"to_status" text NOT NULL,
	"actor_type" text NOT NULL,
	"actor_id" uuid,
	"reason_code" text,
	"note" text,
	"payload" jsonb NOT NULL,
	"idempotency_key" text,
	"occurred_at" timestamp with time zone NOT NULL,
	CONSTRAINT "order_events_type_ck" CHECK ("orders"."order_events"."type" in ('place', 'merchant.accept', 'merchant.reject', 'customer.cancel', 'system.merchant_timeout', 'merchant.mark_ready', 'merchant.cancel', 'merchant.update_eta', 'admin.cancel', 'courier.confirm_pickup', 'courier.confirm_delivery', 'courier.report_failure', 'admin.resolve_failure', 'dispatch.courier_assigned', 'dispatch.courier_unassigned')),
	CONSTRAINT "order_events_to_status_ck" CHECK ("orders"."order_events"."to_status" in ('PLACED', 'ACCEPTED', 'READY_FOR_PICKUP', 'PICKED_UP', 'DELIVERED', 'DELIVERY_FAILED', 'REJECTED', 'CANCELLED')),
	CONSTRAINT "order_events_actor_ck" CHECK ("orders"."order_events"."actor_type" in ('customer', 'merchant', 'courier', 'admin', 'system'))
);
--> statement-breakpoint
CREATE TABLE "orders"."order_lines" (
	"order_id" uuid NOT NULL,
	"line_no" integer NOT NULL,
	"product_id" uuid NOT NULL,
	"name_snapshot" text NOT NULL,
	"unit_price_cents" integer NOT NULL,
	"quantity" integer NOT NULL,
	"options" jsonb NOT NULL,
	"line_total_cents" integer NOT NULL,
	"note" text,
	CONSTRAINT "order_lines_order_id_line_no_pk" PRIMARY KEY("order_id","line_no"),
	CONSTRAINT "order_lines_quantity_ck" CHECK ("orders"."order_lines"."quantity" between 1 and 50),
	CONSTRAINT "order_lines_amounts_ck" CHECK ("orders"."order_lines"."unit_price_cents" >= 0 and "orders"."order_lines"."line_total_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "orders"."orders" (
	"id" uuid PRIMARY KEY NOT NULL,
	"customer_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"store_name" text NOT NULL,
	"vertical" text NOT NULL,
	"status" text NOT NULL,
	"seq" integer NOT NULL,
	"payment_method" text NOT NULL,
	"cash_change_for_cents" integer,
	"subtotal_cents" integer NOT NULL,
	"delivery_fee_cents" integer NOT NULL,
	"service_fee_cents" integer NOT NULL,
	"discount_cents" integer NOT NULL,
	"total_cents" integer NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"delivery_address" jsonb NOT NULL,
	"delivery_point" extensions.geography(Point,4326) NOT NULL,
	"customer_note" text,
	"merchant_response_due_at" timestamp with time zone,
	"estimated_ready_at" timestamp with time zone,
	"idempotency_key" text NOT NULL,
	"request_hash" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_status_ck" CHECK ("orders"."orders"."status" in ('PLACED', 'ACCEPTED', 'READY_FOR_PICKUP', 'PICKED_UP', 'DELIVERED', 'DELIVERY_FAILED', 'REJECTED', 'CANCELLED')),
	CONSTRAINT "orders_vertical_ck" CHECK ("orders"."orders"."vertical" in ('restaurant')),
	CONSTRAINT "orders_payment_method_ck" CHECK ("orders"."orders"."payment_method" = 'cash'),
	CONSTRAINT "orders_currency_ck" CHECK ("orders"."orders"."currency" = 'USD'),
	CONSTRAINT "orders_seq_ck" CHECK ("orders"."orders"."seq" >= 1),
	CONSTRAINT "orders_amounts_ck" CHECK ("orders"."orders"."subtotal_cents" >= 0 and "orders"."orders"."delivery_fee_cents" >= 0 and "orders"."orders"."service_fee_cents" >= 0 and "orders"."orders"."discount_cents" >= 0 and "orders"."orders"."total_cents" >= 0),
	CONSTRAINT "orders_total_ck" CHECK ("orders"."orders"."total_cents" = "orders"."orders"."subtotal_cents" + "orders"."orders"."delivery_fee_cents" + "orders"."orders"."service_fee_cents" - "orders"."orders"."discount_cents"),
	CONSTRAINT "orders_cash_change_ck" CHECK ("orders"."orders"."cash_change_for_cents" is null or "orders"."orders"."cash_change_for_cents" >= "orders"."orders"."total_cents")
);
--> statement-breakpoint
ALTER TABLE "orders"."order_events" ADD CONSTRAINT "order_events_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "orders"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders"."order_lines" ADD CONSTRAINT "order_lines_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "orders"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "order_events_seq_uq" ON "orders"."order_events" USING btree ("order_id","seq");--> statement-breakpoint
CREATE UNIQUE INDEX "order_events_idempotency_uq" ON "orders"."order_events" USING btree ("order_id","idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX "orders_customer_idempotency_uq" ON "orders"."orders" USING btree ("customer_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "orders_store_status_idx" ON "orders"."orders" USING btree ("store_id","status","created_at");--> statement-breakpoint
CREATE INDEX "orders_customer_created_idx" ON "orders"."orders" USING btree ("customer_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "orders_response_due_idx" ON "orders"."orders" USING btree ("merchant_response_due_at") WHERE "orders"."orders"."status" = 'PLACED';