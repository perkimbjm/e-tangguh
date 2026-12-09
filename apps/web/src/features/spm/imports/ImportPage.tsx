import { IMPORT_FORMS, type ImportFormCode } from '@etangguh/shared';
import { type FormEvent, useState } from 'react';
import { useToast } from '../../../components/Toast';
import { ApiError } from '../../../lib/api-client';
import { useFiscalYear } from '../../../lib/fiscal-year';
import { useSession } from '../../../lib/session';
import { templateUrl, useImport, useImportActions } from './api';
import { ImportPreview } from './ImportPreview';

const MAX_MB = 10;

/** Alur impor: unduh templat → unggah → pratinjau → pilih padanan wilayah → konfirmasi. */
export function ImportPage() {
  const { selected } = useFiscalYear();
  const fy = selected?.year;
  const toast = useToast();
  const { user } = useSession();
  // Form 5.A.5 (daftar petugas) hanya untuk BPBD.
  const forms = IMPORT_FORMS.filter((f) => f !== '5.A.5' || user?.role !== 'pendata_kelurahan');
  const [formCode, setFormCode] = useState<ImportFormCode>('5.A.1');
  const [file, setFile] = useState<File | null>(null);
  const [batchId, setBatchId] = useState<string | null>(null);
  const preview = useImport(fy, batchId);
  const { upload, mapRegions, confirm, cancel } = useImportActions(fy);
  const busy = upload.isPending || mapRegions.isPending || confirm.isPending || cancel.isPending;

  const fail = (e: unknown) => toast('galat', e instanceof ApiError ? e.message : 'Terjadi galat');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return;
    if (file.size > MAX_MB * 1024 * 1024) return toast('galat', `Berkas melebihi ${MAX_MB} MB`);
    try {
      const p = await upload.mutateAsync({ file, formCode });
      setBatchId(p.id);
    } catch (err) {
      fail(err);
    }
  };

  return (
    <section aria-labelledby="judul-impor" className="flex flex-col gap-6">
      <h1 id="judul-impor" className="text-2xl font-semibold">
        Impor lembar kerja {fy ? `TA ${fy}` : ''}
      </h1>
      {selected?.status === 'final' && <p role="alert">Tahun anggaran ini sudah final; impor tidak dapat dilakukan.</p>}
      <form onSubmit={submit} className="flex flex-col gap-3 rounded border border-slate-300 p-4" aria-label="Unggah berkas">
        <label className="flex max-w-xs flex-col gap-1 text-sm">
          Formulir
          <select
            className="min-h-11 rounded border border-slate-400 px-3"
            value={formCode}
            onChange={(e) => setFormCode(e.target.value as ImportFormCode)}
          >
            {forms.map((f) => (
              <option key={f} value={f}>
                Form {f}
              </option>
            ))}
          </select>
        </label>
        <a className="self-start text-blue-800 underline" href={templateUrl(formCode, fy)}>
          Unduh templat Form {formCode} (.xlsx)
        </a>
        <p className="text-sm text-slate-700">
          Format kolom NIK/KK sebagai teks agar digit tidak hilang. Tulis RT dan RW pada kolom alamat (mis. "RT 003 RW 002"). Berkas maks. {MAX_MB} MB;
          berkas tidak disimpan setelah divalidasi.
        </p>
        <label className="flex flex-col gap-1 text-sm">
          Berkas .xlsx
          <input
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="min-h-11"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        <button type="submit" disabled={!file || !fy || busy} className="min-h-11 self-start rounded bg-blue-800 px-4 text-white disabled:opacity-50">
          {upload.isPending ? 'Memvalidasi…' : 'Unggah dan validasi'}
        </button>
      </form>
      {preview.data && fy && (
        <ImportPreview
          fy={fy}
          p={preview.data}
          busy={busy}
          onMap={(choices) => mapRegions.mutateAsync({ id: preview.data!.id, input: { choices } }).catch(fail)}
          onConfirm={() =>
            confirm
              .mutateAsync(preview.data!.id)
              .then((p) => toast('sukses', `Impor dikonfirmasi: ${p.rowsNew} baru, ${p.rowsChanged} berubah`))
              .catch(fail)
          }
          onCancel={() =>
            cancel
              .mutateAsync(preview.data!.id)
              .then(() => toast('info', 'Impor dibatalkan'))
              .catch(fail)
          }
        />
      )}
    </section>
  );
}
