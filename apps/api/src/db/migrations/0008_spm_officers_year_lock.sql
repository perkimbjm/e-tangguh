-- Kunci tahun final (spm_year_lock_trigger dari 0004) pada officer_records (US3).
CREATE TRIGGER officer_records_year_lock
  BEFORE INSERT OR UPDATE OR DELETE ON officer_records
  FOR EACH ROW EXECUTE FUNCTION spm_year_lock_trigger();
