/**
 * Menyiapkan lingkungan uji ujung-ke-ujung SPM (T125): satu kecamatan + kelurahan sintetis,
 * tahun anggaran dengan kawasan rawan RW 001-003, serta akun pendata, operator, dan admin.
 *
 *   DATABASE_URL=postgres://.../etangguh_e2e E2E_PASSWORD=... pnpm --filter @etangguh/spm-fixtures e2e-seed [--year 2040]
 *
 * Penjaga: nama basis data wajib mengandung "test", "e2e", atau "load" agar tidak pernah
 * dijalankan pada basis data produksi. Kata sandi hanya dibaca dari lingkungan, tidak dicetak.
 */
import argon2 from 'argon2';
import { Client } from 'pg';

import { E2E_KECAMATAN, E2E_KELURAHAN, E2E_USERS } from './e2e-constants';

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  const password = process.env.E2E_PASSWORD;
  if (!url || !password) throw new Error('DATABASE_URL dan E2E_PASSWORD wajib diisi');
  if (!/(test|e2e|load)/.test(new URL(url).pathname)) {
    throw new Error('Nama basis data wajib mengandung "test", "e2e", atau "load"');
  }
  const i = process.argv.indexOf('--year');
  const year = i > -1 ? Number(process.argv[i + 1]) : 2040;
  const hash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    await db.query('BEGIN');
    const kec = await db.query<{ id: string }>(
      `INSERT INTO regions (code, name, level) VALUES ('E2E-KEC', $1, 'kecamatan')
       ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
      [E2E_KECAMATAN],
    );
    const kel = await db.query<{ id: string }>(
      `INSERT INTO regions (code, name, level, parent_id) VALUES ('E2E-KEL', $1, 'kelurahan', $2)
       ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
      [E2E_KELURAHAN, kec.rows[0]!.id],
    );
    const kelId = kel.rows[0]!.id;
    const fy = await db.query<{ id: string }>(
      `INSERT INTO fiscal_years (year, age_reference_date, age_bands)
       VALUES ($1::int, make_date($1::int, 12, 31), '{"childFrom":5,"adultFrom":18,"elderlyFrom":60}')
       ON CONFLICT (year) DO UPDATE SET year = EXCLUDED.year RETURNING id`,
      [year],
    );
    await db.query(
      `INSERT INTO hazard_zones (fiscal_year_id, kelurahan_id, rw, rt, hazard_mask, basis, basis_ref)
       SELECT $1, $2, rw::text, NULL, 1, 'keputusan_bpbd', 'SK sintetis E2E' FROM generate_series(1, 3) rw
       ON CONFLICT DO NOTHING`,
      [fy.rows[0]!.id, kelId],
    );
    for (const [role, email] of Object.entries(E2E_USERS)) {
      await db.query(
        `INSERT INTO users (email, password_hash, role, kelurahan_id) VALUES ($1, $2, $3, $4)
         ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, is_active = true`,
        [email, hash, role, role === 'pendata_kelurahan' ? kelId : null],
      );
    }
    await db.query('COMMIT');
    console.log(
      `Lingkungan E2E siap: TA ${year}, ${E2E_KELURAHAN}, ${Object.keys(E2E_USERS).length} akun`,
    );
  } finally {
    await db.end();
  }
}

if (require.main === module) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
