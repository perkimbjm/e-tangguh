-- Prinsip VII: data tahun anggaran berstatus final terkunci.
-- spm_assert_year_writable melempar galat bila tahun berstatus 'final'.
CREATE OR REPLACE FUNCTION spm_assert_year_writable(p_fiscal_year_id uuid) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_status fiscal_year_status;
  v_year smallint;
BEGIN
  IF p_fiscal_year_id IS NULL THEN
    RETURN;
  END IF;
  SELECT status, year INTO v_status, v_year FROM fiscal_years WHERE id = p_fiscal_year_id;
  IF v_status = 'final' THEN
    RAISE EXCEPTION 'Tahun anggaran % sudah final dan terkunci', v_year
      USING ERRCODE = 'object_not_in_prerequisite_state', HINT = 'spm_year_locked';
  END IF;
END;
$$;
--> statement-breakpoint
-- Fungsi pemicu umum untuk setiap tabel ber-fiscal_year_id. Dipasang pada migrasi tiap story:
--   CREATE TRIGGER <tabel>_year_lock BEFORE INSERT OR UPDATE OR DELETE ON <tabel>
--     FOR EACH ROW EXECUTE FUNCTION spm_year_lock_trigger();
CREATE OR REPLACE FUNCTION spm_year_lock_trigger() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    PERFORM spm_assert_year_writable(OLD.fiscal_year_id);
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    PERFORM spm_assert_year_writable(NEW.fiscal_year_id);
    RETURN NEW;
  END IF;
  RETURN OLD;
END;
$$;
--> statement-breakpoint
-- persons.birth_date tidak boleh di masa depan (CHECK dengan CURRENT_DATE tidak immutable).
CREATE OR REPLACE FUNCTION persons_birth_date_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.birth_date IS NOT NULL AND NEW.birth_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'Tanggal lahir tidak boleh di masa depan'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER persons_birth_date_guard
  BEFORE INSERT OR UPDATE OF birth_date ON persons
  FOR EACH ROW EXECUTE FUNCTION persons_birth_date_guard();
