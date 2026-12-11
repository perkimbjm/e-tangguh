-- Anonimisasi setelah masa simpan (T135) mengubah baris tahun final dan arsip finalisasi.
-- Pengecualian hanya berlaku di transaksi yang memasang `SET LOCAL spm.anonymizing = 'on'`
-- (dipakai RetentionService saja); di luar itu kunci tahun dan arsip hanya-tambah tetap utuh.
CREATE OR REPLACE FUNCTION spm_assert_year_writable(p_fiscal_year_id uuid) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_status fiscal_year_status;
  v_year smallint;
BEGIN
  IF p_fiscal_year_id IS NULL THEN
    RETURN;
  END IF;
  IF current_setting('spm.anonymizing', true) = 'on' THEN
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
-- Arsip tetap hanya-tambah; satu-satunya perubahan yang diizinkan adalah penggantian berkas
-- arsip dengan arsip rekapitulasi saat anonimisasi (recap_json, revisi, dan alasan tidak berubah).
CREATE OR REPLACE FUNCTION fiscal_year_snapshots_immutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND current_setting('spm.anonymizing', true) = 'on'
     AND NEW.id = OLD.id
     AND NEW.fiscal_year_id = OLD.fiscal_year_id
     AND NEW.revision_no = OLD.revision_no
     AND NEW.reason IS NOT DISTINCT FROM OLD.reason
     AND NEW.recap_json = OLD.recap_json
     AND NEW.created_by IS NOT DISTINCT FROM OLD.created_by
     AND NEW.created_at = OLD.created_at THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'fiscal_year_snapshots hanya-tambah: % ditolak', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;
