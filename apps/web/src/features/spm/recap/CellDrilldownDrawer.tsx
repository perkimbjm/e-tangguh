import type { RecapDrillRow, RecapFormCode } from '@etangguh/shared';
import { DataTable } from '../../../components/DataTable';
import { Drawer } from '../residents/Drawer';
import { useDrilldown } from './api';

type Row = RecapDrillRow & { _key: string };

/** Daftar penyusun satu sel; jumlah baris selalu sama dengan angka sel. NIK/KK tersamar. */
export function CellDrilldownDrawer({
  fy,
  formCode,
  cellKey,
  label,
  onClose,
}: {
  fy: number;
  formCode: RecapFormCode;
  cellKey: string;
  label: string;
  onClose: () => void;
}) {
  const q = useDrilldown(fy, formCode, cellKey);
  const d = q.data;
  const rows: Row[] = (d?.rows ?? []).map((r, i) => ({ ...r, _key: `${i}` }));
  const kind = rows[0]?.kind;
  return (
    <Drawer title={`Penyusun: ${label}`} onClose={onClose}>
      {q.isPending && <p role="status">Memuat…</p>}
      {q.isError && <p role="alert">Galat: {q.error.message}</p>}
      {d && (
        <>
          <p className="text-sm">{d.description}</p>
          {!d.available ? (
            <p role="note">Angka ini belum dapat dihitung.</p>
          ) : (
            <>
              <p>
                <strong>{rows.length}</strong> baris penyusun.
              </p>
              <DataTable<Row>
                caption={`Penyusun ${label}`}
                rows={rows}
                rowKey={(r) => r._key}
                empty="Tidak ada penyusun"
                columns={
                  kind === 'keluarga'
                    ? [
                        { key: 'kk', header: 'No. KK', render: (r) => (r.kind === 'keluarga' ? r.kkMasked : '') },
                        { key: 'h', header: 'Kepala keluarga', render: (r) => (r.kind === 'keluarga' ? (r.headName ?? '-') : '') },
                        { key: 'm', header: 'Anggota terhitung', numeric: true, render: (r) => (r.kind === 'keluarga' ? r.members : '') },
                        { key: 'v', header: 'Variasi', render: (r) => (r.kind === 'keluarga' ? (r.variation ?? '') : '') },
                      ]
                    : kind === 'kelurahan'
                      ? [{ key: 'n', header: 'Kelurahan', render: (r) => (r.kind === 'kelurahan' ? r.name : '') }]
                      : kind === 'petugas'
                        ? [
                            { key: 'n', header: 'Nama', render: (r) => (r.kind === 'petugas' ? r.fullName : '') },
                            { key: 'j', header: 'Jabatan', render: (r) => (r.kind === 'petugas' ? r.position : '') },
                            { key: 'k', header: 'Kelurahan tugas', render: (r) => (r.kind === 'petugas' ? (r.kelurahanName ?? '-') : '') },
                          ]
                        : [
                          { key: 'n', header: 'Nama', render: (r) => (r.kind === 'warga' ? r.fullName : '') },
                          { key: 'nik', header: 'NIK', render: (r) => (r.kind === 'warga' ? (r.nikMasked ?? 'Belum ada') : '') },
                          { key: 'w', header: 'Kelurahan / RW / RT', render: (r) => (r.kind === 'warga' ? `${r.kelurahanName} / ${r.rw} / ${r.rt}` : '') },
                        ]
                }
              />
            </>
          )}
        </>
      )}
    </Drawer>
  );
}
