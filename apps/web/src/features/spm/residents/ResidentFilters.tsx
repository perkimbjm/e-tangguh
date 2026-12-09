import { type FormEvent, useState } from 'react';
import { useSession } from '../../../lib/session';
import { useKelurahanList } from '../regions';
import type { ResidentFilter } from './api';

const selectCls = 'min-h-11 rounded border border-slate-400 px-3 py-2';

/** Filter daftar warga. Pencarian NIK dikirim utuh ke server dan tidak disimpan di URL. */
export function ResidentFilters({ value, onChange }: { value: ResidentFilter; onChange: (f: ResidentFilter) => void }) {
  const { user } = useSession();
  const kel = useKelurahanList();
  const [draft, setDraft] = useState<ResidentFilter>(value);
  const set = (k: keyof ResidentFilter, v: string) => setDraft((d) => ({ ...d, [k]: v || undefined }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onChange({ ...draft, cursor: undefined });
  };
  return (
    <form onSubmit={submit} aria-label="Saring daftar warga" className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {user?.role !== 'pendata_kelurahan' && (
        <label className="flex flex-col gap-1 text-sm">
          Kelurahan
          <select className={selectCls} value={draft.kelurahanId ?? ''} onChange={(e) => set('kelurahanId', e.target.value)}>
            <option value="">Semua</option>
            {(kel.data ?? []).map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="flex flex-col gap-1 text-sm">
        RW
        <input className={selectCls} inputMode="numeric" value={draft.rw ?? ''} onChange={(e) => set('rw', e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        RT
        <input className={selectCls} inputMode="numeric" value={draft.rt ?? ''} onChange={(e) => set('rt', e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Status
        <select className={selectCls} value={draft.status ?? ''} onChange={(e) => set('status', e.target.value)}>
          <option value="">Semua</option>
          <option value="menunggu">Menunggu</option>
          <option value="disetujui">Disetujui</option>
          <option value="dikembalikan">Dikembalikan</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Nama
        <input className={selectCls} value={draft.q ?? ''} onChange={(e) => set('q', e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        NIK (16 digit)
        <input
          className={selectCls}
          inputMode="numeric"
          autoComplete="off"
          pattern="\d{16}"
          value={draft.nik ?? ''}
          onChange={(e) => set('nik', e.target.value.replace(/\D/g, ''))}
        />
      </label>
      <div className="flex items-end gap-2 sm:col-span-3 lg:col-span-6">
        <button type="submit" className="min-h-11 rounded bg-blue-800 px-4 text-white">
          Terapkan
        </button>
        <button
          type="button"
          className="min-h-11 rounded border border-slate-500 px-4"
          onClick={() => {
            setDraft({});
            onChange({});
          }}
        >
          Atur ulang
        </button>
      </div>
    </form>
  );
}
