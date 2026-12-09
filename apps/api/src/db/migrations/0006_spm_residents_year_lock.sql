-- Kunci tahun final (spm_year_lock_trigger dari 0004) pada tabel US1 ber-fiscal_year_id.
CREATE TRIGGER hazard_zones_year_lock
  BEFORE INSERT OR UPDATE OR DELETE ON hazard_zones
  FOR EACH ROW EXECUTE FUNCTION spm_year_lock_trigger();
--> statement-breakpoint
CREATE TRIGGER resident_records_year_lock
  BEFORE INSERT OR UPDATE OR DELETE ON resident_records
  FOR EACH ROW EXECUTE FUNCTION spm_year_lock_trigger();
--> statement-breakpoint
CREATE TRIGGER import_batches_year_lock
  BEFORE INSERT OR UPDATE OR DELETE ON import_batches
  FOR EACH ROW EXECUTE FUNCTION spm_year_lock_trigger();
