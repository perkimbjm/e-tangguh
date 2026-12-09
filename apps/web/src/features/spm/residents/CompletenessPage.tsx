import type { CompletenessRow } from '@etangguh/shared';
import { DataTable } from '../../../components/DataTable';
import { useFiscalYear } from '../../../lib/fiscal-year';
import { useCompleteness } from './api';

/** Rekap kelengkapan per kelurahan: antrean, dikembalikan, data belum lengkap, tanpa NIK. */
export function CompletenessPage() {
  const { selected } = useFiscalYear();
  const q = useCompleteness(selected?.year);
  return (
    <section aria-labelledby="judul-lengkap" className="flex flex-col gap-4">
      <h1 id="judul-lengkap" className="text-2xl font-semibold">
        Kelengkapan data {selected ? `TA ${selected.year}` : ''}
      </h1>
      <p className="text-sm">
        "Belum lengkap" = belum terhubung ke KK, atau tempat/tanggal lahir kosong. Angka ini bantuan pemantauan, bukan angka laporan resmi.
      </p>
      {q.isError && <p role="alert">Galat: {q.error.message}</p>}
      <DataTable<CompletenessRow>
        caption="Kelengkapan data warga per kelurahan"
        loading={q.isPending && !!selected}
        rows={q.data ?? []}
        rowKey={(r) => r.kelurahanId}
        columns={[
          { key: 'k', header: 'Kelurahan', render: (r) => r.kelurahanName },
          { key: 't', header: 'Jumlah warga', numeric: true, render: (r) => r.total },
          { key: 'p', header: 'Menunggu', numeric: true, render: (r) => r.pending },
          { key: 'r', header: 'Dikembalikan', numeric: true, render: (r) => r.returned },
          { key: 'i', header: 'Belum lengkap', numeric: true, render: (r) => r.incomplete },
          { key: 'n', header: 'Tanpa NIK', numeric: true, render: (r) => r.withoutNik },
        ]}
      />
    </section>
  );
}
