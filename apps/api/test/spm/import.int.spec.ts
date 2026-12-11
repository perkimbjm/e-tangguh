import { buildHazardSheet, buildResidentSheet, syntheticNik } from '@etangguh/spm-fixtures';
import type { RecapTable } from '@etangguh/shared';
import type { INestApplication } from '@nestjs/common';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestApp,
  loginAs,
  maxAuditId,
  setTestEnv,
  testPool,
  type Session,
} from '../helpers/app';
import { createNamedKelurahan, prepareYear } from './spm-setup';

const YEAR = 2041;

describe('impor Form 5.A.1 (US1)', () => {
  let app: INestApplication;
  let pool: Pool;
  let kel: Awaited<ReturnType<typeof createNamedKelurahan>>;
  let op: Session;
  let admin: Session;

  beforeAll(async () => {
    setTestEnv();
    app = await createTestApp();
    pool = testPool();
    kel = await createNamedKelurahan(pool, 'Pelambuan');
    admin = await prepareYear(app, pool, YEAR, [kel.id]);
    op = await loginAs(app, pool, 'operator_bpbd');
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  const upload = (buf: Buffer, s: Session = op) =>
    s.agent
      .post(`/api/v1/spm/${YEAR}/imports`)
      .set('x-csrf-token', s.csrf)
      .field('formCode', '5.A.1')
      .attach('file', buf, 'form-5a1-sintetis.xlsx');

  it('1000 baris dengan 50 salah → 950 baru, 50 ditolak; unggah ulang tidak menggandakan', async () => {
    const buf = await buildResidentSheet({
      rows: 1000,
      errors: 50,
      kelurahan: kel.name,
      kecamatan: kel.kecamatan,
      year: YEAR,
    });
    const before = await maxAuditId(pool);
    const res = await upload(buf);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      rowsTotal: 1000,
      rowsNew: 950,
      rowsRejected: 50,
      rowsChanged: 0,
    });
    // Pesan galat tidak memuat NIK.
    expect(JSON.stringify(res.body.errors)).not.toMatch(/99\d{13}/);

    const errFile = await op.agent
      .get(`/api/v1/spm/${YEAR}/imports/${res.body.id}/errors.xlsx`)
      .buffer(true);
    expect(errFile.status).toBe(200);
    expect(errFile.headers['content-type']).toContain('spreadsheetml');

    const conf = await op.agent
      .post(`/api/v1/spm/${YEAR}/imports/${res.body.id}/confirm`)
      .set('x-csrf-token', op.csrf);
    expect(conf.status).toBe(200);
    expect(conf.body.status).toBe('dikonfirmasi');
    const { rows: c } = await pool.query(
      `SELECT count(*)::int n FROM resident_records r JOIN fiscal_years f ON f.id = r.fiscal_year_id WHERE f.year = $1 AND r.kelurahan_id = $2`,
      [YEAR, kel.id],
    );
    expect(c[0].n).toBe(950);
    // Nilai baris terenkripsi dikosongkan dan berkas unggahan dihapus setelah konfirmasi.
    const { rows: raw } = await pool.query(
      `SELECT count(*)::int n FROM import_rows WHERE batch_id = $1 AND payload_enc IS NOT NULL`,
      [res.body.id],
    );
    expect(raw[0].n).toBe(0);
    const { rows: b } = await pool.query(
      `SELECT file_id, file_sha256 IS NOT NULL has_sha FROM import_batches WHERE id = $1`,
      [res.body.id],
    );
    expect(b[0]).toEqual({ file_id: null, has_sha: true });
    // Daftar galat hanya tersedia sebelum konfirmasi.
    const late = await op.agent.get(`/api/v1/spm/${YEAR}/imports/${res.body.id}/errors.xlsx`);
    expect(late.status).toBe(409);
    const { rows: audit } = await pool.query(
      `SELECT action, detail::text d FROM audit_log WHERE id > $1`,
      [before],
    );
    expect(audit.map((a) => a.action)).toEqual(
      expect.arrayContaining(['import.upload', 'import.errors_download', 'import.confirm']),
    );
    expect(audit.map((a) => a.d).join(' ')).not.toMatch(/99\d{13}/);

    const again = await upload(buf);
    expect(again.status).toBe(201);
    expect(again.body).toMatchObject({
      rowsNew: 0,
      rowsChanged: 0,
      rowsUnchanged: 950,
      rowsRejected: 50,
    });
    expect(again.body.warnings.length).toBeGreaterThan(0);
    await op.agent
      .post(`/api/v1/spm/${YEAR}/imports/${again.body.id}/cancel`)
      .set('x-csrf-token', op.csrf)
      .expect(200);
  }, 120_000);

  it('RT di luar kawasan rawan ditolak dengan DI_LUAR_KAWASAN_RAWAN', async () => {
    const other = await createNamedKelurahan(pool, 'Kuin');
    // Kelurahan ini tidak punya kawasan rawan sama sekali.
    const buf = await buildResidentSheet({
      rows: 3,
      kelurahan: other.name,
      kecamatan: other.kecamatan,
      nikBlock: '0777',
    });
    const res = await upload(buf);
    expect(res.status).toBe(201);
    expect(res.body.rowsRejected).toBe(3);
    expect(res.body.errors[0].errors.map((e: { code: string }) => e.code)).toContain(
      'DI_LUAR_KAWASAN_RAWAN',
    );
  });

  it('berkas bukan xlsx atau kepala tidak sesuai ditolak utuh', async () => {
    const bad = await upload(Buffer.from('bukan berkas excel'));
    expect(bad.status).toBe(400);
  });
  it('impor pendata menunggu persetujuan dan belum masuk rekap; operator menyetujui seluruh berkas sekaligus (skenario 2-3)', async () => {
    const kp = await createNamedKelurahan(pool, 'Pekauman Sintetis');
    await admin.agent
      .post(`/api/v1/spm/${YEAR}/hazard-zones`)
      .set('x-csrf-token', admin.csrf)
      .send({
        kelurahanId: kp.id,
        rw: '1',
        rt: null,
        hazards: ['banjir'],
        basis: 'keputusan_bpbd',
        basisRef: 'SK Sintetis Uji 2',
      })
      .expect(201);
    const pendata = await loginAs(app, pool, 'pendata_kelurahan', kp.id);
    const jiwa = async () => {
      const t = (await op.agent.get(`/api/v1/spm/${YEAR}/recap/5.A.3`).expect(200))
        .body as RecapTable;
      return t.rows.find((r) => r.key === `kel:${kp.id}`)?.cells.total_jiwa?.value ?? 0;
    };
    const buf = await buildResidentSheet({
      rows: 20,
      kelurahan: kp.name,
      kecamatan: kp.kecamatan,
      year: YEAR,
      nikBlock: '0888',
    });
    const res = await upload(buf, pendata);
    expect(res.status).toBe(201);
    expect(res.body.rowsNew).toBe(20);
    await pendata.agent
      .post(`/api/v1/spm/${YEAR}/imports/${res.body.id}/confirm`)
      .set('x-csrf-token', pendata.csrf)
      .expect(200);
    const status = async () =>
      (
        await pool.query(
          `SELECT approval_status s, count(*)::int n FROM resident_records WHERE import_batch_id = $1 GROUP BY 1`,
          [res.body.id],
        )
      ).rows;
    expect(await status()).toEqual([{ s: 'menunggu', n: 20 }]);
    expect(await jiwa()).toBe(0);

    const ok = await op.agent
      .post(`/api/v1/spm/${YEAR}/residents/approve`)
      .set('x-csrf-token', op.csrf)
      .send({ batchId: res.body.id });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(await status()).toEqual([{ s: 'disetujui', n: 20 }]);
    expect(await jiwa()).toBe(20);
  }, 60_000);

  /** Kelurahan baru dengan kawasan rawan RW 1 (banjir) dan 4 warga sintetis yang disetujui. */
  async function kelurahanWithResidents(prefix: string, nikBlock: string) {
    const k = await createNamedKelurahan(pool, prefix);
    await admin.agent
      .post(`/api/v1/spm/${YEAR}/hazard-zones`)
      .set('x-csrf-token', admin.csrf)
      .send({ kelurahanId: k.id, rw: '1', rt: null, hazards: ['banjir'], basis: 'keputusan_bpbd', basisRef: 'SK Sintetis Uji 3' })
      .expect(201);
    const res = await upload(await buildResidentSheet({ rows: 4, kelurahan: k.name, kecamatan: k.kecamatan, nikBlock }));
    await op.agent.post(`/api/v1/spm/${YEAR}/imports/${res.body.id}/confirm`).set('x-csrf-token', op.csrf).expect(200);
    return k;
  }
  const residentByNik = async (kelurahanId: string, nik: string) =>
    (
      await pool.query(
        `SELECT r.hazard_mask, r.hazard_source, r.approval_status,
                ST_Y(r.home_location::geometry) lat, ST_X(r.home_location::geometry) lon
         FROM resident_records r JOIN persons p ON p.id = r.person_id
         JOIN fiscal_years f ON f.id = r.fiscal_year_id
         WHERE f.year = $1 AND r.kelurahan_id = $4 AND p.nik_last4 = $2 AND p.full_name LIKE '% ' || $3`,
        [YEAR, nik.slice(-4), String(Number(nik.slice(-10))), kelurahanId],
      )
    ).rows[0];

  it('impor Form 5.A.2: cocok lewat NIK, menimpa kerawanan (hazard_source = impor), galat WARGA_TIDAK_TERDAFTAR dan KERAWANAN_KOSONG', async () => {
    const k = await kelurahanWithResidents('Kelayan Sintetis', '0555');
    const nik = (n: number) => syntheticNik('0555', n);
    const buf = await buildHazardSheet({
      kelurahan: k.name,
      kecamatan: k.kecamatan,
      year: YEAR,
      rows: [
        { nik: nik(1), name: 'Warga 1', hazardBits: [2] },
        { nik: nik(2), name: 'Warga 2', hazardBits: [2, 6] },
        { nik: syntheticNik('0555', 999), name: 'Tidak Ada', hazardBits: [2] },
        { nik: nik(3), name: 'Warga 3', hazardBits: [] },
      ],
    });
    const res = await op.agent
      .post(`/api/v1/spm/${YEAR}/imports`)
      .set('x-csrf-token', op.csrf)
      .field('formCode', '5.A.2')
      .attach('file', buf, 'form-5a2-sintetis.xlsx');
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body).toMatchObject({ rowsTotal: 4, rowsNew: 0, rowsChanged: 1, rowsUnchanged: 1, rowsRejected: 2 });
    const codes = res.body.errors.flatMap((e: { errors: { code: string }[] }) => e.errors.map((x) => x.code));
    expect(codes.sort()).toEqual(['KERAWANAN_KOSONG', 'WARGA_TIDAK_TERDAFTAR']);
    expect(JSON.stringify(res.body.errors)).not.toMatch(/99\d{14}/);
    await op.agent.post(`/api/v1/spm/${YEAR}/imports/${res.body.id}/confirm`).set('x-csrf-token', op.csrf).expect(200);
    expect(await residentByNik(k.id, nik(2))).toMatchObject({ hazard_mask: (1 << 2) | (1 << 6), hazard_source: 'impor', approval_status: 'disetujui' });
    expect(await residentByNik(k.id, nik(1))).toMatchObject({ hazard_mask: 1 << 2, hazard_source: 'kawasan' });
  }, 60_000);

  it('kolom LINTANG/BUJUR pada Form 5.A.1: disimpan untuk operator, ditolak bila tidak sah, diabaikan untuk pendata', async () => {
    const k = await createNamedKelurahan(pool, 'Basirih Sintetis');
    await admin.agent
      .post(`/api/v1/spm/${YEAR}/hazard-zones`)
      .set('x-csrf-token', admin.csrf)
      .send({ kelurahanId: k.id, rw: '1', rt: null, hazards: ['banjir'], basis: 'keputusan_bpbd', basisRef: 'SK Sintetis Uji 4' })
      .expect(201);
    const coords = [[-3.3194, 114.5908], [114.5908, -3.3194], null] as const;
    const buf = await buildResidentSheet({
      rows: 3,
      kelurahan: k.name,
      kecamatan: k.kecamatan,
      nikBlock: '0556',
      coordinates: (i) => (coords[i] ? [coords[i]![0], coords[i]![1]] : null),
    });
    const res = await upload(buf);
    expect(res.body).toMatchObject({ rowsNew: 2, rowsRejected: 1 });
    expect(res.body.errors[0].errors[0]).toMatchObject({ code: 'KOORDINAT_TIDAK_SAH', column: 16 });
    await op.agent.post(`/api/v1/spm/${YEAR}/imports/${res.body.id}/confirm`).set('x-csrf-token', op.csrf).expect(200);
    const first = await residentByNik(k.id, syntheticNik('0556', 1));
    expect(Number(first.lat)).toBeCloseTo(-3.3194, 6);
    expect(Number(first.lon)).toBeCloseTo(114.5908, 6);
    expect((await residentByNik(k.id, syntheticNik('0556', 3))).lat).toBeNull();

    const pendata = await loginAs(app, pool, 'pendata_kelurahan', k.id);
    const pbuf = await buildResidentSheet({
      rows: 2,
      kelurahan: k.name,
      kecamatan: k.kecamatan,
      nikBlock: '0557',
      coordinates: () => [114.5908, -3.3194],
    });
    const pres = await upload(pbuf, pendata);
    expect(pres.body).toMatchObject({ rowsNew: 2, rowsRejected: 0 });
    expect(pres.body.warnings.join(' ')).toMatch(/LINTANG\/BUJUR diabaikan/);
    await pendata.agent.post(`/api/v1/spm/${YEAR}/imports/${pres.body.id}/confirm`).set('x-csrf-token', pendata.csrf).expect(200);
    expect((await residentByNik(k.id, syntheticNik('0557', 1))).lat).toBeNull();
  }, 60_000);
});

