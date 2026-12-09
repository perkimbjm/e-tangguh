import type { FiscalYearDto } from '@etangguh/shared';
import { DataTable } from '../../components/DataTable';
import { useFiscalYearsQuery } from '../../lib/fiscal-year';
import { useSession } from '../../lib/session';

const SPM_ROLES = ['pendata_kelurahan', 'operator_bpbd', 'admin_bpbd', 'super_admin'];
const STATUS = { terbuka: 'Terbuka', final: 'Final (terkunci)', revisi: 'Revisi' } as const;

export function HomePage() {
  const { user } = useSession();
  const spm = !!user && SPM_ROLES.includes(user.role);
  const years = useFiscalYearsQuery(spm);

  return (
    <section aria-labelledby="judul-beranda" className="flex flex-col gap-4">
      <h1 id="judul-beranda" className="text-2xl font-semibold">
        Beranda
      </h1>
      {spm ? (
        <DataTable<FiscalYearDto>
          caption="Daftar tahun anggaran SPM"
          loading={years.isPending}
          rows={years.data ?? []}
          rowKey={(r) => r.id}
          empty="Belum ada tahun anggaran yang dibuka"
          columns={[
            { key: 'year', header: 'Tahun', render: (r) => r.year },
            { key: 'status', header: 'Status', render: (r) => STATUS[r.status] },
            { key: 'rev', header: 'Revisi', numeric: true, render: (r) => r.revisionNo },
            { key: 'ref', header: 'Tanggal acuan umur', render: (r) => r.ageReferenceDate },
          ]}
        />
      ) : (
        <p>Fitur untuk peran Anda akan tersedia pada modul berikutnya.</p>
      )}
    </section>
  );
}
