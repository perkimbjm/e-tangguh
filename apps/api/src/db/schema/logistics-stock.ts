import { sql } from 'drizzle-orm';
import { check, index, integer, numeric, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { baseColumns } from './_types';
import { fiscalYears } from './fiscal-years';

const qty = (name: string) => numeric(name, { precision: 14, scale: 2, mode: 'number' });

/** Stok logistik pengungsian (Form 5.A.8). */
export const logisticsStock = pgTable(
  'logistics_stock',
  {
    ...baseColumns(),
    fiscalYearId: uuid('fiscal_year_id')
      .notNull()
      .references(() => fiscalYears.id),
    name: text('name').notNull(),
    quantity: qty('quantity').notNull(),
    unit: text('unit').notNull(),
    locationText: text('location_text'),
    institution: text('institution'),
    qtyGood: qty('qty_good').notNull().default(0),
    qtyBroken: qty('qty_broken').notNull().default(0),
    rowVersion: integer('row_version').notNull().default(1),
  },
  (t) => [
    index('logistics_stock_fy_idx').on(t.fiscalYearId),
    check('logistics_stock_qty', sql`${t.quantity} >= 0 AND ${t.qtyGood} >= 0 AND ${t.qtyBroken} >= 0 AND ${t.qtyGood} + ${t.qtyBroken} <= ${t.quantity}`),
  ],
);

export type LogisticsStockRow = typeof logisticsStock.$inferSelect;
