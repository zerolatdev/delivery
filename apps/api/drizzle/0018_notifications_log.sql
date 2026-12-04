CREATE TABLE "notifications"."notification_log" (
	"id" uuid PRIMARY KEY NOT NULL,
	"event_id" uuid NOT NULL,
	"account_id" uuid,
	"template_key" text NOT NULL,
	"status" text NOT NULL,
	"devices" integer NOT NULL,
	"ticket_id" text,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notification_log_event_template_account_uq" UNIQUE("event_id","template_key","account_id"),
	CONSTRAINT "notification_log_status_ck" CHECK ("notifications"."notification_log"."status" in ('sent', 'failed', 'no_devices'))
);
--> statement-breakpoint
CREATE INDEX "notification_log_account_id_idx" ON "notifications"."notification_log" USING btree ("account_id");