CREATE TABLE "customers"."addresses" (
	"id" uuid PRIMARY KEY NOT NULL,
	"account_id" uuid NOT NULL,
	"label" text NOT NULL,
	"location" extensions.geography(Point,4326) NOT NULL,
	"reference" text NOT NULL,
	"street" text,
	"neighborhood" text,
	"is_default" boolean DEFAULT false NOT NULL,
	"idempotency_key" text NOT NULL,
	"idempotency_fingerprint" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "addresses_account_live_idx" ON "customers"."addresses" USING btree ("account_id") WHERE deleted_at is null;--> statement-breakpoint
CREATE UNIQUE INDEX "addresses_one_default_uq" ON "customers"."addresses" USING btree ("account_id") WHERE is_default and deleted_at is null;--> statement-breakpoint
CREATE UNIQUE INDEX "addresses_idempotency_uq" ON "customers"."addresses" USING btree ("account_id","idempotency_key");