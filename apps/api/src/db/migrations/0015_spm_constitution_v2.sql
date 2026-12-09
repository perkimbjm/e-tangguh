CREATE TYPE "public"."hazard_source" AS ENUM('kawasan', 'koreksi', 'impor');--> statement-breakpoint
DROP TABLE "form_definitions" CASCADE;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "is_encrypted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "fiscal_years" ADD COLUMN "form_set_version" text DEFAULT '2026.1' NOT NULL;--> statement-breakpoint
ALTER TABLE "fiscal_years" ADD COLUMN "anonymized_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "import_rows" ADD COLUMN "payload_enc" "bytea";--> statement-breakpoint
ALTER TABLE "resident_records" ADD COLUMN "home_location" geography(Point,4326);--> statement-breakpoint
ALTER TABLE "resident_records" ADD COLUMN "hazard_source" "hazard_source" DEFAULT 'kawasan' NOT NULL;--> statement-breakpoint
CREATE INDEX "resident_records_home_gist" ON "resident_records" USING gist ("home_location");
