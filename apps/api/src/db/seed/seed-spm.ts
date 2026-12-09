/**
 * Data contoh SPM untuk pengembangan: tahun anggaran 2026, kawasan rawan contoh (RW 1 tiap
 * kelurahan contoh) dan akun contoh per peran. Seluruhnya SINTETIS.
 * Kata sandi diambil dari SEED_PASSWORD (tidak pernah ditulis di repositori).
 * DITOLAK berjalan pada NODE_ENV=production.
 */
import { DEFAULT_AGE_BANDS, type Role, toMask } from '@etangguh/shared';
import { eq } from 'drizzle-orm';
import { hashPassword } from '../../modules/auth/password';
import { createDb, createPool, type Database } from '../client';
import { fiscalYears, hazardZones, regions, users } from '../schema';
import { seedReference } from './seed-reference';

export const SEED_ACCOUNTS: { email: string; role: Role; kelurahanCode?: string }[] = [
  { email: 'pendata.sungai@contoh.test', role: 'pendata_kelurahan', kelurahanCode: 'CONTOH-01-01' },
  { email: 'operator@contoh.test', role: 'operator_bpbd' },
  { email: 'admin@contoh.test', role: 'admin_bpbd' },
  { email: 'superadmin@contoh.test', role: 'super_admin' },
];

export async function seedSpm(db: Database, password: string, year = 2026): Promise<void> {
  await seedReference(db);
  await db
    .insert(fiscalYears)
    .values({ year, ageReferenceDate: `${year}-12-31`, ageBands: DEFAULT_AGE_BANDS })
    .onConflictDoNothing();
  const [fy] = await db.select({ id: fiscalYears.id }).from(fiscalYears).where(eq(fiscalYears.year, year));
  const kels = await db.select({ id: regions.id }).from(regions).where(eq(regions.level, 'kelurahan'));
  for (const k of kels) {
    await db
      .insert(hazardZones)
      .values({
        fiscalYearId: fy!.id,
        kelurahanId: k.id,
        rw: '1',
        rt: null,
        hazardMask: toMask(['banjir', 'angin_topan']),
        basis: 'keputusan_bpbd',
        basisRef: 'Contoh sintetis, bukan dokumen resmi',
      })
      .onConflictDoNothing();
  }
  const passwordHash = await hashPassword(password);
  for (const acc of SEED_ACCOUNTS) {
    let kelurahanId: string | null = null;
    if (acc.kelurahanCode) {
      const [k] = await db.select({ id: regions.id }).from(regions).where(eq(regions.code, acc.kelurahanCode));
      kelurahanId = k!.id;
    }
    await db
      .insert(users)
      .values({ email: acc.email, role: acc.role, kelurahanId, passwordHash })
      .onConflictDoNothing();
  }
}

if (require.main === module) {
  if (process.env.NODE_ENV === 'production') {
    console.error('Seed contoh tidak boleh dijalankan di produksi');
    process.exit(1);
  }
  const password = process.env.SEED_PASSWORD ?? '';
  if (password.length < 12) {
    console.error('Isi SEED_PASSWORD (minimal 12 karakter) untuk akun contoh');
    process.exit(1);
  }
  const pool = createPool(process.env.DATABASE_URL ?? '');
  seedSpm(createDb(pool), password)
    .then(() => console.log(`Seed SPM selesai: ${SEED_ACCOUNTS.map((a) => a.email).join(', ')}`))
    .catch((e: unknown) => {
      console.error('Seed SPM gagal:', e instanceof Error ? e.message : e);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
