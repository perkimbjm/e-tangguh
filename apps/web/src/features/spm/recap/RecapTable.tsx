import type { RecapTable as Table } from '@etangguh/shared';

/** Tabel rekap; setiap angka adalah tombol penelusuran ke daftar penyusunnya. */
export function RecapTable({ table, onCell }: { table: Table; onCell: (cellKey: string, label: string) => void }) {
  return (
    <div className="overflow-x-auto rounded border border-slate-300" role="region" aria-label={`Rekap Form ${table.formCode}`} tabIndex={0}>
      <table className="min-w-full border-collapse text-sm">
        <caption className="sr-only">
          Rekapitulasi Form {table.formCode} tahun anggaran {table.year}. Pilih angka untuk melihat penyusunnya.
        </caption>
        <thead className="bg-slate-100">
          <tr>
            {table.columns.map((c) => (
              <th key={c.key} scope="col" className={`px-2 py-2 font-semibold ${c.kind === 'count' ? 'text-right' : 'text-left'}`}>
                <span className="block text-xs text-slate-600">{c.number}</span>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.length === 0 && (
            <tr>
              <td colSpan={table.columns.length} className="px-3 py-4 text-center">
                Belum ada kawasan rawan atau data warga pada tahun ini
              </td>
            </tr>
          )}
          {table.rows.map((row) => (
            <tr key={row.key} className={`border-t border-slate-200 ${row.kind === 'kelurahan' || row.kind === 'hazard' ? '' : 'bg-slate-50 font-semibold'}`}>
              {table.columns.map((c) => {
                if (c.kind === 'label') {
                  return (
                    <td key={c.key} className="px-2 py-2">
                      {row.labels[c.key] ?? ''}
                    </td>
                  );
                }
                const cell = row.cells[c.key];
                const label = `${c.header}, ${Object.values(row.labels).filter(Boolean).join(' ')}`;
                return (
                  <td key={c.key} className="px-2 py-2 text-right tabular-nums">
                    {!cell ? (
                      ''
                    ) : cell.value === null ? (
                      <abbr title="Belum dapat dihitung: menunggu modul petugas/aparatur">-</abbr>
                    ) : c.key === 'wajib_latih' ? (
                      cell.value
                    ) : (
                      <button
                        type="button"
                        className="min-h-8 text-blue-800 underline"
                        aria-label={`${cell.value}: lihat penyusun ${label}`}
                        onClick={() => onCell(cell.cellKey, label)}
                      >
                        {cell.value}
                      </button>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
