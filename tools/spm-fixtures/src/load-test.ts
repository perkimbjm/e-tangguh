/**
 * Uji beban rekap SPM (T123). Mengisi basis data dengan warga SINTETIS dalam jumlah besar, lalu
 * mengukur waktu respons `GET /api/v1/spm/:fy/recap/:formCode` untuk seluruh kota.
 *
 *   DATABASE_URL=... API_URL=http://localhost:3000 LOADTEST_IDENTIFIER=... LOADTEST_PASSWORD=... \
 *     pnpm spm:load-test --residents 200000 [--year 2099] [--kelurahan 52] [--hazard-bits 4] [--runs 5] [--cleanup]
 *
 * Batasan: JANGAN dijalankan pada basis data produksi. Warga dibuat tanpa NIK (alasan "uji beban")
 * dan alamat terenkripsi diisi bita tiruan yang tidak dapat didekripsi; rekap tidak membaca kolom
 * itu. Kredensial akun (peran operator/admin) diberikan lewat variabel lingkungan, bukan berkas.
 */
import { Client } from 'pg';

const PREFIX = 'BEBAN';
const FORMS = ['5.A.3', '5.A.4', '5.A.6'] as const;
const LIMIT_MS = 5000;

function arg(name: string, fallback?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const v = process.argv[i + 1];
  return v && !v.startsWith('--') ? v : 'true';
}

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variabel lingkungan ${name} wajib diisi`);
  return v;
}

async function seed(
  db: Client,
  year: number,
  residents: number,
  kelurahan: number,
  hazardBits: number,
): Promise<void> {
  await db.query('BEGIN');
  const fy = await db.query<{ id: string; status: string }>(
    `INSERT INTO fiscal_years (year, age_reference_date, age_bands)
     VALUES ($1::int, make_date($1::int, 12, 31), '{"childFrom":5,"adultFrom":18,"elderlyFrom":60}')
     ON CONFLICT (year) DO UPDATE SET year = EXCLUDED.year RETURNING id, status`,
    [year],
  );
  const { id: fyId, status } = fy.rows[0]!;
  if (status === 'final') throw new Error(`Tahun ${year} final; pilih tahun lain`);
  const existing = await db.query<{ n: number }>(
    'SELECT count(*)::int n FROM resident_records WHERE fiscal_year_id = $1',
    [fyId],
  );
  if (existing.rows[0]!.n >= residents) {
    console.log(`Data sudah ada (${existing.rows[0]!.n} warga); pengisian dilewati`);
    await db.query('COMMIT');
    return;
  }
  await db.query(
    `INSERT INTO regions (code, name, level) VALUES ($1, 'Kecamatan Uji Beban', 'kecamatan')
     ON CONFLICT (code) DO NOTHING`,
    [`${PREFIX}-KEC`],
  );
  await db.query(
    `INSERT INTO regions (code, name, level, parent_id)
     SELECT $1::text || '-KEL-' || g, 'Kelurahan Uji Beban ' || g, 'kelurahan', (SELECT id FROM regions WHERE code = $1::text || '-KEC')
     FROM generate_series(1, $2::int) g ON CONFLICT (code) DO NOTHING`,
    [PREFIX, kelurahan],
  );
  // Satu kawasan per RW (10 RW per kelurahan). Kombinasi bahaya dari 4 jenis (bit 0-3, maks. 15
  // variasi), mendekati profil kota; jumlah variasi menentukan lebar Form 5.A.3 (lihat --hazard-bits).
  await db.query(
    `INSERT INTO hazard_zones (fiscal_year_id, kelurahan_id, rw, rt, hazard_mask, basis, basis_ref)
     SELECT $1::uuid, r.id, rw::text, NULL, 1 + (abs(hashtext(r.code || rw)) % ((1 << $3::int) - 1)), 'keputusan_bpbd', 'SK uji beban'
     FROM regions r, generate_series(1, 10) rw
     WHERE r.code LIKE $2::text || '-KEL-%'
     ON CONFLICT DO NOTHING`,
    [fyId, PREFIX, hazardBits],
  );
  const t0 = Date.now();
  await db.query(
    `WITH z AS (
       SELECT z.id, z.kelurahan_id, z.rw, z.hazard_mask, row_number() OVER (ORDER BY z.id) - 1 AS i,
              count(*) OVER () AS n
       FROM hazard_zones z JOIN regions r ON r.id = z.kelurahan_id
       WHERE z.fiscal_year_id = $1::uuid AND r.code LIKE $3::text || '-KEL-%'),
     p AS (
       INSERT INTO persons (full_name, gender, birth_date, no_nik_reason)
       SELECT 'Warga Uji Beban ' || g, (CASE WHEN g % 2 = 0 THEN 'L' ELSE 'P' END)::gender,
              date '1940-01-01' + (g * 7919 % 31000), 'Data uji beban sintetis'
       FROM generate_series(1, $2::int) g
       RETURNING id, birth_date),
     f AS (
       -- Satu KK sintetis per 4 warga; kk_hash unik dari md5 (bukan nomor KK nyata).
       INSERT INTO families (kk_enc, kk_hash, kk_last4)
       SELECT '\\x00'::bytea, decode(md5('uji-beban-kk-' || $4::int || '-' || g), 'hex'), lpad((g % 10000)::text, 4, '0')
       FROM generate_series(0, ($2::int - 1) / 4) g
       RETURNING id, kk_hash)
     INSERT INTO resident_records (fiscal_year_id, person_id, family_id, is_family_head, kelurahan_id, rw, rt,
       hazard_zone_id, address_enc, is_poor, has_special_needs, special_needs_enc, age_group,
       hazard_mask, approval_status, source, source_date)
     SELECT $1::uuid, p.id, f.id, (k % 4 = 1), z.kelurahan_id, z.rw, (1 + k % 8)::text, z.id, '\\x00'::bytea,
            (k % 5 = 0), (k % 37 = 0), CASE WHEN k % 37 = 0 THEN '\\x00'::bytea END,
            (CASE WHEN a < 5 THEN 'balita' WHEN a < 18 THEN 'anak' WHEN a >= 60 THEN 'lansia' ELSE 'dewasa' END)::age_group,
            z.hazard_mask, 'disetujui', 'Uji beban', date '2026-01-01'
     FROM (SELECT id, birth_date, row_number() OVER () AS k,
                  date_part('year', age(make_date($4::int, 12, 31), birth_date))::int AS a FROM p) p
     JOIN z ON z.i = ((p.k - 1) / 4) % z.n -- satu keluarga dalam satu kawasan
     JOIN f ON f.kk_hash = decode(md5('uji-beban-kk-' || $4::int || '-' || ((p.k - 1) / 4)), 'hex')`,
    [fyId, residents, PREFIX, year],
  );
  await db.query('COMMIT');
  await db.query('ANALYZE persons; ANALYZE resident_records; ANALYZE hazard_zones');
  console.log(
    `Mengisi ${residents} warga sintetis: ${((Date.now() - t0) / 1000).toFixed(1)} detik`,
  );
}

async function login(api: string): Promise<{ cookie: string }> {
  const res = await fetch(`${api}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      identifier: env('LOADTEST_IDENTIFIER'),
      password: env('LOADTEST_PASSWORD'),
    }),
  });
  if (res.status !== 200) throw new Error(`Login gagal: ${res.status}`);
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ');
  return { cookie };
}

async function measure(api: string, year: number, runs: number) {
  const { cookie } = await login(api);
  const results: { form: string; ms: number[] }[] = [];
  for (const form of FORMS) {
    const ms: number[] = [];
    for (let i = 0; i < runs; i++) {
      const t = performance.now();
      const res = await fetch(`${api}/api/v1/spm/${year}/recap/${form}`, { headers: { cookie } });
      await res.arrayBuffer();
      if (res.status !== 200) throw new Error(`Rekap ${form} gagal: ${res.status}`);
      ms.push(Math.round(performance.now() - t));
    }
    results.push({ form, ms });
  }
  return results;
}

async function cleanup(db: Client, year: number): Promise<void> {
  await db.query('BEGIN');
  const fy = await db.query<{ id: string }>('SELECT id FROM fiscal_years WHERE year = $1', [year]);
  const id = fy.rows[0]?.id;
  if (id) {
    const people = await db.query<{ person_id: string }>(
      'DELETE FROM resident_records WHERE fiscal_year_id = $1 RETURNING person_id',
      [id],
    );
    await db.query(
      `DELETE FROM persons WHERE id = ANY($1::uuid[]) AND no_nik_reason = 'Data uji beban sintetis'`,
      [people.rows.map((r) => r.person_id)],
    );
    await db.query('DELETE FROM hazard_zones WHERE fiscal_year_id = $1', [id]);
  }
  await db.query('COMMIT');
  console.log(`Data uji beban tahun ${year} dihapus`);
}

async function main(): Promise<void> {
  const year = Number(arg('year', '2099'));
  const residents = Number(arg('residents', '200000'));
  const kelurahan = Number(arg('kelurahan', '52'));
  const runs = Number(arg('runs', '5'));
  const db = new Client({ connectionString: env('DATABASE_URL') });
  await db.connect();
  try {
    if (arg('cleanup')) return await cleanup(db, year);
    await seed(db, year, residents, kelurahan, Number(arg('hazard-bits', '4')));
    const results = await measure(env('API_URL'), year, runs);
    let pass = true;
    for (const r of results) {
      const sorted = [...r.ms].sort((a, b) => a - b);
      const max = sorted[sorted.length - 1]!;
      pass &&= max <= LIMIT_MS;
      console.log(
        `${r.form}: pertama ${r.ms[0]} ms, median ${sorted[Math.floor(sorted.length / 2)]} ms, maks ${max} ms`,
      );
    }
    console.log(pass ? `LULUS: semua rekap ≤ ${LIMIT_MS} ms` : `GAGAL: ada rekap > ${LIMIT_MS} ms`);
    process.exitCode = pass ? 0 : 1;
  } finally {
    await db.end();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
