import { type EventDto, HAZARDS, type HazardCode } from '@etangguh/shared';
import { type FormEvent, useState } from 'react';
import { FormField } from '../../../components/FormField';
import { useToast } from '../../../components/Toast';
import { ApiError } from '../../../lib/api-client';
import { useKelurahanList } from '../regions';
import { Drawer } from '../residents/Drawer';
import { toIsoWita, toLocalWita, useEventActions } from './api';

/** Tambah/ubah kejadian. Waktu diisi dalam WITA; status darurat dihitung server dari waktu laporan. */
export function EventForm({
  fy,
  event,
  onClose,
}: {
  fy: number;
  event?: EventDto;
  onClose: () => void;
}) {
  const kel = useKelurahanList();
  const toast = useToast();
  const { save } = useEventActions(fy);
  const [v, setV] = useState({
    name: event?.name ?? '',
    hazardType: (event?.hazardType ?? 'banjir') as HazardCode,
    occurredAt: toLocalWita(event?.occurredAt),
    reportedAt: toLocalWita(event?.reportedAt),
    locationText: event?.locationText ?? '',
    kelurahanId: event?.kelurahanId ?? '',
    latitude: event?.latitude?.toString() ?? '',
    longitude: event?.longitude?.toString() ?? '',
    emergencyDeclaredAt: toLocalWita(event?.emergencyDeclaredAt),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    const input = {
      name: v.name,
      hazardType: v.hazardType,
      occurredAt: toIsoWita(v.occurredAt),
      reportedAt: toIsoWita(v.reportedAt),
      locationText: v.locationText,
      kelurahanId: v.kelurahanId || null,
      latitude: v.latitude ? Number(v.latitude) : null,
      longitude: v.longitude ? Number(v.longitude) : null,
      emergencyDeclaredAt: v.emergencyDeclaredAt ? toIsoWita(v.emergencyDeclaredAt) : null,
    };
    try {
      await save.mutateAsync({
        id: event?.id,
        input: event ? { ...input, rowVersion: event.rowVersion } : input,
      });
      toast('sukses', 'Kejadian disimpan');
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        toast('galat', err.message);
      }
    }
  };

  return (
    <Drawer title={event ? 'Ubah kejadian' : 'Catat kejadian'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <FormField
          label="Nama kejadian"
          required
          value={v.name}
          error={errors.name}
          onChange={set('name')}
        />
        <label className="flex flex-col gap-1 text-sm">
          Jenis bencana *
          <select
            className="min-h-11 rounded border border-slate-400 px-3"
            value={v.hazardType}
            onChange={set('hazardType')}
          >
            {HAZARDS.map((h) => (
              <option key={h.code} value={h.code}>
                {h.name}
              </option>
            ))}
          </select>
        </label>
        <FormField
          label="Waktu kejadian (WITA)"
          type="datetime-local"
          required
          value={v.occurredAt}
          error={errors.occurredAt}
          onChange={set('occurredAt')}
        />
        <FormField
          label="Waktu laporan diterima (WITA)"
          type="datetime-local"
          required
          value={v.reportedAt}
          error={errors.reportedAt}
          onChange={set('reportedAt')}
        />
        <FormField
          label="Lokasi"
          required
          value={v.locationText}
          error={errors.locationText}
          onChange={set('locationText')}
        />
        <label className="flex flex-col gap-1 text-sm">
          Kelurahan
          <select
            className="min-h-11 rounded border border-slate-400 px-3"
            value={v.kelurahanId}
            onChange={set('kelurahanId')}
          >
            <option value="">Tidak diketahui / lintas kelurahan</option>
            {(kel.data ?? []).map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <FormField
            label="Lintang"
            inputMode="decimal"
            value={v.latitude}
            error={errors.latitude}
            onChange={set('latitude')}
          />
          <FormField
            label="Bujur"
            inputMode="decimal"
            value={v.longitude}
            onChange={set('longitude')}
          />
        </div>
        <FormField
          label="Penetapan status darurat (WITA)"
          hint="Kosongkan bila status darurat tidak dikeluarkan"
          type="datetime-local"
          value={v.emergencyDeclaredAt}
          error={errors.emergencyDeclaredAt}
          onChange={set('emergencyDeclaredAt')}
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded border border-slate-500 px-4"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={save.isPending}
            className="min-h-11 rounded bg-blue-800 px-4 text-white"
          >
            Simpan
          </button>
        </div>
      </form>
    </Drawer>
  );
}
