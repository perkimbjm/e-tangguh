CREATE TYPE "public"."employment_status" AS ENUM('pns', 'tni', 'polri', 'satlinmas', 'kontrak', 'non_aparatur');--> statement-breakpoint
CREATE TYPE "public"."officer_position" AS ENUM('kasi_trantibumlinmas', 'babinsa', 'bhabinkamtibmas', 'linmas', 'relawan', 'lainnya');--> statement-breakpoint
CREATE TYPE "public"."post_type" AS ENUM('posko', 'pos_lapangan');--> statement-breakpoint
CREATE TABLE "officer_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"fiscal_year_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"volunteer_id" uuid,
	"position" "officer_position" NOT NULL,
	"employment_status" "employment_status" NOT NULL,
	"duty_kelurahan_id" uuid,
	"certifications" text,
	"is_trc_klb" boolean DEFAULT false NOT NULL,
	"is_trc_pdb" boolean DEFAULT false NOT NULL,
	"is_ppe" boolean DEFAULT false NOT NULL,
	"is_ops" boolean DEFAULT false NOT NULL,
	"post_type" "post_type",
	"post_kelurahan_id" uuid,
	"hazard_mask" smallint DEFAULT 0 NOT NULL,
	"note" text,
	"family_id" uuid,
	"address_enc" "bytea",
	"is_poor" boolean,
	"has_special_needs" boolean,
	"special_needs_enc" "bytea",
	"import_batch_id" uuid,
	"row_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "officer_records_fy_person_uq" UNIQUE("fiscal_year_id","person_id"),
	CONSTRAINT "officer_records_mask_range" CHECK ("officer_records"."hazard_mask" BETWEEN 0 AND 1023),
	CONSTRAINT "officer_records_duty" CHECK ("officer_records"."position" = 'lainnya' OR "officer_records"."duty_kelurahan_id" IS NOT NULL),
	CONSTRAINT "officer_records_post" CHECK ("officer_records"."post_type" IS NULL OR "officer_records"."post_kelurahan_id" IS NOT NULL),
	CONSTRAINT "officer_records_employment" CHECK (CASE "officer_records"."position"
        WHEN 'kasi_trantibumlinmas' THEN "officer_records"."employment_status" = 'pns'
        WHEN 'babinsa' THEN "officer_records"."employment_status" = 'tni'
        WHEN 'bhabinkamtibmas' THEN "officer_records"."employment_status" = 'polri'
        WHEN 'linmas' THEN "officer_records"."employment_status" = 'satlinmas'
        WHEN 'relawan' THEN "officer_records"."employment_status" = 'non_aparatur'
        ELSE TRUE END),
	CONSTRAINT "officer_records_special_needs" CHECK ("officer_records"."has_special_needs" IS NOT TRUE OR "officer_records"."special_needs_enc" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "officer_records" ADD CONSTRAINT "officer_records_fiscal_year_id_fiscal_years_id_fk" FOREIGN KEY ("fiscal_year_id") REFERENCES "public"."fiscal_years"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "officer_records" ADD CONSTRAINT "officer_records_person_id_persons_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."persons"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "officer_records" ADD CONSTRAINT "officer_records_duty_kelurahan_id_regions_id_fk" FOREIGN KEY ("duty_kelurahan_id") REFERENCES "public"."regions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "officer_records" ADD CONSTRAINT "officer_records_post_kelurahan_id_regions_id_fk" FOREIGN KEY ("post_kelurahan_id") REFERENCES "public"."regions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "officer_records" ADD CONSTRAINT "officer_records_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "officer_records" ADD CONSTRAINT "officer_records_import_batch_id_import_batches_id_fk" FOREIGN KEY ("import_batch_id") REFERENCES "public"."import_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "officer_records_duty_idx" ON "officer_records" USING btree ("fiscal_year_id","duty_kelurahan_id");