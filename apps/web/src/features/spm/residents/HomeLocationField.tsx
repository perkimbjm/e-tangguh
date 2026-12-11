import { type ResidentDetail, inServiceArea, parseDegree } from '@etangguh/shared';
import { FormField } from '../../../components/FormField';

export interface LocationDraft {
  lat: string;
  lon: string;
}

export function initialLocation(r: ResidentDetail | undefined): LocationDraft {
  const p = r?.homeLocation;
  return p ? { lat: String(p.lat), lon: String(p.lon) } : { lat: '', lon: '' };
}

/**
 * Mengubah isian menjadi nilai API: `null` bila keduanya kosong (menghapus titik),
 * `{ lat, lon }` bila sah, atau pesan galat per kolom.
 */
export function parseLocation(d: LocationDraft): { value: { lat: number; lon: number } | null } | { errors: Record<string, string> } {
  if (!d.lat.trim() && !d.lon.trim()) return { value: null };
  const lat = parseDegree(d.lat);
  const lon = parseDegree(d.lon);
  const errors: Record<string, string> = {};
  if (typeof lat !== 'number') errors.lat = 'Lintang wajib berupa angka desimal, mis. -3.3194';
  if (typeof lon !== 'number') errors.lon = 'Bujur wajib berupa angka desimal, mis. 114.5908';
  if (typeof lat === 'number' && typeof lon === 'number' && !inServiceArea({ lat, lon })) {
    errors.lat = 'Titik berada di luar wilayah layanan; periksa urutan lintang/bujur';
  }
  return Object.keys(errors).length ? { errors } : { value: { lat: lat as number, lon: lon as number } };
}

/**
 * Titik koordinat rumah (WGS84, derajat desimal). Hanya ditampilkan untuk operator/admin
 * BPBD; pendata kelurahan tidak melihat maupun mengisi kolom ini.
 */
export function HomeLocationField({
  value,
  errors,
  onChange,
}: {
  value: LocationDraft;
  errors: Record<string, string | undefined>;
  onChange: (v: LocationDraft) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2 rounded border border-slate-300 p-3">
      <legend className="px-1 text-sm font-medium">Titik koordinat rumah (opsional, khusus BPBD)</legend>
      <p className="text-xs text-slate-600">Derajat desimal WGS84. Kosongkan keduanya untuk menghapus titik.</p>
      <div className="grid grid-cols-2 gap-3">
        <FormField
          label="Lintang"
          inputMode="decimal"
          autoComplete="off"
          placeholder="-3.3194"
          value={value.lat}
          error={errors.lat ?? errors.homeLocation}
          onChange={(e) => onChange({ ...value, lat: e.target.value })}
        />
        <FormField
          label="Bujur"
          inputMode="decimal"
          autoComplete="off"
          placeholder="114.5908"
          value={value.lon}
          error={errors.lon}
          onChange={(e) => onChange({ ...value, lon: e.target.value })}
        />
      </div>
    </fieldset>
  );
}
