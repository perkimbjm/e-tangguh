import { EQUIPMENT_SUPPORTS, type EquipmentDto, type LogisticsDto } from '@etangguh/shared';
import { useState } from 'react';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { type Column, DataTable } from '../../../components/DataTable';
import { useToast } from '../../../components/Toast';
import { ApiError } from '../../../lib/api-client';
import { useFiscalYear } from '../../../lib/fiscal-year';
import { type InventoryKind, useInventory, useInventoryActions } from './api';
import { InventoryForm } from './InventoryForm';

type Item = EquipmentDto | LogisticsDto;
const TEXT: Record<InventoryKind, { title: string; form: string; add: string; empty: string }> = {
  equipment: {
    title: 'Peralatan',
    form: 'Form 5.A.7',
    add: 'Tambah peralatan',
    empty: 'Belum ada peralatan tercatat',
  },
  logistics: {
    title: 'Stok logistik pengungsian',
    form: 'Form 5.A.8',
    add: 'Tambah barang',
    empty: 'Belum ada stok logistik tercatat',
  },
};

/** Halaman bersama inventaris; dipakai oleh EquipmentPage dan LogisticsPage. */
export function InventoryPage({ kind }: { kind: InventoryKind }) {
  const { selected } = useFiscalYear();
  const fy = selected?.year;
  const toast = useToast();
  const q = useInventory(fy, kind);
  const { remove } = useInventoryActions(fy, kind);
  const [editing, setEditing] = useState<Item | 'baru' | null>(null);
  const [deleting, setDeleting] = useState<Item | null>(null);
  const canEdit = selected?.status !== 'final';
  const t = TEXT[kind];

  const columns: Column<Item>[] = [
    { key: 'n', header: 'Nama', render: (r) => r.name },
    { key: 'j', header: 'Jumlah', render: (r) => `${r.quantity} ${r.unit}` },
    ...(kind === 'equipment'
      ? [
          {
            key: 'd',
            header: 'Dukungan',
            render: (r: Item) =>
              EQUIPMENT_SUPPORTS.filter(([k]) => (r as EquipmentDto)[k])
                .map(([, l]) => l)
                .join(', ') || '-',
          },
        ]
      : []),
    { key: 'l', header: 'Lokasi', render: (r) => r.locationText ?? '-' },
    { key: 'i', header: 'Institusi', render: (r) => r.institution ?? '-' },
    { key: 'b', header: 'Baik', numeric: true, render: (r) => r.qtyGood },
    { key: 'r', header: 'Rusak', numeric: true, render: (r) => r.qtyBroken },
  ];
  if (canEdit) {
    columns.push({
      key: 'aksi',
      header: 'Aksi',
      render: (r) => (
        <span className="flex gap-2">
          <button type="button" className="text-blue-800 underline" onClick={() => setEditing(r)}>
            Ubah
          </button>
          <button type="button" className="text-red-800 underline" onClick={() => setDeleting(r)}>
            Hapus
          </button>
        </span>
      ),
    });
  }

  return (
    <section aria-labelledby={`judul-${kind}`} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 id={`judul-${kind}`} className="text-2xl font-semibold">
          {t.title} {fy ? `TA ${fy}` : ''} <span className="text-base font-normal">({t.form})</span>
        </h1>
        {canEdit && (
          <button
            type="button"
            className="min-h-11 rounded bg-blue-800 px-4 text-white"
            onClick={() => setEditing('baru')}
          >
            {t.add}
          </button>
        )}
      </div>
      {q.isError && <p role="alert">Galat: {q.error.message}</p>}
      <DataTable<Item>
        caption={t.title}
        loading={q.isPending && !!fy}
        rows={(q.data as Item[] | undefined) ?? []}
        rowKey={(r) => r.id}
        empty={t.empty}
        columns={columns}
      />
      {editing && fy && (
        <InventoryForm
          fy={fy}
          kind={kind}
          item={editing === 'baru' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        destructive
        title="Hapus data"
        message="Data ini dihapus dari inventaris tahun ini. Lanjutkan?"
        confirmLabel="Hapus"
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          const r = deleting!;
          setDeleting(null);
          remove
            .mutateAsync(r.id)
            .then(() => toast('sukses', 'Data dihapus'))
            .catch((e: unknown) =>
              toast('galat', e instanceof ApiError ? e.message : 'Gagal menghapus'),
            );
        }}
      />
    </section>
  );
}
