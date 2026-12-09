import { useId } from 'react';
import { useFiscalYear } from '../lib/fiscal-year';

const STATUS_LABEL = { terbuka: 'terbuka', final: 'final (terkunci)', revisi: 'revisi' } as const;

/** Pemilih tahun anggaran aktif; status ditulis sebagai teks. */
export function FiscalYearSwitcher() {
  const { years, selected, select } = useFiscalYear();
  const id = useId();
  if (years.length === 0) return <span className="text-sm">Belum ada tahun anggaran</span>;
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm">
        Tahun anggaran
      </label>
      <select
        id={id}
        value={selected?.year ?? ''}
        onChange={(e) => select(Number(e.target.value))}
        className="min-h-11 rounded border border-slate-400 bg-white px-2 text-slate-900"
      >
        {years.map((y) => (
          <option key={y.id} value={y.year}>
            {y.year} — {STATUS_LABEL[y.status]}
            {y.revisionNo > 0 ? ` rev. ${y.revisionNo}` : ''}
          </option>
        ))}
      </select>
    </div>
  );
}
