import {
  FISCAL_YEAR_STATUSES,
  type FiscalYearDto,
  type FiscalYearSnapshotDto,
} from '@etangguh/shared';
import { useState } from 'react';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { type Column, DataTable } from '../../../components/DataTable';
import { FormField } from '../../../components/FormField';
import { useToast } from '../../../components/Toast';
import { ApiError } from '../../../lib/api-client';
import { useFiscalYearsQuery } from '../../../lib/fiscal-year';
import { useSession } from '../../../lib/session';
import { archiveHref, useCycleActions, useSnapshots } from './api';
import { RevisionDialog } from './RevisionDialog';

const STATUS_LABEL: Record<(typeof FISCAL_YEAR_STATUSES)[number], string> = {
  terbuka: 'Terbuka',
  final: 'Final (terkunci)',
  revisi: 'Revisi',
};
const msg = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

/** Tahun anggaran: buka tahun (opsional salin maju), finalisasi, revisi, dan arsip (US6). */
export function FiscalYearsPage() {
  const { user } = useSession();
  const isAdmin = user?.role === 'admin_bpbd' || user?.role === 'super_admin';
  const years = useFiscalYearsQuery();
  const { create, finalize, revise } = useCycleActions();
  const toast = useToast();
  const [newYear, setNewYear] = useState('');
  const [copyFrom, setCopyFrom] = useState('');
  const [finalizing, setFinalizing] = useState<number | null>(null);
  const [revising, setRevising] = useState<number | null>(null);
  const [archiveOf, setArchiveOf] = useState<number | null>(null);
  const snaps = useSnapshots(archiveOf ?? undefined);

  const columns: Column<FiscalYearDto>[] = [
    { key: 'y', header: 'Tahun', render: (r) => r.year },
    { key: 's', header: 'Status', render: (r) => STATUS_LABEL[r.status] },
    { key: 'r', header: 'Revisi ke-', numeric: true, render: (r) => r.revisionNo },
    { key: 'c', header: 'Disalin dari', render: (r) => r.copiedFromYear ?? '-' },
    {
      key: 'f',
      header: 'Difinalkan',
      render: (r) => (r.finalizedAt ? new Date(r.finalizedAt).toLocaleString('id-ID') : '-'),
    },
    {
      key: 'aksi',
      header: 'Aksi',
      render: (r) => (
        <span className="flex flex-wrap gap-2">
          <button
            type="button"
            className="text-blue-800 underline"
            onClick={() => setArchiveOf(r.year)}
          >
            Arsip
          </button>
          {isAdmin && r.status !== 'final' && (
            <button
              type="button"
              className="text-blue-800 underline"
              onClick={() => setFinalizing(r.year)}
            >
              Finalkan
            </button>
          )}
          {isAdmin && r.status === 'final' && (
            <button
              type="button"
              className="text-blue-800 underline"
              onClick={() => setRevising(r.year)}
            >
              Buka revisi
            </button>
          )}
        </span>
      ),
    },
  ];
  const snapColumns: Column<FiscalYearSnapshotDto>[] = [
    { key: 'n', header: 'Revisi', numeric: true, render: (s) => s.revisionNo },
    { key: 'a', header: 'Alasan', render: (s) => s.reason ?? '(final pertama)' },
    { key: 't', header: 'Waktu', render: (s) => new Date(s.createdAt).toLocaleString('id-ID') },
    {
      key: 'h',
      header: 'SHA-256',
      render: (s) => <code className="break-all text-xs">{s.sha256}</code>,
    },
    {
      key: 'u',
      header: 'Unduh',
      render: (s) => (
        <a
          href={archiveHref(archiveOf!, s.revisionNo)}
          download
          className="text-blue-800 underline"
        >
          ZIP ({Math.ceil(s.archiveSize / 1024)} KB)
        </a>
      ),
    },
  ];

  const submitCreate = () => {
    const year = Number(newYear);
    create.mutate(
      { year, ...(copyFrom ? { copyFrom: Number(copyFrom) } : {}) },
      {
        onSuccess: (r) => {
          const c = r.copied;
          toast(
            'sukses',
            c
              ? `TA ${year} dibuka; disalin: ${c.residents} warga, ${c.hazardZones} kawasan, ${c.officers} petugas, ${c.equipment} peralatan, ${c.logistics} logistik`
              : `TA ${year} dibuka`,
          );
          setNewYear('');
          setCopyFrom('');
        },
        onError: (e) => toast('galat', msg(e, 'Gagal membuka tahun anggaran')),
      },
    );
  };

  return (
    <section aria-labelledby="judul-ta" className="flex flex-col gap-4">
      <h1 id="judul-ta" className="text-2xl font-semibold">
        Tahun anggaran
      </h1>
      {isAdmin && (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            submitCreate();
          }}
        >
          <FormField
            label="Tahun baru"
            type="number"
            required
            min={2020}
            max={2100}
            value={newYear}
            onChange={(e) => setNewYear(e.target.value)}
          />
          <div className="flex flex-col gap-1">
            <label htmlFor="salin-dari" className="text-sm font-medium">
              Salin maju dari
            </label>
            <select
              id="salin-dari"
              value={copyFrom}
              onChange={(e) => setCopyFrom(e.target.value)}
              className="min-h-11 rounded border border-slate-500 px-2"
            >
              <option value="">Tidak (tahun kosong)</option>
              {(years.data ?? []).map((y) => (
                <option key={y.id} value={y.year}>
                  TA {y.year}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={create.isPending}
            className="min-h-11 rounded bg-blue-800 px-3 text-white disabled:opacity-50"
          >
            Buka tahun
          </button>
          <p className="w-full text-sm text-slate-700">
            Salin maju membawa kawasan rawan, warga aktif yang disetujui, petugas, peralatan, dan
            logistik. Kejadian dan data terdampak tidak disalin; kelompok umur dihitung ulang.
          </p>
        </form>
      )}
      <DataTable<FiscalYearDto>
        caption="Daftar tahun anggaran"
        columns={columns}
        rows={years.data ?? []}
        rowKey={(r) => r.id}
        empty="Belum ada tahun anggaran"
      />
      {archiveOf !== null && (
        <DataTable<FiscalYearSnapshotDto>
          caption={`Arsip finalisasi TA ${archiveOf}`}
          columns={snapColumns}
          rows={snaps.data ?? []}
          rowKey={(s) => String(s.revisionNo)}
          empty="Belum pernah difinalkan"
        />
      )}
      <ConfirmDialog
        open={finalizing !== null}
        title={`Finalkan TA ${finalizing}?`}
        message="Seluruh formulir diarsipkan (ZIP + sidik SHA-256) dan tahun dikunci dari perubahan. Perubahan setelahnya hanya lewat revisi."
        confirmLabel="Finalkan"
        onCancel={() => setFinalizing(null)}
        onConfirm={() =>
          finalize.mutate(finalizing!, {
            onSuccess: () => toast('sukses', `TA ${finalizing} difinalkan`),
            onError: (e) => toast('galat', msg(e, 'Gagal memfinalkan')),
            onSettled: () => setFinalizing(null),
          })
        }
      />
      <RevisionDialog
        year={revising}
        pending={revise.isPending}
        error={revise.error ? msg(revise.error, 'Gagal membuka revisi') : undefined}
        onCancel={() => {
          revise.reset();
          setRevising(null);
        }}
        onSubmit={(reason) =>
          revise.mutate(
            { fy: revising!, reason },
            {
              onSuccess: () => {
                toast('sukses', `Revisi TA ${revising} dibuka`);
                setRevising(null);
              },
            },
          )
        }
      />
    </section>
  );
}
