import type { HazardZoneDto } from '@etangguh/shared';
import { useState } from 'react';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { type Column, DataTable } from '../../../components/DataTable';
import { useToast } from '../../../components/Toast';
import { ApiError } from '../../../lib/api-client';
import { useFiscalYear } from '../../../lib/fiscal-year';
import { useSession } from '../../../lib/session';
import { hazardNames } from '../residents/labels';
import { useHazardZoneActions, useHazardZones } from './api';
import { HazardZoneForm } from './HazardZoneForm';

const BASIS = { krb: 'Peta KRB', keputusan_bpbd: 'Keputusan BPBD' } as const;

/** Kawasan rawan per RT/RW per tahun; dikelola admin BPBD, dilihat peran SPM lain. */
export function HazardZonesPage() {
  const { selected } = useFiscalYear();
  const { user } = useSession();
  const fy = selected?.year;
  const toast = useToast();
  const q = useHazardZones(fy);
  const { remove } = useHazardZoneActions(fy);
  const [editing, setEditing] = useState<HazardZoneDto | 'baru' | null>(null);
  const [deleting, setDeleting] = useState<HazardZoneDto | null>(null);
  const canEdit = !!user && ['admin_bpbd', 'super_admin'].includes(user.role) && selected?.status !== 'final';

  const columns: Column<HazardZoneDto>[] = [
    { key: 'k', header: 'Kelurahan', render: (z: HazardZoneDto) => z.kelurahanName },
    { key: 'rw', header: 'RW', render: (z: HazardZoneDto) => z.rw },
    { key: 'rt', header: 'RT', render: (z: HazardZoneDto) => z.rt ?? 'Seluruh RW' },
    { key: 'hz', header: 'Jenis bencana', render: (z: HazardZoneDto) => hazardNames(z.hazardMask) },
    { key: 'b', header: 'Dasar', render: (z: HazardZoneDto) => `${BASIS[z.basis]}: ${z.basisRef}` },
  ];
  if (canEdit) {
    columns.push({
      key: 'aksi',
      header: 'Aksi',
      render: (z: HazardZoneDto) => (
        <span className="flex gap-2">
          <button type="button" className="text-blue-800 underline" onClick={() => setEditing(z)}>
            Ubah
          </button>
          <button type="button" className="text-red-800 underline" onClick={() => setDeleting(z)}>
            Hapus
          </button>
        </span>
      ),
    });
  }

  return (
    <section aria-labelledby="judul-kawasan" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 id="judul-kawasan" className="text-2xl font-semibold">
          Kawasan rawan bencana {fy ? `TA ${fy}` : ''}
        </h1>
        {canEdit && (
          <button type="button" className="min-h-11 rounded bg-blue-800 px-4 text-white" onClick={() => setEditing('baru')}>
            Tambah kawasan
          </button>
        )}
      </div>
      {q.isError && <p role="alert">Galat: {q.error.message}</p>}
      <DataTable<HazardZoneDto>
        caption="Daftar kawasan rawan bencana"
        loading={q.isPending && !!fy}
        rows={q.data ?? []}
        rowKey={(z) => z.id}
        empty="Belum ada kawasan rawan untuk tahun ini"
        columns={columns}
      />
      {editing && fy && <HazardZoneForm fy={fy} zone={editing === 'baru' ? undefined : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        destructive
        title="Hapus kawasan"
        message="Kawasan yang sudah dipakai data warga tidak dapat dihapus. Lanjutkan?"
        confirmLabel="Hapus"
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          const z = deleting!;
          setDeleting(null);
          remove
            .mutateAsync(z.id)
            .then(() => toast('sukses', 'Kawasan dihapus'))
            .catch((e: unknown) => toast('galat', e instanceof ApiError ? e.message : 'Gagal menghapus'));
        }}
      />
    </section>
  );
}
