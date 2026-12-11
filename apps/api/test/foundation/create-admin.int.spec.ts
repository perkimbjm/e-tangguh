import type { INestApplication } from '@nestjs/common';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb } from '../../src/db/client';
import { createAdmin } from '../../src/db/cli/create-admin';
import request from 'supertest';
import { createTestApp, setTestEnv, testPool } from '../helpers/app';

describe('create-admin produksi (T137)', () => {
  let app: INestApplication;
  let pool: Pool;
  const email = `super.${Date.now()}@contoh.invalid`;

  beforeAll(async () => {
    setTestEnv();
    app = await createTestApp();
    pool = testPool();
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('membuat super admin yang dapat masuk; menolak sandi pendek dan email ganda', async () => {
    const db = createDb(pool);
    await expect(createAdmin(db, 'x@contoh.invalid', 'pendek')).rejects.toThrow('minimal 12');
    await createAdmin(db, email.toUpperCase(), 'SandiSintetis-Uji-123');
    await expect(createAdmin(db, email, 'SandiSintetis-Uji-123')).rejects.toThrow('sudah terdaftar');
    const { rows } = await pool.query(`SELECT role, password_hash FROM users WHERE email = $1`, [email]);
    expect(rows[0].role).toBe('super_admin');
    expect(rows[0].password_hash).not.toContain('SandiSintetis');
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: email, password: 'SandiSintetis-Uji-123' });
    expect(res.status).toBe(200);
  });
});
