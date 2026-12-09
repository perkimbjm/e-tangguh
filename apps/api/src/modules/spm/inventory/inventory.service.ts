import {
  EQUIPMENT_SUPPORTS,
  type EquipmentDto,
  type LogisticsDto,
  type SessionUser,
} from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { Errors } from '../../../common/errors/api-exception';
import type { EquipmentRow, LogisticsStockRow } from '../../../db/schema';
import { FiscalYearsService } from '../fiscal-years/fiscal-years.service';
import { type InventoryKind, InventoryRepository } from './inventory.repository';

const NOT_FOUND: Record<InventoryKind, string> = {
  equipment: 'Peralatan tidak ditemukan',
  logistics: 'Barang logistik tidak ditemukan',
};

export function toDto(
  kind: InventoryKind,
  r: EquipmentRow | LogisticsStockRow,
): EquipmentDto | LogisticsDto {
  const base: LogisticsDto = {
    id: r.id,
    name: r.name,
    quantity: Number(r.quantity),
    unit: r.unit,
    locationText: r.locationText,
    institution: r.institution,
    qtyGood: Number(r.qtyGood),
    qtyBroken: Number(r.qtyBroken),
    rowVersion: r.rowVersion,
  };
  if (kind === 'logistics') return base;
  const e = r as EquipmentRow;
  return {
    ...base,
    ...Object.fromEntries(EQUIPMENT_SUPPORTS.map(([k]) => [k, e[k]])),
  } as EquipmentDto;
}

/** Inventaris peralatan (5.A.7) dan stok logistik (5.A.8) per tahun anggaran. */
@Injectable()
export class InventoryService {
  constructor(
    private readonly repo: InventoryRepository,
    private readonly years: FiscalYearsService,
  ) {}

  async list(kind: InventoryKind, year: number) {
    const fy = await this.years.get(year);
    return (await this.repo.list(kind, fy.id)).map((r) => toDto(kind, r));
  }

  async create(
    kind: InventoryKind,
    user: SessionUser,
    year: number,
    input: Record<string, unknown>,
  ) {
    const fy = await this.years.assertWritable(year);
    return toDto(
      kind,
      await this.repo.insert(kind, { ...input, fiscalYearId: fy.id, createdBy: user.id }),
    );
  }

  async update(
    kind: InventoryKind,
    year: number,
    id: string,
    input: Record<string, unknown> & { rowVersion: number },
  ) {
    const fy = await this.years.assertWritable(year);
    if (!(await this.repo.find(kind, fy.id, id))) throw Errors.notFound(NOT_FOUND[kind]);
    const { rowVersion, ...values } = input;
    const row = await this.repo.update(kind, id, rowVersion, values);
    if (!row) throw Errors.staleVersion();
    return toDto(kind, row);
  }

  async remove(kind: InventoryKind, year: number, id: string) {
    const fy = await this.years.assertWritable(year);
    if (!(await this.repo.find(kind, fy.id, id))) throw Errors.notFound(NOT_FOUND[kind]);
    await this.repo.remove(kind, id);
    return { id };
  }
}
