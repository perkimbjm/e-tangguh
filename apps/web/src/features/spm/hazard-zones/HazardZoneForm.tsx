import type { HazardCode, HazardZoneDto } from '@etangguh/shared';
import { fromMask } from '@etangguh/shared';
import { type FormEvent, useState } from 'react';
import { FormField } from '../../../components/FormField';
import { useToast } from '../../../components/Toast';
import { ApiError } from '../../../lib/api-client';
import { useKelurahanList } from '../regions';
import { Drawer } from '../residents/Drawer';
import { HazardCheckboxes } from '../residents/HazardCheckboxes';
import { useHazardZoneActions } from './api';

export function HazardZoneForm({ fy, zone, onClose }: { fy: number; zone?: HazardZoneDto; onClose: () => void }) {
  const kel = useKelurahanList();
  const toast = useToast();
  const { save } = useHazardZoneActions(fy);
  const [kelurahanId, setKel] = useState(zone?.kelurahanId ?? '');
  const [rw, setRw] = useState(zone?.rw ?? '');
  const [rt, setRt] = useState(zone?.rt ?? '');
  const [hazards, setHazards] = useState<HazardCode[]>(zone ? fromMask(zone.hazardMask) : []);
  const [basis, setBasis] = useState<'krb' | 'keputusan_bpbd'>(zone?.basis ?? 'keputusan_bpbd');
  const [basisRef, setBasisRef] = useState(zone?.basisRef ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    try {
      await save.mutateAsync({ id: zone?.id, input: { kelurahanId, rw, rt: rt || null, hazards, basis, basisRef } });
      toast('sukses', 'Kawasan rawan disimpan');
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        toast('galat', err.message);
      }
    }
  };

  return (
    <Drawer title={zone ? 'Ubah kawasan rawan' : 'Tambah kawasan rawan'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <label className="flex flex-col gap-1 text-sm">
          Kelurahan *
          <select className="min-h-11 rounded border border-slate-400 px-3" value={kelurahanId} onChange={(e) => setKel(e.target.value)}>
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
          <FormField label="RW" required inputMode="numeric" value={rw} error={errors.rw} onChange={(e) => setRw(e.target.value)} />
          <FormField label="RT" hint="Kosongkan untuk seluruh RW" inputMode="numeric" value={rt} error={errors.rt} onChange={(e) => setRt(e.target.value)} />
        </div>
        <HazardCheckboxes legend="Jenis bencana *" value={hazards} onChange={setHazards} />
        {errors.hazards && <p className="text-sm text-red-800">Galat: {errors.hazards}</p>}
        <fieldset className="flex flex-col gap-1">
          <legend className="text-sm font-medium">Dasar penetapan *</legend>
          <label className="flex min-h-11 items-center gap-2">
            <input type="radio" name="basis" className="h-5 w-5" checked={basis === 'krb'} onChange={() => setBasis('krb')} />
            Peta kawasan rawan bencana (KRB)
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input type="radio" name="basis" className="h-5 w-5" checked={basis === 'keputusan_bpbd'} onChange={() => setBasis('keputusan_bpbd')} />
            Keputusan BPBD
          </label>
        </fieldset>
        <FormField label="Nomor/judul dokumen dasar" required value={basisRef} error={errors.basisRef} onChange={(e) => setBasisRef(e.target.value)} />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 rounded border border-slate-500 px-4">
            Batal
          </button>
          <button type="submit" disabled={save.isPending} className="min-h-11 rounded bg-blue-800 px-4 text-white">
            Simpan
          </button>
        </div>
      </form>
    </Drawer>
  );
}
