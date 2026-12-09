/**
 * Data rujukan: jenis bencana dan wilayah CONTOH (sintetis). Definisi formulir tidak disimpan di
 * basis data (registri `packages/shared/src/spm/forms/registry.ts`). Daftar kelurahan resmi dan batas
 * wilayah menunggu konfirmasi sumber resmi (tasks.md, "Hal yang harus dikonfirmasi").
 * Idempoten: aman dijalankan berulang.
 */
import { HAZARDS } from '@etangguh/shared';
import { eq } from 'drizzle-orm';
import { createDb, createPool, type Database } from '../client';
import { hazardTypes, regions } from '../schema';

export const SAMPLE_REGIONS = [
  { code: 'CONTOH-01', name: 'Kecamatan Contoh Utara', kelurahan: ['Kelurahan Contoh Sungai', 'Kelurahan Contoh Pasar'] },
  { code: 'CONTOH-02', name: 'Kecamatan Contoh Selatan', kelurahan: ['Kelurahan Contoh Teluk'] },
] as const;

export async function seedReference(db: Database): Promise<void> {
  await db
    .insert(hazardTypes)
    .values(HAZARDS.map((h) => ({ code: h.code, name: h.name, bit: h.bit, formOrder: h.bit + 1 })))
    .onConflictDoNothing();

  for (const kec of SAMPLE_REGIONS) {
    await db.insert(regions).values({ code: kec.code, name: kec.name, level: 'kecamatan' }).onConflictDoNothing();
    const [parent] = await db.select({ id: regions.id }).from(regions).where(eq(regions.code, kec.code));
    let i = 1;
    for (const name of kec.kelurahan) {
      await db
        .insert(regions)
        .values({ code: `${kec.code}-${String(i++).padStart(2, '0')}`, name, level: 'kelurahan', parentId: parent!.id })
        .onConflictDoNothing();
    }
  }
}

if (require.main === module) {
  const pool = createPool(process.env.DATABASE_URL ?? '');
  seedReference(createDb(pool))
    .then(() => console.log('Seed rujukan selesai'))
    .catch((e: unknown) => {
      console.error('Seed rujukan gagal:', e instanceof Error ? e.message : e);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
