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

const YEAR = 2042;
const NIK = '9900021505800001';
const KK = '9900025000000001';

describe('akses data warga per kelurahan (US1)', () => {
  let app: INestApplication;
  let pool: Pool;
  let kelA: { id: string };
  let kelB: { id: string };
  let pendataA: Session;
  let op: Session;
  let admin: Session;

  const body = (kelurahanId: string, nik: string) => ({
    nik,
    fullName: 'Warga Sintetis Akses',
    gender: 'P',
    birthPlace: 'Banjarmasin',
    birthDate: '1980-05-15',
    kk: KK,
    isFamilyHead: true,
    kelurahanId,
    rw: '1',
    rt: '2',
    address: 'Jl. Sintetis RT 002 RW 001',
    isPoor: false,
    hasSpecialNeeds: false,
    source: 'Uji sintetis',
    sourceDate: '2042-01-10',
  });

  beforeAll(async () => {
    setTestEnv();
    app = await createTestApp();
    pool = testPool();
    kelA = await createNamedKelurahan(pool, 'Teluk');
    kelB = await createNamedKelurahan(pool, 'Belitung');
    admin = await prepareYear(app, pool, YEAR, [kelA.id, kelB.id]);
    pendataA = await loginAs(app, pool, 'pendata_kelurahan', kelA.id);
    op = await loginAs(app, pool, 'operator_bpbd');
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('pendata menambah warga kelurahannya → status menunggu persetujuan', async () => {
    const res = await pendataA.agent
      .post(`/api/v1/spm/${YEAR}/residents`)
      .set('x-csrf-token', pendataA.csrf)
      .send(body(kelA.id, NIK));
    expect(res.status).toBe(201);
    const list = await pendataA.agent.get(`/api/v1/spm/${YEAR}/residents`);
    expect(list.status).toBe(200);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0].approvalStatus).toBe('menunggu');
  });

  it('pendata ditolak (403) untuk kelurahan lain, baik baca maupun tulis', async () => {
    const read = await pendataA.agent.get(`/api/v1/spm/${YEAR}/residents?kelurahanId=${kelB.id}`);
    expect(read.status).toBe(403);
    const write = await pendataA.agent
      .post(`/api/v1/spm/${YEAR}/residents`)
      .set('x-csrf-token', pendataA.csrf)
      .send(body(kelB.id, '9900021505800002'));
    expect(write.status).toBe(403);
    const created = await op.agent
      .post(`/api/v1/spm/${YEAR}/residents`)
      .set('x-csrf-token', op.csrf)
      .send(body(kelB.id, '9900021505800003'));
    expect(created.status).toBe(201);
    expect(created.body.resident.approvalStatus).toBe('disetujui');
    const detail = await pendataA.agent.get(
      `/api/v1/spm/${YEAR}/residents/${created.body.resident.id}`,
    );
    expect(detail.status).toBe(403);
  });

  it('daftar tidak memuat NIK/KK utuh; membuka rincian tercatat audit tanpa NIK', async () => {
    const list = await op.agent.get(`/api/v1/spm/${YEAR}/residents?kelurahanId=${kelA.id}`);
    const text = JSON.stringify(list.body);
    expect(text).not.toContain(NIK);
    expect(text).not.toContain(KK);
    const id = list.body.items[0].id as string;
    const before = await maxAuditId(pool);
    const detail = await op.agent.get(`/api/v1/spm/${YEAR}/residents/${id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.nik).toBe(NIK);
    const { rows } = await pool.query(
      `SELECT action, entity_id, detail::text d FROM audit_log WHERE id > $1`,
      [before],
    );
    expect(rows.map((r) => r.action)).toContain('resident.view_detail');
    expect(rows.map((r) => r.d).join(' ')).not.toContain(NIK);
  });

  it('pencarian NIK hanya lewat badan POST; NIK di query string ditolak', async () => {
    expect((await op.agent.get(`/api/v1/spm/${YEAR}/residents?nik=${NIK}`)).status).toBe(400);
    const res = await op.agent
      .post(`/api/v1/spm/${YEAR}/residents/search`)
      .set('x-csrf-token', op.csrf)
      .send({ nik: NIK });
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(JSON.stringify(res.body)).not.toContain(NIK); // hasil tetap tersamar
    const miss = await op.agent
      .post(`/api/v1/spm/${YEAR}/residents/search`)
      .set('x-csrf-token', op.csrf)
      .send({ nik: '9900000000000000' });
    expect(miss.body.items).toHaveLength(0);
  });

  it('operator menyetujui antrean kelurahan', async () => {
    const res = await op.agent
      .post(`/api/v1/spm/${YEAR}/residents/approve`)
      .set('x-csrf-token', op.csrf)
      .send({ kelurahanId: kelA.id });
    expect(res.status).toBe(200);
    const list = await op.agent.get(`/api/v1/spm/${YEAR}/residents?kelurahanId=${kelA.id}`);
    expect(list.body.items[0].approvalStatus).toBe('disetujui');
  });

  it('mengubah batas umur tahun menghitung ulang kelompok umur warga', async () => {
    const before = await op.agent.get(`/api/v1/spm/${YEAR}/residents?kelurahanId=${kelA.id}`);
    expect(before.body.items[0].ageGroup).toBe('lansia'); // lahir 1980, acuan 31-12-2042 → 62 tahun
    const res = await admin.agent
      .patch(`/api/v1/spm/fiscal-years/${YEAR}/settings`)
      .set('x-csrf-token', admin.csrf)
      .send({ ageBands: { childFrom: 5, adultFrom: 18, elderlyFrom: 65 } });
    expect(res.status).toBe(200);
    const after = await op.agent.get(`/api/v1/spm/${YEAR}/residents?kelurahanId=${kelA.id}`);
    expect(after.body.items[0].ageGroup).toBe('dewasa');
  });

  it('titik koordinat rumah: hanya peran BPBD yang melihat dan mengisi (T133)', async () => {
    const list = await op.agent.get(`/api/v1/spm/${YEAR}/residents?kelurahanId=${kelA.id}`);
    const item = list.body.items[0] as { id: string; rowVersion: number };
    const url = `/api/v1/spm/${YEAR}/residents/${item.id}`;

    const byPendata = await pendataA.agent
      .patch(url)
      .set('x-csrf-token', pendataA.csrf)
      .send({ rowVersion: item.rowVersion, homeLocation: { lat: -3.32, lon: 114.59 } });
    expect(byPendata.status).toBe(403);

    const outside = await op.agent
      .patch(url)
      .set('x-csrf-token', op.csrf)
      .send({ rowVersion: item.rowVersion, homeLocation: { lat: -6.2, lon: 106.8 } });
    expect(outside.status).toBe(400);

    const set = await op.agent
      .patch(url)
      .set('x-csrf-token', op.csrf)
      .send({ rowVersion: item.rowVersion, homeLocation: { lat: -3.3201, lon: 114.5912 } });
    expect(set.status).toBe(200);
    expect(set.body.resident.homeLocation.lat).toBeCloseTo(-3.3201, 6);
    expect(set.body.resident.homeLocation.lon).toBeCloseTo(114.5912, 6);

    const seenByPendata = await pendataA.agent.get(url);
    expect(seenByPendata.status).toBe(200);
    expect(seenByPendata.body).not.toHaveProperty('homeLocation');
    expect(JSON.stringify(seenByPendata.body)).not.toContain('114.5912');

    const cleared = await op.agent
      .patch(url)
      .set('x-csrf-token', op.csrf)
      .send({ rowVersion: set.body.resident.rowVersion, homeLocation: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.resident.homeLocation).toBeNull();
  });
});
