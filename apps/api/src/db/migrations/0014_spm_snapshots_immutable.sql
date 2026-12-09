-- Arsip finalisasi hanya-tambah.
CREATE OR REPLACE FUNCTION fiscal_year_snapshots_immutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'fiscal_year_snapshots hanya-tambah: % ditolak', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER fiscal_year_snapshots_no_change
  BEFORE UPDATE OR DELETE ON fiscal_year_snapshots
  FOR EACH ROW EXECUTE FUNCTION fiscal_year_snapshots_immutable();
