import { Injectable } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { DbService } from '../../../db/db.module';
import { equipment, logisticsStock } from '../../../db/schema';

export const INVENTORY_TABLES = { equipment, logistics: logisticsStock } as const;
export type InventoryKind = keyof typeof INVENTORY_TABLES;
type Table = (typeof INVENTORY_TABLES)[InventoryKind];

/** Akses tabel peralatan dan stok logistik (struktur kolom bersama). */
@Injectable()
export class InventoryRepository {
  constructor(private readonly dbs: DbService) {}

  private t(kind: InventoryKind): Table {
    return INVENTORY_TABLES[kind];
  }

  list(kind: InventoryKind, fiscalYearId: string) {
    const t = this.t(kind);
    return this.dbs.db
      .select()
      .from(t)
      .where(eq(t.fiscalYearId, fiscalYearId))
      .orderBy(asc(t.name), asc(t.id));
  }

  async find(kind: InventoryKind, fiscalYearId: string, id: string) {
    const t = this.t(kind);
    const [row] = await this.dbs.db
      .select()
      .from(t)
      .where(and(eq(t.fiscalYearId, fiscalYearId), eq(t.id, id)))
      .limit(1);
    return row ?? null;
  }

  async insert(kind: InventoryKind, values: Record<string, unknown>) {
    const t = this.t(kind);
    const [row] = await this.dbs.db
      .insert(t)
      .values(values as typeof t.$inferInsert)
      .returning();
    return row!;
  }

  async update(
    kind: InventoryKind,
    id: string,
    rowVersion: number,
    values: Record<string, unknown>,
  ) {
    const t = this.t(kind);
    const [row] = await this.dbs.db
      .update(t)
      .set({ ...values, rowVersion: sql`${t.rowVersion} + 1` })
      .where(and(eq(t.id, id), eq(t.rowVersion, rowVersion)))
      .returning();
    return row ?? null;
  }

  async remove(kind: InventoryKind, id: string) {
    const t = this.t(kind);
    await this.dbs.db.delete(t).where(eq(t.id, id));
  }
}
