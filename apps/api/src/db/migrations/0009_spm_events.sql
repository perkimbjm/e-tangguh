CREATE TYPE "public"."affected_status" AS ENUM('meninggal', 'hilang', 'medis_darurat', 'medis_lanjut', 'selamat');--> statement-breakpoint
CREATE TABLE "disaster_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"fiscal_year_id" uuid NOT NULL,
	"name" text NOT NULL,
	"hazard_type_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"reported_at" timestamp with time zone NOT NULL,
	"location_text" text NOT NULL,
	"kelurahan_id" uuid,
	"location" geography(Point,4326),
	"emergency_declared_at" timestamp with time zone,
	"emergency_doc_file_id" uuid,
	"row_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "disaster_events_reported_after" CHECK ("disaster_events"."reported_at" >= "disaster_events"."occurred_at"),
	CONSTRAINT "disaster_events_declared_after" CHECK ("disaster_events"."emergency_declared_at" IS NULL OR "disaster_events"."emergency_declared_at" >= "disaster_events"."occurred_at"),
	CONSTRAINT "disaster_events_name_not_blank" CHECK (length(btrim("disaster_events"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "affected_persons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"fiscal_year_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"status" "affected_status" NOT NULL,
	"is_displaced" boolean DEFAULT false NOT NULL,
	"status_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"row_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "affected_persons_event_person_uq" UNIQUE("event_id","person_id")
);
--> statement-breakpoint
CREATE TABLE "affected_status_history" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"affected_person_id" uuid NOT NULL,
	"status" "affected_status" NOT NULL,
	"is_displaced" boolean NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"changed_by" uuid,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "event_officers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"fiscal_year_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"officer_record_id" uuid NOT NULL,
	"is_trc_klb" boolean DEFAULT false NOT NULL,
	"is_trc_pdb" boolean DEFAULT false NOT NULL,
	"is_ppe" boolean DEFAULT false NOT NULL,
	"is_ops" boolean DEFAULT false NOT NULL,
	"post_type" "post_type",
	"post_kecamatan_id" uuid,
	"post_kelurahan_id" uuid,
	"row_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "event_officers_event_officer_uq" UNIQUE("event_id","officer_record_id"),
	CONSTRAINT "event_officers_post" CHECK ("event_officers"."post_type" IS NULL OR "event_officers"."post_kecamatan_id" IS NOT NULL OR "event_officers"."post_kelurahan_id" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "disaster_events" ADD CONSTRAINT "disaster_events_fiscal_year_id_fiscal_years_id_fk" FOREIGN KEY ("fiscal_year_id") REFERENCES "public"."fiscal_years"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disaster_events" ADD CONSTRAINT "disaster_events_hazard_type_id_hazard_types_id_fk" FOREIGN KEY ("hazard_type_id") REFERENCES "public"."hazard_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disaster_events" ADD CONSTRAINT "disaster_events_kelurahan_id_regions_id_fk" FOREIGN KEY ("kelurahan_id") REFERENCES "public"."regions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disaster_events" ADD CONSTRAINT "disaster_events_emergency_doc_file_id_files_id_fk" FOREIGN KEY ("emergency_doc_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affected_persons" ADD CONSTRAINT "affected_persons_fiscal_year_id_fiscal_years_id_fk" FOREIGN KEY ("fiscal_year_id") REFERENCES "public"."fiscal_years"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affected_persons" ADD CONSTRAINT "affected_persons_event_id_disaster_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."disaster_events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affected_persons" ADD CONSTRAINT "affected_persons_person_id_persons_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."persons"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affected_status_history" ADD CONSTRAINT "affected_status_history_affected_person_id_affected_persons_id_fk" FOREIGN KEY ("affected_person_id") REFERENCES "public"."affected_persons"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affected_status_history" ADD CONSTRAINT "affected_status_history_changed_by_users_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_officers" ADD CONSTRAINT "event_officers_fiscal_year_id_fiscal_years_id_fk" FOREIGN KEY ("fiscal_year_id") REFERENCES "public"."fiscal_years"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_officers" ADD CONSTRAINT "event_officers_event_id_disaster_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."disaster_events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_officers" ADD CONSTRAINT "event_officers_officer_record_id_officer_records_id_fk" FOREIGN KEY ("officer_record_id") REFERENCES "public"."officer_records"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_officers" ADD CONSTRAINT "event_officers_post_kecamatan_id_regions_id_fk" FOREIGN KEY ("post_kecamatan_id") REFERENCES "public"."regions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_officers" ADD CONSTRAINT "event_officers_post_kelurahan_id_regions_id_fk" FOREIGN KEY ("post_kelurahan_id") REFERENCES "public"."regions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "disaster_events_fy_occurred_idx" ON "disaster_events" USING btree ("fiscal_year_id","occurred_at");--> statement-breakpoint
CREATE INDEX "affected_persons_fy_idx" ON "affected_persons" USING btree ("fiscal_year_id");--> statement-breakpoint
CREATE INDEX "affected_status_history_person_idx" ON "affected_status_history" USING btree ("affected_person_id","changed_at");