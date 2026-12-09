import type { CopyForwardSummary, FiscalYearDto, FiscalYearSnapshotDto } from '@etangguh/shared';
import type { INestApplication } from '@nestjs/common';
import JSZip from 'jszip';
import { createHash } from 'node:crypto';
import type { Pool } from 'pg';
import type { Response } from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestApp,
  loginAs,
  maxAuditId,
  setTestEnv,
  testPool,
  type Session,
} from '../helpers/app';
import { addResident, createNamedKelurahan, prepareYear, residentBody } from './spm-setup';

const YEAR = 2036;
const NEXT = 2037;

const binary = (res: Response, cb: (e: Error | null, b: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

describe('siklus tahun anggaran: finalisasi, revisi, salin maju (US6)', () => {
  let app: INestApplication;
  let pool: Pool;
  let admin: Session;
  let op: Session;
  let kelId: string;
  let childNik: string;

  beforeAll(async () => {
    setTestEnv();
    app = await createTestApp();
    pool = testPool();
    kelId = (await createNamedKelurahan(pool, 'Pangeran')).id;
    admin = await prepareYear(app, pool, YEAR, [kelId]);
    op = await loginAs(app, pool, 'operator_bpbd');
    const pendata = await loginAs(app, pool, 'pendata_kelurahan', kelId);

    await addResident(op, YEAR, residentBody(kelId));
    // Tanggal acuan tahun sumber diubah ke 31-12-2026 (umur 4, balita); tahun salinan memakai
    // 31-12-2037 (umur 15, anak).
    const child = residentBody(kelId, { birthDate: '2022-06-01' });
    childNik = child.nik;
    await addResident(op, YEAR, child);
    const gone = await addResident(op, YEAR, residentBody(kelId));
    await pool.query(
      `UPDATE resident_records SET is_active = false, inactive_reason = 'pindah', inactive_date = '2026-02-01' WHERE id = $1`,
      [gone],
    );
    await addResident(pendata, YEAR, residentBody(kelId)); // menunggu persetujuan
    await admin.agent
      .patch(`/api/v1/spm/fiscal-years/${YEAR}/settings`)
      .set('x-csrf-token', admin.csrf)
      .send({ ageReferenceDate: '2026-12-31' })
      .expect(200);
    const officer = await op.agent
      .post(`/api/v1/spm/${YEAR}/officers`)
      .set('x-csrf-token', op.csrf)
      .send({
        nik: residentBody(kelId).nik,
        fullName: 'Petugas Sintetis Siklus',
        gender: 'L',
        position: 'babinsa',
        dutyKelurahanId: kelId,
        isTrcKlb: false,
        isTrcPdb: true,
        isPpe: false,
        isOps: false,
        hazards: ['banjir'],
      });
    expect(officer.status, JSON.stringify(officer.body)).toBe(201);
    await post(`/api/v1/spm/${YEAR}/equipment`, {
      name: 'Perahu karet',
      quantity: 2,
      unit: 'unit',
      qtyGood: 2,
      qtyBroken: 0,
    }).expect(201);
    await post(`/api/v1/spm/${YEAR}/logistics`, {
      name: 'Tenda keluarga',
      quantity: 5,
      unit: 'buah',
      qtyGood: 5,
      qtyBroken: 0,
    }).expect(201);
    await post(`/api/v1/spm/${YEAR}/events`, {
      name: 'Banjir Sintetis Siklus',
      hazardType: 'banjir',
      occurredAt: '2026-01-10T06:00:00+08:00',
      reportedAt: '2026-01-10T08:00:00+08:00',
      locationText: 'RT 1 RW 1',
      kelurahanId: kelId,
    }).expect(201);
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  function post(url: string, body: object, s?: Session) {
    const who = s ?? op;
    return who.agent.post(url).set('x-csrf-token', who.csrf).send(body);
  }
  const cycle = (path: string, body: object = {}) =>
    post(`/api/v1/spm/fiscal-years/${YEAR}${path}`, body, admin);
  const snapshots = async () =>
    (await op.agent.get(`/api/v1/spm/fiscal-years/${YEAR}/snapshots`).expect(200))
      .body as FiscalYearSnapshotDto[];

  it('finalisasi ditolak selama ada baris menunggu, lalu berhasil setelah disetujui', async () => {
    const blocked = await cycle('/finalize');
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.message).toContain('menunggu persetujuan');
    expect((await post(`/api/v1/spm/fiscal-years/${YEAR}/finalize`, {})).status).toBe(403); // operator

    await post(`/api/v1/spm/${YEAR}/residents/approve`, { kelurahanId: kelId }).expect(200);
    const before = await maxAuditId(pool);
    const res = await cycle('/finalize');
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.status).toBe('final');
    expect(res.body.sha256).toMatch(/^[0-9a-f]{64}$/);
    const snaps = await snapshots();
    expect(snaps.map((s) => [s.revisionNo, s.reason])).toEqual([[0, null]]);
    expect(snaps[0]!.createdByRole).toBe('admin_bpbd');
    const { rows } = await pool.query(
      `SELECT action, detail::text d FROM audit_log WHERE id > $1`,
      [before],
    );
    expect(rows.map((r) => r.action)).toContain('fiscal_year.finalize');
    expect(rows.map((r) => r.d ?? '').join(' ')).not.toContain(childNik);
  });

  it('tahun final terkunci: API 423 dan pemicu basis data menolak tulis langsung', async () => {
    expect(
      (
        await post(`/api/v1/spm/${YEAR}/equipment`, {
          name: 'Genset',
          quantity: 1,
          unit: 'unit',
          qtyGood: 1,
          qtyBroken: 0,
        })
      ).status,
    ).toBe(423);
    expect((await cycle('/finalize')).status).toBe(423);
    await expect(
      pool.query(
        `INSERT INTO equipment (fiscal_year_id, name, quantity, unit, qty_good, qty_broken)
         SELECT id, 'Langsung', 1, 'unit', 1, 0 FROM fiscal_years WHERE year = $1`,
        [YEAR],
      ),
    ).rejects.toThrow();
    await expect(pool.query(`UPDATE fiscal_year_snapshots SET reason = 'ubah'`)).rejects.toThrow(
      /hanya-tambah/,
    );
    await expect(pool.query(`DELETE FROM fiscal_year_snapshots`)).rejects.toThrow(/hanya-tambah/);
  });

  it('revisi menaikkan nomor revisi; arsip revisi 0 tetap dapat diunduh dan utuh', async () => {
    expect((await cycle('/revisions', { reason: 'pendek' })).status).toBe(400);
    const rev = await cycle('/revisions', {
      reason: 'Perbaikan data kawasan rawan setelah verifikasi lapangan',
    });
    expect(rev.status, JSON.stringify(rev.body)).toBe(201);
    expect([rev.body.status, rev.body.revisionNo]).toEqual(['revisi', 1]);
    expect(
      (await cycle('/revisions', { reason: 'Revisi kedua sebelum final kembali' })).status,
    ).toBe(409);

    await post(`/api/v1/spm/${YEAR}/equipment`, {
      name: 'Genset',
      quantity: 1,
      unit: 'unit',
      qtyGood: 1,
      qtyBroken: 0,
    }).expect(201);
    expect((await cycle('/finalize')).status).toBe(200);
    const snaps = await snapshots();
    expect(snaps.map((s) => s.revisionNo)).toEqual([0, 1]);
    expect(snaps[1]!.reason).toContain('verifikasi lapangan');
    expect(snaps[0]!.sha256).not.toBe(snaps[1]!.sha256);

    const dl = await op.agent
      .get(`/api/v1/spm/fiscal-years/${YEAR}/snapshots/0/archive`)
      .buffer(true)
      .parse(binary);
    expect(dl.status).toBe(200);
    expect(dl.headers['content-disposition']).toContain(`SPM-5A-TA${YEAR}-rev0.zip`);
    const body = dl.body as Buffer;
    expect(createHash('sha256').update(body).digest('hex')).toBe(snaps[0]!.sha256);
    const zip = await JSZip.loadAsync(body);
    expect(Object.keys(zip.files)).toContain(`Form-5.A.3-TA${YEAR}.xlsx`);
    expect(
      (await op.agent.get(`/api/v1/spm/fiscal-years/${YEAR}/snapshots/9/archive`)).status,
    ).toBe(404);
    const { rows } = await pool.query(
      `SELECT count(*)::int n FROM audit_log WHERE action = 'fiscal_year.download_archive'`,
    );
    expect(rows[0].n).toBeGreaterThan(0);
  });

  it('salin maju membawa data keadaan, bukan kejadian, dan menghitung ulang kelompok umur', async () => {
    expect(
      (await post('/api/v1/spm/fiscal-years', { year: NEXT, copyFrom: 2099 }, admin)).status,
    ).toBe(404);
    const res = await post('/api/v1/spm/fiscal-years', { year: NEXT, copyFrom: YEAR }, admin);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const dto = res.body as FiscalYearDto & { copied: CopyForwardSummary };
    expect([dto.status, dto.revisionNo, dto.copiedFromYear]).toEqual(['terbuka', 0, YEAR]);
    expect(dto.copied).toEqual({
      hazardZones: 1,
      residents: 3,
      officers: 1,
      equipment: 2,
      logistics: 1,
    });

    const count = async (table: string, year: number) =>
      (
        await pool.query(
          `SELECT count(*)::int n FROM ${table} t JOIN fiscal_years f ON f.id = t.fiscal_year_id WHERE f.year = $1`,
          [year],
        )
      ).rows[0].n as number;
    expect(await count('disaster_events', NEXT)).toBe(0);
    expect(await count('resident_records', YEAR)).toBe(4); // sumber tidak berubah
    const { rows: zones } = await pool.query(
      `SELECT count(*)::int n FROM resident_records r JOIN fiscal_years f ON f.id = r.fiscal_year_id
       JOIN hazard_zones z ON z.id = r.hazard_zone_id WHERE f.year = $1 AND z.fiscal_year_id <> r.fiscal_year_id`,
      [NEXT],
    );
    expect(zones[0].n).toBe(0); // rujukan kawasan dipetakan ke kawasan tahun baru
    const { rows: ages } = await pool.query(
      `SELECT f.year, r.age_group FROM resident_records r JOIN fiscal_years f ON f.id = r.fiscal_year_id
       JOIN persons p ON p.id = r.person_id WHERE p.birth_date = '2022-06-01' AND f.year IN ($1, $2) ORDER BY f.year`,
      [YEAR, NEXT],
    );
    expect(ages).toEqual([
      { year: YEAR, age_group: 'balita' },
      { year: NEXT, age_group: 'anak' },
    ]);
    expect(
      (await post('/api/v1/spm/fiscal-years', { year: NEXT, copyFrom: YEAR }, admin)).status,
    ).toBe(409);
  });
});
