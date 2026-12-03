CREATE TABLE "coverage"."service_areas" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"boundary" extensions.geography(Polygon,4326) NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"fee_policy" jsonb NOT NULL,
	"detour_factor" numeric(3, 2) DEFAULT '1.35' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "service_areas_boundary_gist" ON "coverage"."service_areas" USING gist ("boundary");