import {
  EQUIPMENT_SUPPORTS,
  type EquipmentDto,
  type EquipmentSupportKey,
  type LogisticsDto,
} from '@etangguh/shared';
import { type FormEvent, useState } from 'react';
import { FormField } from '../../../components/FormField';
import { useToast } from '../../../components/Toast';
import { ApiError } from '../../../lib/api-client';
import { Drawer } from '../residents/Drawer';
import { type InventoryKind, useInventoryActions } from './api';

const LABEL: Record<InventoryKind, string> = {
  equipment: 'peralatan',
  logistics: 'barang logistik',
};

/** Tambah/ubah peralatan (5.A.7) atau barang logistik (5.A.8). Baik + rusak tidak boleh melebihi jumlah. */
export function InventoryForm({
  fy,
  kind,
  item,
  onClose,
}: {
  fy: number;
  kind: InventoryKind;
  item?: EquipmentDto | LogisticsDto;
  onClose: () => void;
}) {
  const toast = useToast();
  const { save } = useInventoryActions(fy, kind);
  const [v, setV] = useState({
    name: item?.name ?? '',
    quantity: item ? String(item.quantity) : '',
    unit: item?.unit ?? '',
    locationText: item?.locationText ?? '',
    institution: item?.institution ?? '',
    qtyGood: item ? String(item.qtyGood) : '0',
    qtyBroken: item ? String(item.qtyBroken) : '0',
  });
  const [supports, setSupports] = useState<Record<EquipmentSupportKey, boolean>>(
    Object.fromEntries(
      EQUIPMENT_SUPPORTS.map(([k]) => [
        k,
        kind === 'equipment' && item ? (item as EquipmentDto)[k] : false,
      ]),
    ) as Record<EquipmentSupportKey, boolean>,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((s) => ({ ...s, [k]: e.target.value }));
  const good = Number(v.qtyGood || 0);
  const broken = Number(v.qtyBroken || 0);
  const over = v.quantity !== '' && good + broken > Number(v.quantity);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    const input = {
      name: v.name,
      quantity: Number(v.quantity),
      unit: v.unit,
      locationText: v.locationText || null,
      institution: v.institution || null,
      qtyGood: good,
      qtyBroken: broken,
      ...(kind === 'equipment' ? supports : {}),
      ...(item ? { rowVersion: item.rowVersion } : {}),
    };
    try {
      await save.mutateAsync({ id: item?.id, input });
      toast('sukses', `Data ${LABEL[kind]} disimpan`);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        toast('galat', err.message);
      }
    }
  };

  return (
    <Drawer title={`${item ? 'Ubah' : 'Tambah'} ${LABEL[kind]}`} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <FormField
          label="Nama"
          required
          value={v.name}
          error={errors.name}
          onChange={set('name')}
        />
        <div className="grid grid-cols-2 gap-3">
          <FormField
            label="Jumlah"
            required
            inputMode="decimal"
            value={v.quantity}
            error={errors.quantity}
            onChange={set('quantity')}
          />
          <FormField
            label="Satuan"
            required
            value={v.unit}
            error={errors.unit}
            onChange={set('unit')}
          />
        </div>
        {kind === 'equipment' && (
          <fieldset className="rounded border border-slate-300 p-3">
            <legend className="px-1 text-sm font-medium">
              Jenis dukungan operasi tanggap darurat
            </legend>
            {EQUIPMENT_SUPPORTS.map(([k, label]) => (
              <label key={k} className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={supports[k]}
                  onChange={(e) => setSupports((s) => ({ ...s, [k]: e.target.checked }))}
                />
                {label}
              </label>
            ))}
          </fieldset>
        )}
        <FormField label="Lokasi (posisi)" value={v.locationText} onChange={set('locationText')} />
        <FormField
          label="Institusi penanggung jawab"
          value={v.institution}
          onChange={set('institution')}
        />
        <div className="grid grid-cols-2 gap-3">
          <FormField
            label="Kondisi baik"
            inputMode="decimal"
            value={v.qtyGood}
            error={errors.qtyGood ?? (over ? 'Baik + rusak melebihi jumlah' : undefined)}
            onChange={set('qtyGood')}
          />
          <FormField
            label="Kondisi rusak"
            inputMode="decimal"
            value={v.qtyBroken}
            error={errors.qtyBroken}
            onChange={set('qtyBroken')}
          />
        </div>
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
            disabled={save.isPending || over}
            className="min-h-11 rounded bg-blue-800 px-4 text-white"
          >
            Simpan
          </button>
        </div>
      </form>
    </Drawer>
  );
}
