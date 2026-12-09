import { z } from 'zod';

export const EQUIPMENT_SUPPORTS = [
  ['supportKajiCepat', 'Kaji cepat'],
  ['supportPencarian', 'Pencarian orang hilang'],
  ['supportKorbanMeninggal', 'Penanganan korban meninggal'],
  ['supportMedis', 'Penanganan medis'],
  ['supportPengungsian', 'Fasilitas pengungsian'],
] as const;
export type EquipmentSupportKey = (typeof EQUIPMENT_SUPPORTS)[number][0];

const qty = z.number().min(0, 'Tidak boleh negatif').max(1e12);
const base = {
  name: z.string().trim().min(1, 'Nama wajib diisi').max(300),
  quantity: qty,
  unit: z.string().trim().min(1, 'Satuan wajib diisi').max(50),
  locationText: z.string().trim().max(300).nullish(),
  institution: z.string().trim().max(300).nullish(),
  qtyGood: qty.default(0),
  qtyBroken: qty.default(0),
};
const supports = Object.fromEntries(
  EQUIPMENT_SUPPORTS.map(([k]) => [k, z.boolean().default(false)]),
) as Record<EquipmentSupportKey, z.ZodDefault<z.ZodBoolean>>;
const rowVersion = { rowVersion: z.number().int().positive() };

function qtyRule(
  v: { quantity: number; qtyGood: number; qtyBroken: number },
  ctx: z.RefinementCtx,
) {
  if (v.qtyGood + v.qtyBroken > v.quantity) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['qtyGood'],
      message: 'Jumlah baik + rusak melebihi jumlah ketersediaan',
    });
  }
}

export const equipmentInputSchema = z.object({ ...base, ...supports }).superRefine(qtyRule);
export type EquipmentInput = z.infer<typeof equipmentInputSchema>;
export const equipmentUpdateSchema = z
  .object({ ...base, ...supports, ...rowVersion })
  .superRefine(qtyRule);
export type EquipmentUpdateInput = z.infer<typeof equipmentUpdateSchema>;

export const logisticsInputSchema = z.object(base).superRefine(qtyRule);
export type LogisticsInput = z.infer<typeof logisticsInputSchema>;
export const logisticsUpdateSchema = z.object({ ...base, ...rowVersion }).superRefine(qtyRule);
export type LogisticsUpdateInput = z.infer<typeof logisticsUpdateSchema>;

export interface LogisticsDto {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  locationText: string | null;
  institution: string | null;
  qtyGood: number;
  qtyBroken: number;
  rowVersion: number;
}

export type EquipmentDto = LogisticsDto & Record<EquipmentSupportKey, boolean>;
