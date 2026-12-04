CREATE TABLE "dispatch"."availability_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"courier_id" uuid NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "availability_sessions_range_ck" CHECK ("dispatch"."availability_sessions"."ended_at" is null or "dispatch"."availability_sessions"."ended_at" >= "dispatch"."availability_sessions"."started_at")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "availability_sessions_open_uq" ON "dispatch"."availability_sessions" USING btree ("courier_id") WHERE "dispatch"."availability_sessions"."ended_at" is null;