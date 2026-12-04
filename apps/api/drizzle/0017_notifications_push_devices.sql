CREATE SCHEMA "notifications";
--> statement-breakpoint
CREATE TABLE "notifications"."push_devices" (
	"token" text PRIMARY KEY NOT NULL,
	"account_id" uuid NOT NULL,
	"installation_id" uuid NOT NULL,
	"platform" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_devices_platform_ck" CHECK ("notifications"."push_devices"."platform" in ('ios', 'android'))
);
--> statement-breakpoint
CREATE INDEX "push_devices_account_id_idx" ON "notifications"."push_devices" USING btree ("account_id");