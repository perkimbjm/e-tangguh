import { Controller, Get, type INestApplication } from '@nestjs/common';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Roles } from '../../src/common/decorators/roles.decorator';
import { createKelurahan, createTestApp, loginAs, maxAuditId, setTestEnv, testPool } from '../helpers/app';

/** Pengontrol khusus uji: satu rute tanpa dekorator peran, satu rute khusus admin. */
@Controller('uji-akses')
class ProbeController {
  @Get('tanpa-peran')
  undecorated() {
    return { bocor: true };
  }

  @Get('khusus-admin')
  @Roles('admin_bpbd')
  adminOnly() {
    return { ok: true };
  }
}

describe('akses default ditolak dan peran', () => {
  let app: INestApplication;
  let pool: Pool;

  beforeAll(async () => {
    setTestEnv();
    app = await createTestApp([ProbeController]);
    pool = testPool();
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('rute tanpa @Roles: 401 tanpa sesi, 403 bahkan untuk super_admin', async () => {
    expect((await request(app.getHttpServer()).get('/api/v1/uji-akses/tanpa-peran')).status).toBe(401);
    const s = await loginAs(app, pool, 'super_admin');
    const res = await s.agent.get('/api/v1/uji-akses/tanpa-peran');
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: { code: 'TIDAK_BERWENANG', message: expect.any(String) } });
  });

  it('peran tidak tercantum ditolak', async () => {
    const operator = await loginAs(app, pool, 'operator_bpbd');
    const admin = await loginAs(app, pool, 'admin_bpbd');
    expect((await operator.agent.get('/api/v1/uji-akses/khusus-admin')).status).toBe(403);
    expect((await admin.agent.get('/api/v1/uji-akses/khusus-admin')).status).toBe(200);
  });

  it('relawan tidak dapat membaca tahun anggaran SPM; pendata dapat', async () => {
    const kel = await createKelurahan(pool);
    const relawan = await loginAs(app, pool, 'relawan');
    const pendata = await loginAs(app, pool, 'pendata_kelurahan', kel);
    expect((await relawan.agent.get('/api/v1/spm/fiscal-years')).status).toBe(403);
    expect((await pendata.agent.get('/api/v1/spm/fiscal-years')).status).toBe(200);
  });

  it('pengelolaan akun: admin_bpbd tidak dapat membuat super_admin; pendata wajib berkelurahan', async () => {
    const admin = await loginAs(app, pool, 'admin_bpbd');
    const post = (body: object) =>
      admin.agent.post('/api/v1/admin/users').set('x-csrf-token', admin.csrf).send(body);
    const sa = await post({ email: 'sa.baru@uji.test', password: 'kata-sandi-panjang', role: 'super_admin' });
    expect(sa.status).toBe(403);
    const noKel = await post({ email: 'p.baru@uji.test', password: 'kata-sandi-panjang', role: 'pendata_kelurahan' });
    expect(noKel.status).toBe(400);
    expect(noKel.body.error.fields).toHaveProperty('kelurahanId');
    const kel = await createKelurahan(pool);
    const ok = await post({
      email: `p.${Date.now()}@uji.test`,
      password: 'kata-sandi-panjang',
      role: 'pendata_kelurahan',
      kelurahanId: kel,
    });
    expect(ok.status).toBe(201);
    expect(ok.body).not.toHaveProperty('passwordHash');
  });
});

describe('tahun anggaran: audit dan kunci tahun final', () => {
  let app: INestApplication;
  let pool: Pool;

  beforeAll(async () => {
    setTestEnv();
    app = await createTestApp();
    pool = testPool();
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('membuka tahun menghasilkan tepat satu entri audit; duplikat 409', async () => {
    const admin = await loginAs(app, pool, 'admin_bpbd');
    const before = await maxAuditId(pool);
    const res = await admin.agent.post('/api/v1/spm/fiscal-years').set('x-csrf-token', admin.csrf).send({ year: 2031 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ year: 2031, status: 'terbuka', ageReferenceDate: '2031-12-31' });
    const { rows } = await pool.query(`SELECT action, entity_id, actor_user_id FROM audit_log WHERE id > $1`, [before]);
    expect(rows).toEqual([{ action: 'fiscal_year.create', entity_id: res.body.id, actor_user_id: admin.user.id }]);

    const dup = await admin.agent.post('/api/v1/spm/fiscal-years').set('x-csrf-token', admin.csrf).send({ year: 2031 });
    expect(dup.status).toBe(409);
    const { rows: after } = await pool.query(`SELECT count(*)::int AS n FROM audit_log WHERE id > $1`, [before]);
    expect(after[0].n).toBe(1);
  });

  it('pengaturan tahun final ditolak 423 tanpa entri audit', async () => {
    const admin = await loginAs(app, pool, 'admin_bpbd');
    await pool.query(`INSERT INTO fiscal_years (year, age_reference_date, status) VALUES (2032, '2032-12-31', 'final')`);
    const before = await maxAuditId(pool);
    const res = await admin.agent
      .patch('/api/v1/spm/fiscal-years/2032/settings')
      .set('x-csrf-token', admin.csrf)
      .send({ ageBands: { childFrom: 6, adultFrom: 18, elderlyFrom: 60 } });
    expect(res.status).toBe(423);
    expect(res.body.error.code).toBe('TAHUN_TERKUNCI');
    expect(await maxAuditId(pool)).toBe(before);
  });

  it('pemicu basis data menolak tulis pada tahun final (lapis kedua)', async () => {
    await pool.query(`CREATE TABLE IF NOT EXISTS uji_kunci (id serial PRIMARY KEY, fiscal_year_id uuid NOT NULL)`);
    await pool.query(`DROP TRIGGER IF EXISTS uji_kunci_year_lock ON uji_kunci`);
    await pool.query(
      `CREATE TRIGGER uji_kunci_year_lock BEFORE INSERT OR UPDATE OR DELETE ON uji_kunci FOR EACH ROW EXECUTE FUNCTION spm_year_lock_trigger()`,
    );
    const { rows } = await pool.query(
      `INSERT INTO fiscal_years (year, age_reference_date) VALUES (2033, '2033-12-31') RETURNING id`,
    );
    const fy = rows[0].id as string;
    await pool.query(`INSERT INTO uji_kunci (fiscal_year_id) VALUES ($1)`, [fy]);
    await pool.query(`UPDATE fiscal_years SET status = 'final' WHERE id = $1`, [fy]);
    await expect(pool.query(`INSERT INTO uji_kunci (fiscal_year_id) VALUES ($1)`, [fy])).rejects.toThrow(/final/);
    await expect(pool.query(`DELETE FROM uji_kunci WHERE fiscal_year_id = $1`, [fy])).rejects.toThrow(/final/);
    await pool.query(`UPDATE fiscal_years SET status = 'revisi' WHERE id = $1`, [fy]);
    await expect(pool.query(`INSERT INTO uji_kunci (fiscal_year_id) VALUES ($1)`, [fy])).resolves.toBeDefined();
    await pool.query(`DROP TABLE uji_kunci`);
  });
});
