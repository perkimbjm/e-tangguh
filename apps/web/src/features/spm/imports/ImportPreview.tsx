import type { ImportPreview as Preview } from '@etangguh/shared';
import { useState } from 'react';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { errorsUrl } from './api';
import { ImportErrorsTable } from './ImportErrorsTable';
import { RegionMappingDialog } from './RegionMappingDialog';

const STATUS = { divalidasi: 'Divalidasi, menunggu konfirmasi', dikonfirmasi: 'Dikonfirmasi', dibatalkan: 'Dibatalkan' } as const;

export function ImportPreview({
  fy,
  p,
  busy,
  onMap,
  onConfirm,
  onCancel,
}: {
  fy: number;
  p: Preview;
  busy: boolean;
  onMap: (picked: { spelling: string; kelurahanId: string }[]) => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [mapping, setMapping] = useState(false);
  const [asking, setAsking] = useState(false);
  const pending = p.regionChoices.filter((c) => !c.chosenId);
  const open = p.status === 'divalidasi';
  // Form 5.A.2 tidak menambah warga: "berubah" = warga yang kerawanannya berubah.
  const hazard = p.formCode === '5.A.2';
  const stat = [
    ['Total baris', p.rowsTotal],
    ['Baru', p.rowsNew],
    [hazard ? 'Kerawanan berubah' : 'Berubah', p.rowsChanged],
    [hazard ? 'Kerawanan sama' : 'Sama (dilewati)', p.rowsUnchanged],
    ['Ditolak', p.rowsRejected],
  ] as const;
  return (
    <section aria-labelledby="judul-pratinjau" className="flex flex-col gap-4">
      <h2 id="judul-pratinjau" className="text-xl font-semibold">
        Pratinjau impor Form {p.formCode} — {STATUS[p.status]}
      </h2>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {stat.map(([k, v]) => (
          <div key={k} className="rounded border border-slate-300 p-3">
            <dt className="text-sm">{k}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {p.warnings.map((w) => (
        <p key={w} role="note" className="rounded border-l-4 border-amber-700 bg-amber-50 p-3">
          Peringatan: {w}
        </p>
      ))}
      {open && pending.length > 0 && (
        <p role="alert" className="rounded border-l-4 border-red-800 bg-red-50 p-3">
          {pending.length} ejaan kelurahan perlu dipilih padanannya sebelum konfirmasi.{' '}
          <button type="button" className="underline" onClick={() => setMapping(true)}>
            Pilih padanan
          </button>
        </p>
      )}
      {p.rowsRejected > 0 && (
        <a className="self-start text-blue-800 underline" href={errorsUrl(fy, p.id)}>
          Unduh daftar baris ditolak (.xlsx)
        </a>
      )}
      <ImportErrorsTable errors={p.errors} />
      {p.rowWarnings.length > 0 && (
        <details>
          <summary className="cursor-pointer">Peringatan per baris ({p.rowWarnings.length})</summary>
          <ul className="list-disc pl-6 text-sm">
            {p.rowWarnings.slice(0, 100).map((w) => (
              <li key={w.rowNumber}>
                Baris {w.rowNumber}: {w.warnings.join('; ')}
              </li>
            ))}
          </ul>
        </details>
      )}
      {open && (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy || pending.length > 0 || p.rowsNew + p.rowsChanged === 0}
            onClick={() => setAsking(true)}
            className="min-h-11 rounded bg-blue-800 px-4 text-white disabled:opacity-50"
          >
            Konfirmasi impor
          </button>
          <button type="button" disabled={busy} onClick={onCancel} className="min-h-11 rounded border border-slate-500 px-4">
            Batalkan
          </button>
        </div>
      )}
      <ConfirmDialog
        open={asking}
        title="Konfirmasi impor"
        message={`${p.rowsNew} baris baru dan ${p.rowsChanged} baris berubah akan disimpan. Baris ditolak tidak disimpan. Lanjutkan?`}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          onConfirm();
        }}
      />
      {mapping && (
        <RegionMappingDialog
          choices={p.regionChoices}
          busy={busy}
          onClose={() => setMapping(false)}
          onSubmit={(picked) => {
            setMapping(false);
            onMap(picked);
          }}
        />
      )}
    </section>
  );
}
