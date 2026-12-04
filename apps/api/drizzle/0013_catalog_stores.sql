CREATE SCHEMA "catalog";
--> statement-breakpoint
CREATE TABLE "catalog"."stores" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_account_id" uuid NOT NULL,
	"vertical" text NOT NULL,
	"status" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"location" extensions.geography(Point,4326) NOT NULL,
	"prep_time_minutes" integer NOT NULL,
	"minimum_order_cents" integer,
	"schedule" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"paused_until" timestamp with time zone,
	"menu_version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stores_vertical_ck" CHECK ("catalog"."stores"."vertical" in ('restaurant')),
	CONSTRAINT "stores_status_ck" CHECK ("catalog"."stores"."status" in ('draft', 'active', 'suspended')),
	CONSTRAINT "stores_minimum_order_ck" CHECK ("catalog"."stores"."minimum_order_cents" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "stores_owner_uq" ON "catalog"."stores" USING btree ("owner_account_id");