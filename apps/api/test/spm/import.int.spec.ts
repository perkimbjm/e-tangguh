import { buildResidentSheet } from '@etangguh/spm-fixtures';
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
});
