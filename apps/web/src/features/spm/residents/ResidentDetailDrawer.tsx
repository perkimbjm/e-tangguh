import { INACTIVE_REASONS, type ResidentDetail } from '@etangguh/shared';
import { type FormEvent, type ReactNode, useState } from 'react';
import { useToast } from '../../../components/Toast';
import { ApiError } from '../../../lib/api-client';
import { useDeactivateResident, useResident } from './api';
import { Drawer } from './Drawer';
import { AGE_LABEL, APPROVAL_LABEL, hazardNames, todayWita } from './labels';
import { ResidentForm } from './ResidentForm';

const REASON_LABEL: Record<(typeof INACTIVE_REASONS)[number], string> = {
  meninggal: 'Meninggal dunia',
  pindah: 'Pindah domisili',
  lainnya: 'Lainnya',
};

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-2 border-b border-slate-200 py-1">
      <dt className="font-medium">{label}</dt>
      <dd className="col-span-2">{value ?? '-'}</dd>
    </div>
  );
}

function Deactivate({ fy, r, onDone }: { fy: number; r: ResidentDetail; onDone: () => void }) {
  const m = useDeactivateResident(fy);
  const toast = useToast();
  const [reason, setReason] = useState<(typeof INACTIVE_REASONS)[number]>('pindah');
  const [date, setDate] = useState(todayWita());
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await m.mutateAsync({ id: r.id, input: { reason, date, rowVersion: r.rowVersion } });
      toast('sukses', 'Warga dinonaktifkan; riwayat tetap tersimpan');
      onDone();
    } catch (err) {
      if (err instanceof ApiError) toast('galat', err.message);
    }
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2 rounded border border-slate-300 p-3" aria-label="Nonaktifkan warga">
      <label className="flex flex-col gap-1 text-sm">
        Alasan
        <select className="min-h-11 rounded border border-slate-400 px-3" value={reason} onChange={(e) => setReason(e.target.value as typeof reason)}>
          {INACTIVE_REASONS.map((x) => (
            <option key={x} value={x}>
              {REASON_LABEL[x]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Tanggal
        <input type="date" className="min-h-11 rounded border border-slate-400 px-3" value={date} max={todayWita()} onChange={(e) => setDate(e.target.value)} />
      </label>
      <button type="submit" disabled={m.isPending} className="min-h-11 rounded bg-red-800 px-4 text-white">
        Nonaktifkan
      </button>
    </form>
  );
}

/** Rincian warga dengan NIK/KK utuh. Setiap pembukaan dicatat di log audit oleh server. */
export function ResidentDetailDrawer({ fy, id, writable, onClose }: { fy: number; id: string; writable: boolean; onClose: () => void }) {
  const q = useResident(fy, id);
  const [editing, setEditing] = useState(false);
  const r = q.data;
  if (editing && r) return <ResidentForm fy={fy} resident={r} onClose={() => setEditing(false)} />;
  return (
    <Drawer title={r ? r.fullName : 'Rincian warga'} onClose={onClose}>
      <p className="text-sm text-slate-700">Pembukaan rincian ini tercatat di log audit. Jangan menyalin NIK/KK ke luar sistem.</p>
      {q.isPending && <p role="status">Memuat…</p>}
      {q.isError && <p role="alert">Galat: {q.error.message}</p>}
      {r && (
        <>
          <dl className="text-sm">
            <Row label="NIK" value={r.nik ?? <em>Belum ada — {r.noNikReason}</em>} />
            <Row label="No. KK" value={r.kk} />
            <Row label="Kepala keluarga" value={r.isFamilyHead ? 'Ya' : 'Tidak'} />
            <Row label="Jenis kelamin" value={r.gender} />
            <Row label="Tempat, tanggal lahir" value={`${r.birthPlace ?? '-'}, ${r.birthDate ?? '-'}`} />
            <Row label="Kelompok umur" value={`${AGE_LABEL[r.ageGroup]}${r.ageGroupOverrideReason ? ` (dikoreksi: ${r.ageGroupOverrideReason})` : ''}`} />
            <Row label="Alamat" value={r.address} />
            {r.homeLocation !== undefined && (
              <Row label="Titik koordinat rumah" value={r.homeLocation ? `${r.homeLocation.lat}, ${r.homeLocation.lon}` : 'Belum diisi'} />
            )}
            <Row label="Kelurahan / RW / RT" value={`${r.kelurahanName} / ${r.rw} / ${r.rt}`} />
            <Row label="Kondisi ekonomi" value={r.isPoor ? 'Miskin' : 'Tidak miskin'} />
            <Row label="Berkebutuhan khusus" value={r.hasSpecialNeeds ? `Ya — ${r.specialNeeds}` : 'Tidak'} />
            <Row label="Kerawanan" value={hazardNames(r.hazardMask)} />
            <Row label="Status" value={`${APPROVAL_LABEL[r.approvalStatus]}${r.approvalNote ? ` — ${r.approvalNote}` : ''}`} />
            <Row label="Aktif" value={r.isActive ? 'Ya' : `Tidak (${r.inactiveReason}, ${r.inactiveDate})`} />
            <Row label="Sumber" value={`${r.source} (${r.sourceDate})`} />
          </dl>
          {writable && r.isActive && (
            <div className="flex flex-col gap-3">
              <button type="button" className="min-h-11 self-start rounded bg-blue-800 px-4 text-white" onClick={() => setEditing(true)}>
                Ubah data
              </button>
              <Deactivate fy={fy} r={r} onDone={onClose} />
            </div>
          )}
        </>
      )}
    </Drawer>
  );
}
