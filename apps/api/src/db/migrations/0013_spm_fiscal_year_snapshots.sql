CREATE TABLE "fiscal_year_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fiscal_year_id" uuid NOT NULL,
	"revision_no" smallint NOT NULL,
	"reason" text,
	"recap_json" jsonb NOT NULL,
	"archive_file_id" uuid NOT NULL,
	"sha256" "bytea" NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fiscal_year_snapshots_fy_rev_uq" UNIQUE("fiscal_year_id","revision_no")
);
--> statement-breakpoint
ALTER TABLE "fiscal_years" ADD COLUMN "revision_reason" text;--> statement-breakpoint
ALTER TABLE "fiscal_year_snapshots" ADD CONSTRAINT "fiscal_year_snapshots_fiscal_year_id_fiscal_years_id_fk" FOREIGN KEY ("fiscal_year_id") REFERENCES "public"."fiscal_years"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fiscal_year_snapshots" ADD CONSTRAINT "fiscal_year_snapshots_archive_file_id_files_id_fk" FOREIGN KEY ("archive_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fiscal_year_snapshots" ADD CONSTRAINT "fiscal_year_snapshots_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;