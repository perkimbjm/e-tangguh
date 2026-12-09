import {
  AFFECTED_LABEL,
  AFFECTED_STATUSES,
  type AffectedDto,
  type AffectedStatus,
} from '@etangguh/shared';
import { type FormEvent, useState } from 'react';
import { type Column, DataTable } from '../../../components/DataTable';
import { FormField } from '../../../components/FormField';
import { useToast } from '../../../components/Toast';
import { ApiError } from '../../../lib/api-client';
import { useAffected, useEventActions } from './api';

const selectCls = 'min-h-11 rounded border border-slate-400 px-3';

function StatusSelect({
  value,
  onChange,
  label,
}: {
  value: AffectedStatus;
  onChange: (s: AffectedStatus) => void;
  label: string;
}) {
  return (
    <select
      aria-label={label}
      className={selectCls}
      value={value}
      onChange={(e) => onChange(e.target.value as AffectedStatus)}
    >
      {AFFECTED_STATUSES.map((s) => (
        <option key={s} value={s}>
          {AFFECTED_LABEL[s]}
        </option>
      ))}
    </select>
  );
}

/** Warga terdampak satu kejadian (Form 5.A.9/5.A.10). Perubahan status tercatat di riwayat. */
export function AffectedTable({
  fy,
  eventId,
  canEdit,
}: {
  fy: number;
  eventId: string;
  canEdit: boolean;
}) {
  const q = useAffected(fy, eventId);
  const toast = useToast();
  const { addAffected, updateAffected } = useEventActions(fy);
  const [v, setV] = useState({
    nik: '',
    noNikReason: '',
    fullName: '',
    gender: 'L' as 'L' | 'P',
    status: 'selamat' as AffectedStatus,
    isDisplaced: false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const fail = (err: unknown) =>
    toast('galat', err instanceof ApiError ? err.message : 'Terjadi galat');

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    try {
      await addAffected.mutateAsync({
        eventId,
        input: {
          nik: v.nik || null,
          noNikReason: v.nik ? null : v.noNikReason || null,
          fullName: v.fullName,
          gender: v.gender,
          status: v.status,
          isDisplaced: v.isDisplaced,
        },
      });
      toast('sukses', 'Warga terdampak ditambahkan');
      setV({ ...v, nik: '', noNikReason: '', fullName: '' });
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fields);
      fail(err);
    }
  };
  const change = (a: AffectedDto, patch: Partial<Pick<AffectedDto, 'status' | 'isDisplaced'>>) =>
    updateAffected
      .mutateAsync({
        eventId,
        personId: a.personId,
        input: {
          status: patch.status ?? a.status,
          isDisplaced: patch.isDisplaced ?? a.isDisplaced,
          rowVersion: a.rowVersion,
        },
      })
      .then(() => toast('sukses', 'Status diperbarui'))
      .catch(fail);

  const columns: Column<AffectedDto>[] = [
    { key: 'n', header: 'Nama', render: (a) => a.fullName },
    { key: 'nik', header: 'NIK', render: (a) => a.nikMasked ?? 'Belum ada' },
    {
      key: 'k',
      header: 'Kelurahan (warga rawan)',
      render: (a) => (a.isResident ? (a.kelurahanName ?? '-') : 'Bukan warga tercatat'),
    },
    {
      key: 's',
      header: 'Status',
      render: (a) =>
        canEdit ? (
          <StatusSelect
            label={`Status ${a.fullName}`}
            value={a.status}
            onChange={(s) => void change(a, { status: s })}
          />
        ) : (
          AFFECTED_LABEL[a.status]
        ),
    },
    {
      key: 'p',
      header: 'Mengungsi',
      render: (a) =>
        canEdit ? (
          <input
            type="checkbox"
            className="h-5 w-5"
            aria-label={`Mengungsi: ${a.fullName}`}
            checked={a.isDisplaced}
            onChange={(e) => void change(a, { isDisplaced: e.target.checked })}
          />
        ) : a.isDisplaced ? (
          'Ya'
        ) : (
          'Tidak'
        ),
    },
    {
      key: 'h',
      header: 'Riwayat',
      render: (a) => a.history.map((h) => AFFECTED_LABEL[h.status]).join(' → '),
    },
  ];

  return (
    <section aria-labelledby="judul-terdampak" className="flex flex-col gap-3">
      <h2 id="judul-terdampak" className="text-xl font-semibold">
        Warga terdampak
      </h2>
      {q.isError && <p role="alert">Galat: {q.error.message}</p>}
      <DataTable<AffectedDto>
        caption="Warga terdampak"
        loading={q.isPending}
        rows={q.data ?? []}
        rowKey={(a) => a.id}
        empty="Belum ada warga terdampak"
        columns={columns}
      />
      {canEdit && (
        <form
          onSubmit={add}
          className="grid gap-3 rounded border border-slate-300 p-3 sm:grid-cols-2"
          aria-label="Tambah warga terdampak"
        >
          <FormField
            label="NIK"
            inputMode="numeric"
            hint="Bila sudah tercatat, orang yang sama dipakai"
            value={v.nik}
            error={errors.nik}
            onChange={(e) => setV({ ...v, nik: e.target.value })}
          />
          {!v.nik && (
            <FormField
              label="Alasan tanpa NIK"
              value={v.noNikReason}
              error={errors.noNikReason}
              onChange={(e) => setV({ ...v, noNikReason: e.target.value })}
            />
          )}
          <FormField
            label="Nama lengkap"
            required
            value={v.fullName}
            error={errors.fullName}
            onChange={(e) => setV({ ...v, fullName: e.target.value })}
          />
          <label className="flex flex-col gap-1 text-sm">
            Jenis kelamin
            <select
              className={selectCls}
              value={v.gender}
              onChange={(e) => setV({ ...v, gender: e.target.value as 'L' | 'P' })}
            >
              <option value="L">Laki-laki</option>
              <option value="P">Perempuan</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Status
            <StatusSelect
              label="Status warga baru"
              value={v.status}
              onChange={(s) => setV({ ...v, status: s })}
            />
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              className="h-5 w-5"
              checked={v.isDisplaced}
              onChange={(e) => setV({ ...v, isDisplaced: e.target.checked })}
            />
            Mengungsi
          </label>
          <button
            type="submit"
            disabled={addAffected.isPending}
            className="min-h-11 rounded bg-blue-800 px-4 text-white sm:col-span-2 sm:justify-self-end"
          >
            Tambah warga terdampak
          </button>
        </form>
      )}
    </section>
  );
}
