import type { ResidentListItem } from '@etangguh/shared';
import { useState } from 'react';
import { DataTable } from '../../../components/DataTable';
import { useToast } from '../../../components/Toast';
import { ApiError } from '../../../lib/api-client';
import { useFiscalYear } from '../../../lib/fiscal-year';
import { useKelurahanList } from '../regions';
import { useApproval, useResidents } from './api';
import { AGE_LABEL } from './labels';

/** Antrean persetujuan BPBD untuk data dari pendata kelurahan (FR-031). */
export function ApprovalQueuePage() {
  const { selected } = useFiscalYear();
  const fy = selected?.year;
  const toast = useToast();
  const kel = useKelurahanList();
  const [kelurahanId, setKelurahanId] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [note, setNote] = useState('');
  const q = useResidents(fy, { status: 'menunggu', kelurahanId: kelurahanId || undefined });
  const m = useApproval(fy);
  const rows = q.data?.items ?? [];

  const run = async (action: 'approve' | 'return', scope: 'picked' | 'kelurahan') => {
    const sel = scope === 'picked' ? { ids: [...picked] } : { kelurahanId };
    try {
      const res =
        action === 'approve' ? await m.mutateAsync({ action, input: sel }) : await m.mutateAsync({ action, input: { ...sel, note } });
      toast('sukses', `${res.updated} data ${action === 'approve' ? 'disetujui' : 'dikembalikan'}`);
      setPicked(new Set());
      setNote('');
    } catch (e) {
      if (e instanceof ApiError) toast('galat', e.message);
    }
  };
  const toggle = (id: string, on: boolean) =>
    setPicked((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });

  return (
    <section aria-labelledby="judul-setuju" className="flex flex-col gap-4">
      <h1 id="judul-setuju" className="text-2xl font-semibold">
        Antrean persetujuan {fy ? `TA ${fy}` : ''}
      </h1>
      <label className="flex max-w-sm flex-col gap-1 text-sm">
        Kelurahan
        <select className="min-h-11 rounded border border-slate-400 px-3" value={kelurahanId} onChange={(e) => setKelurahanId(e.target.value)}>
          <option value="">Semua</option>
          {(kel.data ?? []).map((k) => (
            <option key={k.id} value={k.id}>
              {k.name}
            </option>
          ))}
        </select>
      </label>
      {q.isError && <p role="alert">Galat: {q.error.message}</p>}
      <DataTable<ResidentListItem>
        caption="Data warga menunggu persetujuan"
        loading={q.isPending && !!fy}
        rows={rows}
        rowKey={(r) => r.id}
        empty="Tidak ada data yang menunggu"
        columns={[
          {
            key: 'pick',
            header: 'Pilih',
            render: (r) => (
              <input
                type="checkbox"
                className="h-5 w-5"
                aria-label={`Pilih ${r.fullName}`}
                checked={picked.has(r.id)}
                onChange={(e) => toggle(r.id, e.target.checked)}
              />
            ),
          },
          { key: 'n', header: 'Nama', render: (r) => r.fullName },
          { key: 'nik', header: 'NIK', render: (r) => (r.noNik ? 'Belum ada' : r.nikMasked) },
          { key: 'w', header: 'Kelurahan / RW / RT', render: (r) => `${r.kelurahanName} / ${r.rw} / ${r.rt}` },
          { key: 'u', header: 'Kelompok umur', render: (r) => AGE_LABEL[r.ageGroup] },
        ]}
      />
      {q.data?.nextCursor && <p className="text-sm">Menampilkan 50 data pertama; setujui per kelurahan untuk sisanya.</p>}
      <div className="flex flex-wrap items-end gap-2">
        <button
          type="button"
          disabled={picked.size === 0 || m.isPending}
          onClick={() => run('approve', 'picked')}
          className="min-h-11 rounded bg-blue-800 px-4 text-white disabled:opacity-50"
        >
          Setujui terpilih ({picked.size})
        </button>
        <button
          type="button"
          disabled={!kelurahanId || m.isPending}
          onClick={() => run('approve', 'kelurahan')}
          className="min-h-11 rounded border border-blue-800 px-4 text-blue-900 disabled:opacity-50"
        >
          Setujui semua di kelurahan ini
        </button>
        <label className="flex flex-col gap-1 text-sm">
          Catatan pengembalian
          <input className="min-h-11 rounded border border-slate-400 px-3" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <button
          type="button"
          disabled={picked.size === 0 || note.trim().length < 3 || m.isPending}
          onClick={() => run('return', 'picked')}
          className="min-h-11 rounded bg-red-800 px-4 text-white disabled:opacity-50"
        >
          Kembalikan terpilih
        </button>
      </div>
    </section>
  );
}
