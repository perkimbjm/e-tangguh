import { RECAP_FORMS, type RecapFormCode } from '@etangguh/shared';
import { useState } from 'react';
import { useFiscalYear } from '../../../lib/fiscal-year';
import { useRecap } from './api';
import { CellDrilldownDrawer } from './CellDrilldownDrawer';
import { RecapTable } from './RecapTable';

const TITLES: Record<RecapFormCode, string> = {
  '5.A.3': 'Kelompok warga menurut kelompok kerawanan',
  '5.A.4': 'Aparatur dan warga di kawasan rawan',
  '5.A.6': 'Warga dan petugas per jenis bencana',
};

export function RecapPage() {
  const { selected } = useFiscalYear();
  const fy = selected?.year;
  const [form, setForm] = useState<RecapFormCode>('5.A.3');
  const [cell, setCell] = useState<{ key: string; label: string } | null>(null);
  const q = useRecap(fy, form);
  return (
    <section aria-labelledby="judul-rekap" className="flex flex-col gap-4">
      <h1 id="judul-rekap" className="text-2xl font-semibold">
        Rekapitulasi {fy ? `TA ${fy}` : ''}
      </h1>
      <div role="tablist" aria-label="Formulir rekap" className="flex flex-wrap gap-2">
        {RECAP_FORMS.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={form === f}
            onClick={() => setForm(f)}
            className={`min-h-11 rounded border px-3 ${form === f ? 'border-blue-800 bg-blue-800 text-white' : 'border-slate-500'}`}
          >
            Form {f}: {TITLES[f]}
          </button>
        ))}
      </div>
      <p className="text-sm">Hanya data yang sudah disetujui dan aktif yang dihitung. Pilih angka untuk melihat penyusunnya (tercatat di log audit).</p>
      {q.isPending && fy && <p role="status">Menghitung…</p>}
      {q.isError && <p role="alert">Galat: {q.error.message}</p>}
      {q.data && <RecapTable table={q.data} onCell={(key, label) => setCell({ key, label })} />}
      {q.data && q.data.notes.length > 0 && (
        <ul className="list-disc pl-6 text-sm">
          {q.data.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {cell && fy && <CellDrilldownDrawer fy={fy} formCode={form} cellKey={cell.key} label={cell.label} onClose={() => setCell(null)} />}
    </section>
  );
}
