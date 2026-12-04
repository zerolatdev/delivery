CREATE TABLE "notifications"."push_device_challenges" (
	"token" text NOT NULL,
	"account_id" uuid NOT NULL,
	"installation_id" uuid NOT NULL,
	"platform" text NOT NULL,
	"code_hash" text NOT NULL,
	"sent_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "push_device_challenges_token_account_id_pk" PRIMARY KEY("token","account_id")
);
--> statement-breakpoint
CREATE INDEX "push_device_challenges_account_id_idx" ON "notifications"."push_device_challenges" USING btree ("account_id");