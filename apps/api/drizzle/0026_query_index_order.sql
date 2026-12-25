DROP INDEX "dispatch"."courier_positions_delivery_idx";--> statement-breakpoint
DROP INDEX "orders"."orders_customer_created_idx";--> statement-breakpoint
CREATE INDEX "courier_positions_delivery_idx" ON "dispatch"."courier_positions" USING btree ("delivery_id","recorded_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "orders_customer_created_idx" ON "orders"."orders" USING btree ("customer_id","created_at" DESC NULLS FIRST,"id" DESC NULLS FIRST);