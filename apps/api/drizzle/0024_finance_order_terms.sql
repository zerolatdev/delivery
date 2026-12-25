CREATE TABLE "finance"."commission_rates" (
	"id" uuid PRIMARY KEY NOT NULL,
	"store_id" uuid,
	"rate_bps" integer NOT NULL,
	"valid_from" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "commission_rates_store_from_uq" UNIQUE NULLS NOT DISTINCT("store_id","valid_from"),
	CONSTRAINT "commission_rates_bps_ck" CHECK ("finance"."commission_rates"."rate_bps" between 0 and 10000)
);
--> statement-breakpoint
CREATE TABLE "finance"."order_terms" (
	"order_id" uuid PRIMARY KEY NOT NULL,
	"store_id" uuid NOT NULL,
	"subtotal_cents" integer NOT NULL,
	"delivery_fee_cents" integer NOT NULL,
	"commission_bps" integer NOT NULL,
	"commission_cents" integer NOT NULL,
	"merchant_payout_cents" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_terms_amounts_ck" CHECK ("finance"."order_terms"."delivery_fee_cents" >= 0 and "finance"."order_terms"."commission_cents" >= 0 and "finance"."order_terms"."merchant_payout_cents" >= 0 and "finance"."order_terms"."commission_cents" + "finance"."order_terms"."merchant_payout_cents" = "finance"."order_terms"."subtotal_cents")
);
--> statement-breakpoint
create trigger commission_rates_append_only before update or delete on finance.commission_rates
  for each row execute function platform.forbid_mutation();
--> statement-breakpoint
create trigger commission_rates_no_truncate before truncate on finance.commission_rates
  for each statement execute function platform.forbid_mutation();
--> statement-breakpoint
create trigger order_terms_append_only before update or delete on finance.order_terms
  for each row execute function platform.forbid_mutation();
--> statement-breakpoint
create trigger order_terms_no_truncate before truncate on finance.order_terms
  for each statement execute function platform.forbid_mutation();
--> statement-breakpoint
-- Comisión general inicial: 10 % de la comida, IVA incluido hasta que lo confirme un contador (D11).
insert into finance.commission_rates (id, store_id, rate_bps, valid_from)
values ('0195f0a0-0000-7000-8000-00000000f001', null, 1000, '2026-01-01T00:00:00Z');
