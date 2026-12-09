import type { ResidentListItem } from '@etangguh/shared';
import { DataTable } from '../../../components/DataTable';
import { AGE_LABEL, APPROVAL_LABEL, hazardNames } from './labels';

/** NIK/KK selalu tersamar di daftar; nilai utuh hanya di panel rincian (tercatat audit). */
export function ResidentsTable({
  rows,
  loading,
  onOpen,
}: {
  rows: ResidentListItem[];
  loading?: boolean;
  onOpen: (id: string) => void;
}) {
  return (
    <DataTable<ResidentListItem>
      caption="Daftar warga di kawasan rawan bencana"
      loading={loading}
      rows={rows}
      rowKey={(r) => r.id}
      empty="Belum ada warga sesuai saringan"
      columns={[
        {
          key: 'name',
          header: 'Nama',
          render: (r) => (
            <button type="button" className="text-left text-blue-800 underline" onClick={() => onOpen(r.id)}>
              {r.fullName}
              {r.isFamilyHead && <span className="ml-1 text-xs text-slate-700">(KK)</span>}
            </button>
          ),
        },
        { key: 'nik', header: 'NIK', render: (r) => (r.noNik ? <em>NIK belum ada</em> : r.nikMasked) },
        { key: 'kk', header: 'No. KK', render: (r) => r.kkMasked ?? '-' },
        { key: 'jk', header: 'L/P', render: (r) => r.gender },
        { key: 'wil', header: 'Kelurahan / RW / RT', render: (r) => `${r.kelurahanName} / ${r.rw} / ${r.rt}` },
        { key: 'umur', header: 'Kelompok umur', render: (r) => AGE_LABEL[r.ageGroup] },
        { key: 'hz', header: 'Kerawanan', render: (r) => hazardNames(r.hazardMask) },
        {
          key: 'st',
          header: 'Status',
          render: (r) => (
            <>
              {APPROVAL_LABEL[r.approvalStatus]}
              {!r.isActive && <span className="block text-xs text-slate-700">Nonaktif</span>}
            </>
          ),
        },
      ]}
    />
  );
}
