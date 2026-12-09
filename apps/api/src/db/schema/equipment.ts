import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, numeric, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { baseColumns } from './_types';
import { fiscalYears } from './fiscal-years';

const qty = (name: string) => numeric(name, { precision: 14, scale: 2, mode: 'number' });

/** Peralatan pendukung operasi tanggap darurat (Form 5.A.7). */
export const equipment = pgTable(
  'equipment',
  {
    ...baseColumns(),
    fiscalYearId: uuid('fiscal_year_id')
      .notNull()
      .references(() => fiscalYears.id),
    name: text('name').notNull(),
    quantity: qty('quantity').notNull(),
    unit: text('unit').notNull(),
    supportKajiCepat: boolean('support_kaji_cepat').notNull().default(false),
    supportPencarian: boolean('support_pencarian').notNull().default(false),
    supportKorbanMeninggal: boolean('support_korban_meninggal').notNull().default(false),
    supportMedis: boolean('support_medis').notNull().default(false),
    supportPengungsian: boolean('support_pengungsian').notNull().default(false),
    locationText: text('location_text'),
    institution: text('institution'),
    qtyGood: qty('qty_good').notNull().default(0),
    qtyBroken: qty('qty_broken').notNull().default(0),
    rowVersion: integer('row_version').notNull().default(1),
  },
  (t) => [
    index('equipment_fy_idx').on(t.fiscalYearId),
    check('equipment_qty', sql`${t.quantity} >= 0 AND ${t.qtyGood} >= 0 AND ${t.qtyBroken} >= 0 AND ${t.qtyGood} + ${t.qtyBroken} <= ${t.quantity}`),
  ],
);

export type EquipmentRow = typeof equipment.$inferSelect;
