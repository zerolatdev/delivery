CREATE TABLE "identity"."account_roles" (
	"account_id" uuid NOT NULL,
	"role" text NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	"decided_by" uuid,
	CONSTRAINT "account_roles_account_id_role_pk" PRIMARY KEY("account_id","role"),
	CONSTRAINT "account_roles_role_ck" CHECK ("identity"."account_roles"."role" in ('customer', 'merchant', 'courier', 'admin')),
	CONSTRAINT "account_roles_status_ck" CHECK ("identity"."account_roles"."status" in ('pending', 'approved', 'rejected', 'suspended', 'revoked'))
);
--> statement-breakpoint
CREATE TABLE "identity"."accounts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" text,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"activated_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "accounts_status_ck" CHECK ("identity"."accounts"."status" in ('pending', 'active', 'deleted'))
);
--> statement-breakpoint
ALTER TABLE "identity"."account_roles" ADD CONSTRAINT "account_roles_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "identity"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "accounts_email_uq" ON "identity"."accounts" USING btree ("email");