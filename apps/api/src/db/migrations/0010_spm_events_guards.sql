-- Kunci tahun final pada tabel kejadian (US4) dan riwayat status korban hanya-tambah.
CREATE TRIGGER disaster_events_year_lock
  BEFORE INSERT OR UPDATE OR DELETE ON disaster_events
  FOR EACH ROW EXECUTE FUNCTION spm_year_lock_trigger();
--> statement-breakpoint
CREATE TRIGGER affected_persons_year_lock
  BEFORE INSERT OR UPDATE OR DELETE ON affected_persons
  FOR EACH ROW EXECUTE FUNCTION spm_year_lock_trigger();
--> statement-breakpoint
CREATE TRIGGER event_officers_year_lock
  BEFORE INSERT OR UPDATE OR DELETE ON event_officers
  FOR EACH ROW EXECUTE FUNCTION spm_year_lock_trigger();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION affected_status_history_immutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'affected_status_history hanya-tambah: % ditolak', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER affected_status_history_no_change
  BEFORE UPDATE OR DELETE ON affected_status_history
  FOR EACH ROW EXECUTE FUNCTION affected_status_history_immutable();
