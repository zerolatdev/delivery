CREATE TABLE "identity"."consent_evidence" (
	"consent_id" uuid PRIMARY KEY NOT NULL,
	"ip" "inet",
	"user_agent" text
);
--> statement-breakpoint
CREATE TABLE "identity"."consents" (
	"id" uuid PRIMARY KEY NOT NULL,
	"account_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"granted" boolean NOT NULL,
	"legal_document_id" uuid,
	"legal_document_hash" text,
	"source" text NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	CONSTRAINT "consents_purpose_ck" CHECK ("identity"."consents"."purpose" in ('terms', 'privacy_policy', 'marketing')),
	CONSTRAINT "consents_source_ck" CHECK ("identity"."consents"."source" in ('mobile', 'web')),
	CONSTRAINT "consents_legal_document_ck" CHECK (("identity"."consents"."purpose" = 'marketing') = ("identity"."consents"."legal_document_id" is null and "identity"."consents"."legal_document_hash" is null))
);
--> statement-breakpoint
ALTER TABLE "identity"."consent_evidence" ADD CONSTRAINT "consent_evidence_consent_id_consents_id_fk" FOREIGN KEY ("consent_id") REFERENCES "identity"."consents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."consents" ADD CONSTRAINT "consents_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "identity"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consents_account_idx" ON "identity"."consents" USING btree ("account_id","occurred_at","id");