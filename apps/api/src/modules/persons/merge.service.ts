import { Injectable } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { Errors } from '../../common/errors/api-exception';
import { DbService } from '../../db/db.module';
import { dataCorrections, families, persons, residentRecords } from '../../db/schema';

/**
 * Menggabungkan catatan orang ganda (FR-025): `source` dialihkan ke `target`.
 * Catatan sumber tidak dihapus (jejak), hanya ditandai `merged_into_id`.
 */
@Injectable()
export class MergeService {
  constructor(private readonly dbs: DbService) {}

  async merge(sourceId: string, targetId: string): Promise<{ id: string; mergedInto: string; movedRecords: number }> {
    if (sourceId === targetId) throw Errors.validation({ targetId: 'Catatan sumber dan tujuan sama' });
    return this.dbs.transaction(async (tx) => {
      const rows = await tx.select().from(persons).where(inArray(persons.id, [sourceId, targetId])).for('update');
      const source = rows.find((r) => r.id === sourceId);
      const target = rows.find((r) => r.id === targetId);
      if (!source || !target) throw Errors.notFound('Orang tidak ditemukan');
      if (source.mergedIntoId || target.mergedIntoId) throw Errors.conflict('Salah satu catatan sudah digabung sebelumnya');
      if (source.nikHash && target.nikHash && !source.nikHash.equals(target.nikHash)) {
        throw Errors.conflict('Kedua catatan memiliki NIK berbeda; bukan orang yang sama');
      }

      const srcRecords = await tx.select().from(residentRecords).where(eq(residentRecords.personId, sourceId));
      const tgtYears = new Set(
        (await tx.select({ fy: residentRecords.fiscalYearId }).from(residentRecords).where(eq(residentRecords.personId, targetId))).map(
          (r) => r.fy,
        ),
      );
      if (srcRecords.some((r) => tgtYears.has(r.fiscalYearId))) {
        throw Errors.conflict('Kedua catatan sama-sama tercatat pada tahun anggaran yang sama; nonaktifkan salah satu dahulu');
      }
      await tx.update(residentRecords).set({ personId: targetId }).where(eq(residentRecords.personId, sourceId));
      await tx.update(families).set({ headPersonId: targetId }).where(eq(families.headPersonId, sourceId));
      await tx.update(dataCorrections).set({ personId: targetId }).where(eq(dataCorrections.personId, sourceId));

      // NIK berpindah ke tujuan bila tujuan belum memilikinya (FR-001).
      if (source.nikHash && !target.nikHash) {
        await tx
          .update(persons)
          .set({ nikEnc: null, nikHash: null, nikLast4: null, noNikReason: 'digabung ke catatan lain', mergedIntoId: targetId })
          .where(eq(persons.id, sourceId));
        await tx
          .update(persons)
          .set({ nikEnc: source.nikEnc, nikHash: source.nikHash, nikLast4: source.nikLast4, noNikReason: null })
          .where(and(eq(persons.id, targetId)));
      } else {
        await tx.update(persons).set({ mergedIntoId: targetId }).where(eq(persons.id, sourceId));
      }
      return { id: sourceId, mergedInto: targetId, movedRecords: srcRecords.length };
    });
  }
}
