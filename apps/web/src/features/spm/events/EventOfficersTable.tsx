import type { EventOfficerDto, PostType } from '@etangguh/shared';
import { type FormEvent, useState } from 'react';
import { type Column, DataTable } from '../../../components/DataTable';
import { useToast } from '../../../components/Toast';
import { ApiError } from '../../../lib/api-client';
import { useOfficers } from '../officers/api';
import { useKelurahanList } from '../regions';
import { useEventActions, useEventOfficers } from './api';

const FLAGS = [
  ['isTrcKlb', 'TRC KLB'],
  ['isTrcPdb', 'TRC PDB'],
  ['isPpe', 'PPE'],
  ['isOps', 'Operasi'],
] as const;
type FlagKey = (typeof FLAGS)[number][0];
const selectCls = 'min-h-11 rounded border border-slate-400 px-3';

/** Petugas aktif satu kejadian (Form 5.A.11), dipilih dari daftar petugas tahun yang sama. */
export function EventOfficersTable({
  fy,
  eventId,
  canEdit,
}: {
  fy: number;
  eventId: string;
  canEdit: boolean;
}) {
  const q = useEventOfficers(fy, eventId);
  const officers = useOfficers(fy, {});
  const kel = useKelurahanList();
  const toast = useToast();
  const { putOfficer, removeOfficer } = useEventActions(fy);
  const [officerId, setOfficerId] = useState('');
  const [flags, setFlags] = useState<Record<FlagKey, boolean>>({
    isTrcKlb: false,
    isTrcPdb: false,
    isPpe: false,
    isOps: true,
  });
  const [postType, setPostType] = useState<PostType | ''>('');
  const [postKel, setPostKel] = useState('');
  const fail = (err: unknown) =>
    toast('galat', err instanceof ApiError ? err.message : 'Terjadi galat');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!officerId) return toast('galat', 'Pilih petugas');
    try {
      await putOfficer.mutateAsync({
        eventId,
        officerId,
        input: {
          ...flags,
          postType: postType || null,
          postKelurahanId: postType ? postKel || null : null,
        },
      });
      toast('sukses', 'Petugas aktif disimpan');
    } catch (err) {
      fail(err);
    }
  };

  const columns: Column<EventOfficerDto>[] = [
    { key: 'n', header: 'Nama', render: (o) => o.fullName },
    { key: 'j', header: 'Jabatan', render: (o) => o.position },
    {
      key: 't',
      header: 'Penugasan',
      render: (o) =>
        FLAGS.filter(([k]) => o[k])
          .map(([, l]) => l)
          .join(', ') || '-',
    },
    {
      key: 'p',
      header: 'Pos',
      render: (o) =>
        o.postType
          ? `${o.postType === 'posko' ? 'Posko' : 'Pos lapangan'}: ${o.postKelurahanName ?? o.postKecamatanName ?? '-'}`
          : '-',
    },
  ];
  if (canEdit) {
    columns.push({
      key: 'x',
      header: 'Aksi',
      render: (o) => (
        <button
          type="button"
          className="text-red-800 underline"
          onClick={() =>
            removeOfficer
              .mutateAsync({ eventId, officerId: o.officerRecordId })
              .then(() => toast('sukses', 'Petugas dilepas'), fail)
          }
        >
          Lepas
        </button>
      ),
    });
  }

  return (
    <section aria-labelledby="judul-petugas-aktif" className="flex flex-col gap-3">
      <h2 id="judul-petugas-aktif" className="text-xl font-semibold">
        Petugas aktif
      </h2>
      {q.isError && <p role="alert">Galat: {q.error.message}</p>}
      <DataTable<EventOfficerDto>
        caption="Petugas aktif"
        loading={q.isPending}
        rows={q.data ?? []}
        rowKey={(o) => o.officerRecordId}
        empty="Belum ada petugas aktif"
        columns={columns}
      />
      {canEdit && (
        <form
          onSubmit={submit}
          className="flex flex-col gap-3 rounded border border-slate-300 p-3"
          aria-label="Tugaskan petugas"
        >
          <label className="flex flex-col gap-1 text-sm">
            Petugas (dari daftar petugas tahun ini)
            <select
              className={selectCls}
              value={officerId}
              onChange={(e) => setOfficerId(e.target.value)}
            >
              <option value="">Pilih</option>
              {(officers.data ?? []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.fullName} — {o.dutyKelurahanName ?? '-'}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="flex flex-wrap gap-4">
            <legend className="text-sm font-medium">Penugasan</legend>
            {FLAGS.map(([k, label]) => (
              <label key={k} className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={flags[k]}
                  onChange={(e) => setFlags((f) => ({ ...f, [k]: e.target.checked }))}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              Pos
              <select
                className={selectCls}
                value={postType}
                onChange={(e) => setPostType(e.target.value as PostType | '')}
              >
                <option value="">Tidak ada</option>
                <option value="posko">Posko</option>
                <option value="pos_lapangan">Pos lapangan</option>
              </select>
            </label>
            {postType && (
              <label className="flex flex-col gap-1 text-sm">
                Kelurahan pos
                <select
                  className={selectCls}
                  value={postKel}
                  onChange={(e) => setPostKel(e.target.value)}
                >
                  <option value="">Pilih</option>
                  {(kel.data ?? []).map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <button
            type="submit"
            disabled={putOfficer.isPending}
            className="min-h-11 self-end rounded bg-blue-800 px-4 text-white"
          >
            Simpan penugasan
          </button>
        </form>
      )}
    </section>
  );
}
