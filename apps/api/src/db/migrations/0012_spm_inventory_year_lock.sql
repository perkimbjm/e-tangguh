-- Kunci tahun final pada tabel inventaris (US5).
CREATE TRIGGER equipment_year_lock
  BEFORE INSERT OR UPDATE OR DELETE ON equipment
  FOR EACH ROW EXECUTE FUNCTION spm_year_lock_trigger();
--> statement-breakpoint
CREATE TRIGGER logistics_stock_year_lock
  BEFORE INSERT OR UPDATE OR DELETE ON logistics_stock
  FOR EACH ROW EXECUTE FUNCTION spm_year_lock_trigger();
