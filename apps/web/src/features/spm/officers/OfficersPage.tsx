import {
  OFFICER_POSITIONS,
  type OfficerDto,
  POSITION_LABEL,
  EMPLOYMENT_LABEL,
} from '@etangguh/shared';
import { useState } from 'react';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { type Column, DataTable } from '../../../components/DataTable';
import { useToast } from '../../../components/Toast';
import { ApiError } from '../../../lib/api-client';
import { useFiscalYear } from '../../../lib/fiscal-year';
import { hazardNames } from '../residents/labels';
import { useOfficerActions, useOfficers } from './api';
import { OfficerForm } from './OfficerForm';
import { PickVolunteerDialog } from './PickVolunteerDialog';

const roles = (o: OfficerDto) =>
  [o.isTrcPdb && 'TRC PDB', o.isTrcKlb && 'TRC KLB', o.isPpe && 'PPE', o.isOps && 'Operasi']
    .filter(Boolean)
    .join(', ') || '-';

/** Daftar petugas dan aparatur per tahun (Form 5.A.5); sumber kolom petugas Form 5.A.4 dan 5.A.6. */
export function OfficersPage() {
  const { selected } = useFiscalYear();
  const fy = selected?.year;
  const toast = useToast();
  const [position, setPosition] = useState('');
  const [search, setSearch] = useState('');
  const q = useOfficers(fy, { position, q: search });
  const { remove } = useOfficerActions(fy);
  const [editing, setEditing] = useState<OfficerDto | 'baru' | null>(null);
  const [picking, setPicking] = useState(false);
  const [deleting, setDeleting] = useState<OfficerDto | null>(null);
  const canEdit = selected?.status !== 'final';

  const columns: Column<OfficerDto>[] = [
    { key: 'n', header: 'Nama', render: (o) => o.fullName },
    { key: 'nik', header: 'NIK', render: (o) => o.nikMasked ?? 'Belum ada' },
    {
      key: 'j',
      header: 'Jabatan',
      render: (o) => `${POSITION_LABEL[o.position]} (${EMPLOYMENT_LABEL[o.employmentStatus]})`,
    },
    { key: 'k', header: 'Kelurahan tugas', render: (o) => o.dutyKelurahanName ?? '-' },
    { key: 't', header: 'Penanda', render: roles },
    {
      key: 'hz',
      header: 'Jenis bencana',
      render: (o) => (o.hazardMask ? hazardNames(o.hazardMask) : 'Belum diisi'),
    },
    { key: 'w', header: 'Warga rawan', render: (o) => (o.isResident ? 'Ya' : 'Tidak') },
  ];
  if (canEdit) {
    columns.push({
      key: 'aksi',
      header: 'Aksi',
      render: (o) => (
        <span className="flex gap-2">
          <button type="button" className="text-blue-800 underline" onClick={() => setEditing(o)}>
            Ubah
          </button>
          <button type="button" className="text-red-800 underline" onClick={() => setDeleting(o)}>
            Hapus
          </button>
        </span>
      ),
    });
  }

  return (
    <section aria-labelledby="judul-petugas" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 id="judul-petugas" className="text-2xl font-semibold">
          Petugas dan aparatur {fy ? `TA ${fy}` : ''}
        </h1>
        {canEdit && (
          <span className="flex gap-2">
            <button
              type="button"
              className="min-h-11 rounded border border-blue-800 px-4 text-blue-800"
              onClick={() => setPicking(true)}
            >
              Pilih dari relawan
            </button>
            <button
              type="button"
              className="min-h-11 rounded bg-blue-800 px-4 text-white"
              onClick={() => setEditing('baru')}
            >
              Tambah petugas
            </button>
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Jabatan
          <select
            className="min-h-11 rounded border border-slate-400 px-3"
            value={position}
            onChange={(e) => setPosition(e.target.value)}
          >
            <option value="">Semua</option>
            {OFFICER_POSITIONS.map((p) => (
              <option key={p} value={p}>
                {POSITION_LABEL[p]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Cari nama
          <input
            className="min-h-11 rounded border border-slate-400 px-3"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      {q.isError && <p role="alert">Galat: {q.error.message}</p>}
      <DataTable<OfficerDto>
        caption="Daftar petugas dan aparatur"
        loading={q.isPending && !!fy}
        rows={q.data ?? []}
        rowKey={(o) => o.id}
        empty="Belum ada petugas untuk tahun ini"
        columns={columns}
      />
      {editing && fy && (
        <OfficerForm
          fy={fy}
          officer={editing === 'baru' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {picking && <PickVolunteerDialog onClose={() => setPicking(false)} />}
      <ConfirmDialog
        open={!!deleting}
        destructive
        title="Hapus petugas"
        message="Petugas dihapus dari daftar tahun ini (data diri orang tetap tersimpan). Lanjutkan?"
        confirmLabel="Hapus"
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          const o = deleting!;
          setDeleting(null);
          remove
            .mutateAsync(o.id)
            .then(() => toast('sukses', 'Petugas dihapus'))
            .catch((e: unknown) =>
              toast('galat', e instanceof ApiError ? e.message : 'Gagal menghapus'),
            );
        }}
      />
    </section>
  );
}
