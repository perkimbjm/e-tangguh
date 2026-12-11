import { type HazardCode, type ResidentDetail, fromMask } from '@etangguh/shared';
import { type FormEvent, useState } from 'react';
import { FormField } from '../../../components/FormField';
import { useToast } from '../../../components/Toast';
import { ApiError, api } from '../../../lib/api-client';
import { useSession } from '../../../lib/session';
import { useKelurahanList } from '../regions';
import { toQuery, useSaveResident } from './api';
import { Drawer } from './Drawer';
import { HazardCheckboxes } from './HazardCheckboxes';
import { HomeLocationField, initialLocation, parseLocation } from './HomeLocationField';
import { todayWita } from './labels';

interface Draft {
  nik: string;
  noNik: boolean;
  noNikReason: string;
  fullName: string;
  gender: 'L' | 'P' | '';
  birthPlace: string;
  birthDate: string;
  kk: string;
  isFamilyHead: boolean;
  kelurahanId: string;
  rw: string;
  rt: string;
  address: string;
  isPoor: boolean;
  hasSpecialNeeds: boolean;
  specialNeeds: string;
  hazards: HazardCode[];
  source: string;
  sourceDate: string;
}

function initial(r: ResidentDetail | undefined, kelurahanId: string): Draft {
  return {
    nik: '',
    noNik: r ? r.noNik : false,
    noNikReason: r?.noNikReason ?? '',
    fullName: r?.fullName ?? '',
    gender: r?.gender ?? '',
    birthPlace: r?.birthPlace ?? '',
    birthDate: r?.birthDate ?? '',
    kk: r?.kk ?? '',
    isFamilyHead: r?.isFamilyHead ?? false,
    kelurahanId: r?.kelurahanId ?? kelurahanId,
    rw: r?.rw ?? '',
    rt: r?.rt ?? '',
    address: r?.address ?? '',
    isPoor: r?.isPoor ?? false,
    hasSpecialNeeds: r?.hasSpecialNeeds ?? false,
    specialNeeds: r?.specialNeeds ?? '',
    hazards: r ? fromMask(r.hazardMask) : [],
    source: r?.source ?? 'Pendataan langsung',
    sourceDate: r?.sourceDate ?? todayWita(),
  };
}

const sel = 'min-h-11 rounded border border-slate-400 px-3 py-2';

/** Formulir tambah/ubah warga. Identitas (NIK, nama, lahir) hanya diisi saat menambah. */
export function ResidentForm({ fy, resident, onClose }: { fy: number; resident?: ResidentDetail; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const kel = useKelurahanList();
  const save = useSaveResident(fy);
  const [d, setD] = useState<Draft>(() => initial(resident, user?.kelurahanId ?? ''));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [existing, setExisting] = useState<string | null>(null);
  const [loc, setLoc] = useState(() => initialLocation(resident));
  const canLocate = !!user && user.role !== 'pendata_kelurahan';
  const editing = !!resident;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  const checkNik = async () => {
    setExisting(null);
    if (!/^\d{16}$/.test(d.nik)) return;
    try {
      const page = await api<{ items: { fullName: string }[] }>(`/spm/${fy}/residents${toQuery({ nik: d.nik, active: 'semua' })}`);
      if (page.items[0]) setExisting(`NIK ini sudah terdaftar tahun ini atas nama ${page.items[0].fullName}`);
    } catch {
      /* pemeriksaan bantu saja; server tetap menolak data ganda */
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    const parsedLoc = canLocate ? parseLocation(loc) : null;
    if (parsedLoc && 'errors' in parsedLoc) {
      setErrors(parsedLoc.errors);
      return;
    }
    const common = {
      kk: d.kk || null,
      isFamilyHead: d.isFamilyHead,
      kelurahanId: d.kelurahanId,
      rw: d.rw,
      rt: d.rt,
      address: d.address,
      isPoor: d.isPoor,
      hasSpecialNeeds: d.hasSpecialNeeds,
      specialNeeds: d.hasSpecialNeeds ? d.specialNeeds : null,
      hazards: d.hazards.length ? d.hazards : undefined,
      source: d.source,
      sourceDate: d.sourceDate,
      ...(parsedLoc ? { homeLocation: parsedLoc.value } : {}),
    };
    const input = editing
      ? { ...common, rowVersion: resident.rowVersion }
      : {
          ...common,
          nik: d.noNik ? null : d.nik,
          noNikReason: d.noNik ? d.noNikReason : null,
          fullName: d.fullName,
          gender: d.gender as 'L' | 'P',
          birthPlace: d.birthPlace || null,
          birthDate: d.birthDate,
        };
    try {
      const res = await save.mutateAsync({ id: resident?.id, input });
      toast('sukses', editing ? 'Data warga diperbarui' : 'Warga ditambahkan');
      if (res.duplicateCandidates.length) {
        toast('info', `Ada ${res.duplicateCandidates.length} kemungkinan catatan ganda (tanpa NIK); periksa dengan admin BPBD`);
      }
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        toast('galat', err.message);
      }
    }
  };

  return (
    <Drawer title={editing ? `Ubah data ${resident.fullName}` : 'Tambah warga'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        {!editing && (
          <>
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" className="h-5 w-5" checked={d.noNik} onChange={(e) => set('noNik', e.target.checked)} />
              NIK belum ada
            </label>
            {d.noNik ? (
              <FormField
                label="Alasan NIK belum ada"
                required
                value={d.noNikReason}
                error={errors.noNikReason}
                onChange={(e) => set('noNikReason', e.target.value)}
              />
            ) : (
              <FormField
                label="NIK"
                required
                inputMode="numeric"
                autoComplete="off"
                maxLength={16}
                hint={existing ?? '16 digit; diperiksa apakah sudah terdaftar'}
                value={d.nik}
                error={errors.nik}
                onChange={(e) => set('nik', e.target.value.replace(/\D/g, ''))}
                onBlur={checkNik}
              />
            )}
            <FormField label="Nama lengkap" required value={d.fullName} error={errors.fullName} onChange={(e) => set('fullName', e.target.value)} />
            <label className="flex flex-col gap-1 text-sm">
              Jenis kelamin *
              <select className={sel} value={d.gender} onChange={(e) => set('gender', e.target.value as Draft['gender'])} required>
                <option value="">Pilih</option>
                <option value="L">L (laki-laki)</option>
                <option value="P">P (perempuan)</option>
              </select>
              {errors.gender && <span className="text-red-800">Galat: {errors.gender}</span>}
            </label>
            <FormField label="Tempat lahir" value={d.birthPlace} onChange={(e) => set('birthPlace', e.target.value)} />
            <FormField
              label="Tanggal lahir"
              type="date"
              required
              max={todayWita()}
              value={d.birthDate}
              error={errors.birthDate}
              onChange={(e) => set('birthDate', e.target.value)}
            />
          </>
        )}
        <FormField
          label="Nomor KK"
          inputMode="numeric"
          autoComplete="off"
          maxLength={16}
          value={d.kk}
          error={errors.kk}
          onChange={(e) => set('kk', e.target.value.replace(/\D/g, ''))}
        />
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className="h-5 w-5" checked={d.isFamilyHead} onChange={(e) => set('isFamilyHead', e.target.checked)} />
          Kepala keluarga
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Kelurahan *
          <select
            className={sel}
            value={d.kelurahanId}
            disabled={user?.role === 'pendata_kelurahan'}
            onChange={(e) => set('kelurahanId', e.target.value)}
          >
            <option value="">Pilih</option>
            {(kel.data ?? []).map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
          {errors.kelurahanId && <span className="text-red-800">Galat: {errors.kelurahanId}</span>}
        </label>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="RW" required inputMode="numeric" value={d.rw} error={errors.rw} onChange={(e) => set('rw', e.target.value)} />
          <FormField label="RT" required inputMode="numeric" value={d.rt} error={errors.rt} onChange={(e) => set('rt', e.target.value)} />
        </div>
        <FormField label="Alamat" required value={d.address} error={errors.address} onChange={(e) => set('address', e.target.value)} />
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className="h-5 w-5" checked={d.isPoor} onChange={(e) => set('isPoor', e.target.checked)} />
          Kondisi ekonomi miskin
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className="h-5 w-5" checked={d.hasSpecialNeeds} onChange={(e) => set('hasSpecialNeeds', e.target.checked)} />
          Berkebutuhan khusus
        </label>
        {d.hasSpecialNeeds && (
          <FormField
            label="Jenis kebutuhan khusus"
            required
            value={d.specialNeeds}
            error={errors.specialNeeds}
            onChange={(e) => set('specialNeeds', e.target.value)}
          />
        )}
        {canLocate && (
          <HomeLocationField
            value={loc}
            errors={{ lat: errors.lat ?? errors['homeLocation.lat'], lon: errors.lon ?? errors['homeLocation.lon'], homeLocation: errors.homeLocation }}
            onChange={setLoc}
          />
        )}
        <HazardCheckboxes legend="Jenis kerawanan (kosongkan untuk mengikuti kawasan)" value={d.hazards} onChange={(v) => set('hazards', v)} />
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Sumber data" required value={d.source} error={errors.source} onChange={(e) => set('source', e.target.value)} />
          <FormField
            label="Tanggal sumber"
            type="date"
            required
            value={d.sourceDate}
            error={errors.sourceDate}
            onChange={(e) => set('sourceDate', e.target.value)}
          />
        </div>
        {user?.role === 'pendata_kelurahan' && <p className="text-sm">Data dari pendata menunggu persetujuan BPBD sebelum masuk laporan.</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 rounded border border-slate-500 px-4">
            Batal
          </button>
          <button type="submit" disabled={save.isPending} className="min-h-11 rounded bg-blue-800 px-4 text-white disabled:opacity-60">
            {save.isPending ? 'Menyimpan…' : 'Simpan'}
          </button>
        </div>
      </form>
    </Drawer>
  );
}
