import 'reflect-metadata';
import { randomBytes, randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import type { Role } from '@etangguh/shared';
import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/bootstrap';
import { hashPassword } from '../../src/modules/auth/password';
import { DEFAULT_TEST_DB } from '../global-setup';

export const TEST_PASSWORD = 'sandi-uji-sintetis-123';

export function setTestEnv(overrides: Record<string, string> = {}): void {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_DB,
    SESSION_SECRET: 'rahasia-sesi-uji-minimal-tiga-puluh-dua-karakter',
    FIELD_ENC_KEY: randomBytes(32).toString('base64'),
    FIELD_ENC_KEY_VERSION: '1',
    BLIND_INDEX_KEY: randomBytes(32).toString('base64'),
    FILE_STORAGE_DIR: path.join(os.tmpdir(), `etg-uji-${randomUUID()}`),
    LOGIN_RATE_LIMIT: '1000',
    ...overrides,
  });
}

export async function createTestApp(extraControllers: Type<unknown>[] = []): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: extraControllers,
  }).compile();
  const app = configureApp(moduleRef.createNestApplication({ logger: false }));
  await app.init();
  return app;
}

export function testPool(): Pool {
  return new Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
}

let passwordHash: Promise<string> | undefined;

/** Membuat akun sintetis dengan email unik. */
export async function createUser(
  pool: Pool,
  role: Role,
  opts: { kelurahanId?: string; isActive?: boolean } = {},
): Promise<{ id: string; email: string }> {
  passwordHash ??= hashPassword(TEST_PASSWORD);
  const email = `${role}.${randomUUID().slice(0, 8)}@uji.test`;
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO users (email, password_hash, role, kelurahan_id, is_active)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [email, await passwordHash, role, opts.kelurahanId ?? null, opts.isActive ?? true],
  );
  return { id: rows[0]!.id, email };
}

export async function createKelurahan(pool: Pool, name = 'Kelurahan Uji'): Promise<string> {
  const suffix = randomUUID().slice(0, 8);
  const { rows: kec } = await pool.query<{ id: string }>(
    `INSERT INTO regions (code, name, level) VALUES ($1, $2, 'kecamatan') RETURNING id`,
    [`UJI-KEC-${suffix}`, `Kecamatan Uji ${suffix}`],
  );
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO regions (code, name, level, parent_id) VALUES ($1, $2, 'kelurahan', $3) RETURNING id`,
    [`UJI-KEL-${suffix}`, name, kec[0]!.id],
  );
  return rows[0]!.id;
}

export interface Session {
  agent: ReturnType<typeof request.agent>;
  csrf: string;
}

export async function login(app: INestApplication, email: string): Promise<Session> {
  const agent = request.agent(app.getHttpServer());
  const res = await agent.post('/api/v1/auth/login').send({ identifier: email, password: TEST_PASSWORD });
  if (res.status !== 200) throw new Error(`Login uji gagal: ${res.status}`);
  return { agent, csrf: res.body.csrfToken as string };
}

export async function loginAs(app: INestApplication, pool: Pool, role: Role, kelurahanId?: string) {
  const user = await createUser(pool, role, { kelurahanId });
  return { user, ...(await login(app, user.email)) };
}

export async function maxAuditId(pool: Pool): Promise<number> {
  const { rows } = await pool.query<{ m: string | null }>('SELECT max(id) AS m FROM audit_log');
  return Number(rows[0]!.m ?? 0);
}
