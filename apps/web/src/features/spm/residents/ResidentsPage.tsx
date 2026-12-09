import { useState } from 'react';
import { useFiscalYear } from '../../../lib/fiscal-year';
import { useSession } from '../../../lib/session';
import { type ResidentFilter, useResidents } from './api';
import { ResidentDetailDrawer } from './ResidentDetailDrawer';
import { ResidentFilters } from './ResidentFilters';
import { ResidentForm } from './ResidentForm';
import { ResidentsTable } from './ResidentsTable';

export function ResidentsPage() {
  const { selected } = useFiscalYear();
  const { user } = useSession();
  const fy = selected?.year;
  const [filter, setFilter] = useState<ResidentFilter>({});
  const [cursors, setCursors] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const q = useResidents(fy, filter);
  const writable = selected?.status !== 'final';

  return (
    <section aria-labelledby="judul-warga" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 id="judul-warga" className="text-2xl font-semibold">
          Data warga {fy ? `TA ${fy}` : ''}
        </h1>
        {writable && user && (
          <button type="button" className="min-h-11 rounded bg-blue-800 px-4 text-white" onClick={() => setCreating(true)}>
            Tambah warga
          </button>
        )}
      </div>
      {!fy && <p>Belum ada tahun anggaran. Hubungi admin BPBD.</p>}
      <ResidentFilters
        value={filter}
        onChange={(f) => {
          setCursors([]);
          setFilter(f);
        }}
      />
      {q.isError && <p role="alert">Galat: {q.error.message}</p>}
      <ResidentsTable rows={q.data?.items ?? []} loading={q.isPending && !!fy} onOpen={setOpenId} />
      <nav aria-label="Halaman daftar" className="flex gap-2">
        <button
          type="button"
          disabled={cursors.length === 0}
          className="min-h-11 rounded border border-slate-500 px-4 disabled:opacity-50"
          onClick={() => {
            const prev = cursors.slice(0, -1);
            setCursors(prev);
            setFilter((f) => ({ ...f, cursor: prev.at(-1) }));
          }}
        >
          Sebelumnya
        </button>
        <button
          type="button"
          disabled={!q.data?.nextCursor}
          className="min-h-11 rounded border border-slate-500 px-4 disabled:opacity-50"
          onClick={() => {
            const next = q.data!.nextCursor!;
            setCursors((c) => [...c, next]);
            setFilter((f) => ({ ...f, cursor: next }));
          }}
        >
          Berikutnya
        </button>
      </nav>
      {openId && fy && <ResidentDetailDrawer fy={fy} id={openId} writable={writable} onClose={() => setOpenId(null)} />}
      {creating && fy && <ResidentForm fy={fy} onClose={() => setCreating(false)} />}
    </section>
  );
}
