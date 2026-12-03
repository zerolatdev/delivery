CREATE SCHEMA "legal";
--> statement-breakpoint
CREATE TABLE "legal"."legal_documents" (
	"id" uuid PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"version" text NOT NULL,
	"is_draft" boolean NOT NULL,
	"content" text NOT NULL,
	"content_hash" text NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	CONSTRAINT "legal_documents_kind_ck" CHECK ("legal"."legal_documents"."kind" in ('terms', 'privacy_policy'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "legal_documents_kind_version_uq" ON "legal"."legal_documents" USING btree ("kind","version");