import type { INestApplication } from '@nestjs/common';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TEST_PASSWORD, createTestApp, createUser, login, maxAuditId, setTestEnv, testPool } from '../helpers/app';

describe('autentikasi', () => {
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

  it('masuk berhasil: cookie httpOnly SameSite=Lax, token CSRF, /auth/me', async () => {
    const u = await createUser(pool, 'operator_bpbd');
    const agent = request.agent(app.getHttpServer());
    const res = await agent.post('/api/v1/auth/login').send({ identifier: u.email, password: TEST_PASSWORD });
    expect(res.status).toBe(200);
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/etg_session=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(res.body.user).toMatchObject({ id: u.id, role: 'operator_bpbd' });
    expect(res.body.csrfToken).toEqual(expect.any(String));
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);

    const me = await agent.get('/api/v1/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.id).toBe(u.id);
    expect(me.body.csrfToken).toBe(res.body.csrfToken);
  });

  it('token sesi tidak disimpan mentah; kata sandi di-hash Argon2id', async () => {
    const u = await createUser(pool, 'admin_bpbd');
    const agent = request.agent(app.getHttpServer());
    const res = await agent.post('/api/v1/auth/login').send({ identifier: u.email, password: TEST_PASSWORD });
    const token = /etg_session=([^;]+)/.exec(String(res.headers['set-cookie']))![1]!;
    const { rows } = await pool.query(
      `SELECT encode(s.token_hash, 'escape') AS th, u.password_hash FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.id = $1`,
      [u.id],
    );
    expect(rows[0].th).not.toContain(decodeURIComponent(token));
    expect(rows[0].password_hash).toMatch(/^\$argon2id\$/);
  });

  it('kata sandi salah dan akun tidak dikenal mendapat pesan sama; gagal tercatat tanpa identitas', async () => {
    const u = await createUser(pool, 'operator_bpbd');
    const before = await maxAuditId(pool);
    const wrong = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: u.email, password: 'salah-salah-salah' });
    const unknown = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: 'tidak.ada@uji.test', password: 'salah-salah-salah' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
    const { rows } = await pool.query(`SELECT * FROM audit_log WHERE id > $1 AND action = 'auth.login_gagal'`, [before]);
    expect(rows).toHaveLength(2);
    expect(JSON.stringify(rows)).not.toContain('tidak.ada@uji.test');
    expect(JSON.stringify(rows)).not.toContain(u.email);
  });

  it('akun nonaktif tidak dapat masuk', async () => {
    const u = await createUser(pool, 'operator_bpbd', { isActive: false });
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: u.email, password: TEST_PASSWORD });
    expect(res.status).toBe(401);
  });

  it('permintaan pengubah tanpa token CSRF ditolak; keluar menghapus sesi', async () => {
    const u = await createUser(pool, 'operator_bpbd');
    const s = await login(app, u.email);
    const noCsrf = await s.agent.post('/api/v1/auth/logout');
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe('CSRF_TIDAK_SAH');
    const badCsrf = await s.agent.post('/api/v1/auth/logout').set('x-csrf-token', 'palsu');
    expect(badCsrf.status).toBe(403);

    const before = await maxAuditId(pool);
    const ok = await s.agent.post('/api/v1/auth/logout').set('x-csrf-token', s.csrf);
    expect(ok.status).toBe(204);
    const { rows } = await pool.query(`SELECT action FROM audit_log WHERE id > $1`, [before]);
    expect(rows.map((r) => r.action)).toEqual(['auth.logout']);
    expect((await s.agent.get('/api/v1/auth/me')).status).toBe(401);
  });

  it('validasi masukan memakai bentuk galat standar', async () => {
    const res = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ identifier: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDASI_GAGAL');
    expect(res.body.error.fields).toHaveProperty('password');
  });
});

describe('batas laju masuk', () => {
  let app: INestApplication;
  beforeAll(async () => {
    setTestEnv({ LOGIN_RATE_LIMIT: '3' });
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('percobaan melebihi batas mengembalikan 429', async () => {
    const send = () =>
      request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ identifier: 'laju@uji.test', password: 'salah-salah-salah' });
    for (let i = 0; i < 3; i++) expect((await send()).status).toBe(401);
    const res = await send();
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('LAJU_TERLAMPAUI');
  });
});
