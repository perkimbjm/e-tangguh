import type { ImportPreview } from '@etangguh/shared';
import { DataTable } from '../../../components/DataTable';

type Item = { key: string; rowNumber: number; column: number; code: string; message: string };

/** Galat per baris (nomor baris lembar kerja, nomor kolom formulir, pesan). Tanpa nilai sel. */
export function ImportErrorsTable({ errors, limit = 200 }: { errors: ImportPreview['errors']; limit?: number }) {
  const items: Item[] = errors.flatMap((r) =>
    r.errors.map((e, i) => ({ key: `${r.rowNumber}-${i}`, rowNumber: r.rowNumber, column: e.column, code: e.code, message: e.message })),
  );
  return (
    <>
      <DataTable<Item>
        caption="Baris yang ditolak"
        rows={items.slice(0, limit)}
        rowKey={(x) => x.key}
        empty="Tidak ada baris ditolak"
        columns={[
          { key: 'r', header: 'Baris', numeric: true, render: (x) => x.rowNumber },
          { key: 'c', header: 'Kolom', numeric: true, render: (x) => x.column || '-' },
          { key: 'k', header: 'Kode', render: (x) => <code>{x.code}</code> },
          { key: 'm', header: 'Pesan', render: (x) => x.message },
        ]}
      />
      {items.length > limit && <p className="text-sm">Menampilkan {limit} dari {items.length} galat. Unduh daftar lengkap.</p>}
    </>
  );
}
