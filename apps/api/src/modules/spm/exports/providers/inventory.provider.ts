import {
  EQUIPMENT_SUPPORTS,
  type EquipmentDto,
  form5A7,
  form5A8,
  type LogisticsDto,
} from '@etangguh/shared';
import type { ExportSheet } from '../export-types';

const num = (n: number) => (Number.isInteger(n) ? n : Number(n.toFixed(2)));
const amount = (r: LogisticsDto) => `${num(r.quantity)} ${r.unit}`;

/** Form 5.A.7: kolom 4-8 centang jenis dukungan; kolom 11-12 berisi JUMLAH baik/rusak. */
export function form5A7Sheet(rows: EquipmentDto[]): ExportSheet {
  return {
    form: form5A7,
    notes: [
      ...(rows.length ? [] : ['Nihil: belum ada peralatan tercatat.']),
      'Kolom 11-12 (kondisi) diisi jumlah baik/rusak, bukan tanda centang (perlu konfirmasi BPBD).',
    ],
    rows: rows.map((r, i) => [
      i + 1,
      r.name,
      amount(r),
      ...EQUIPMENT_SUPPORTS.map(([k]) => r[k] || null),
      r.locationText ?? '',
      r.institution ?? '',
      num(r.qtyGood),
      num(r.qtyBroken),
    ]),
  };
}

/** Form 5.A.8: kolom 6-7 jumlah sesuai kondisi barang. */
export function form5A8Sheet(rows: LogisticsDto[]): ExportSheet {
  return {
    form: form5A8,
    notes: rows.length ? [] : ['Nihil: belum ada stok logistik tercatat.'],
    rows: rows.map((r, i) => [
      i + 1,
      r.name,
      amount(r),
      r.locationText ?? '',
      r.institution ?? '',
      num(r.qtyGood),
      num(r.qtyBroken),
    ]),
  };
}
