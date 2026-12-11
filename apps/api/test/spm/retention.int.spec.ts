import type { INestApplication } from '@nestjs/common';
import JSZip from 'jszip';
import type { Pool } from 'pg';
import type { Response } from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, loginAs, maxAuditId, setTestEnv, testPool, type Session } from '../helpers/app';
import { addResident, createNamedKelurahan, prepareYear, residentBody } from './spm-setup';

const OLD = 2045;
const NEW = 2046;
const NIK_KEEP = '9900021505800451';
const NIK_GONE = '9900021505800452';
const KK_KEEP = '9900025000000451';
const KK_GONE = '9900025000000452';

const binary = (res: Response, cb: (e: Error | null, b: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

describe('masa simpan dan anonimisasi tahun anggaran (T135/T136)', () => {
  let app: INestApplication;
  let pool: Pool;
  let kelId: string;
  let admin: Session;
  let op: Session;
  let superAdmin: Session;
  let goneId: string;
  let recapBefore: string;

  const post = (s: Session, url: string, body: object = {}) =>
    s.agent.post(url).set('x-csrf-token', s.csrf).send(body);
  const search = async (year: number, nik: string) =>
    (await post(op, `/api/v1/spm/${year}/residents/search`, { nik }).expect(200)).body.items as unknown[];

  beforeAll(async () => {
    setTestEnv();
    app = await createTestApp();
    pool = testPool();
    kelId = (await createNamedKelurahan(pool, 'Simpan')).id;
    admin = await prepareYear(app, pool, OLD, [kelId]);
    op = await loginAs(app, pool, 'operator_bpbd');
    superAdmin = await loginAs(app, pool, 'super_admin');

    await addResident(op, OLD, residentBody(kelId, { nik: NIK_KEEP, kk: KK_KEEP, sourceDate: '2045-01-10' }));
    goneId = await addResident(
      op,
      OLD,
      residentBody(kelId, {
        nik: NIK_GONE,
        kk: KK_GONE,
        hasSpecialNeeds: true,
        specialNeeds: 'Tunanetra sintetis',
        homeLocation: { lat: -3.31, lon: 114.6 },
        sourceDate: '2045-01-10',
      }),
    );
    expect((await post(admin, `/api/v1/spm/fiscal-years/${OLD}/finalize`)).status).toBe(200);
    // Orang yang sama masih tercatat pada tahun lebih baru.
    const admin2 = await prepareYear(app, pool, NEW, [kelId]);
    await addResident(admin2, NEW, residentBody(kelId, { nik: NIK_KEEP, kk: KK_KEEP, sourceDate: '2046-01-10' }));
    const { rows } = await pool.query(
      `SELECT recap_json::text r FROM fiscal_year_snapshots s JOIN fiscal_years f ON f.id = s.fiscal_year_id WHERE f.year = $1`,
      [OLD],
    );
    recapBefore = rows[0].r;
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('ditolak sebelum masa simpan terlewati; hanya super admin yang boleh menjalankan', async () => {
    const st = await admin.agent.get(`/api/v1/spm/fiscal-years/${OLD}/retention`).expect(200);
    expect(st.body).toMatchObject({ year: OLD, status: 'final', retentionYears: 5, eligible: false, anonymizedAt: null });
    expect(new Date(st.body.dueAt).getUTCFullYear()).toBeGreaterThanOrEqual(new Date().getUTCFullYear() + 4);
    expect((await op.agent.get(`/api/v1/spm/fiscal-years/${OLD}/retention`)).status).toBe(403);
    expect((await post(admin, `/api/v1/spm/fiscal-years/${OLD}/anonymize`)).status).toBe(403);
    const early = await post(superAdmin, `/api/v1/spm/fiscal-years/${OLD}/anonymize`);
    expect(early.status).toBe(409);
    expect(early.body.error.message).toContain('Masa simpan belum terlewati');
    expect((await post(superAdmin, `/api/v1/spm/fiscal-years/${NEW}/anonymize`)).status).toBe(409); // belum final
  });

  it('setelah jatuh tempo: NIK/KK/alamat tidak dapat dipulihkan, rekap tetap, orang tahun baru utuh', async () => {
    await pool.query(`UPDATE fiscal_years SET finalized_at = now() - interval '6 years' WHERE year = $1`, [OLD]);
    const before = await maxAuditId(pool);
    const res = await post(superAdmin, `/api/v1/spm/fiscal-years/${OLD}/anonymize`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body).toMatchObject({ year: OLD, residents: 2, personsDeleted: 1, familiesDeleted: 1, archivesReplaced: 1 });

    const detail = await op.agent.get(`/api/v1/spm/${OLD}/residents/${goneId}`).expect(200);
    expect(detail.body).toMatchObject({ nik: null, kk: null, address: '', homeLocation: null, fullName: 'Anonim' });
    expect(detail.body.specialNeeds).toBe('');
    expect(await search(OLD, NIK_GONE)).toHaveLength(0);
    expect(await search(OLD, NIK_KEEP)).toHaveLength(0);
    expect(await search(NEW, NIK_KEEP)).toHaveLength(1);

    const { rows: kk } = await pool.query(`SELECT count(*)::int n FROM families WHERE kk_last4 IN ('0451', '0452')`);
    expect(kk[0].n).toBe(1);
    const { rows: snap } = await pool.query(
      `SELECT recap_json::text r FROM fiscal_year_snapshots s JOIN fiscal_years f ON f.id = s.fiscal_year_id WHERE f.year = $1`,
      [OLD],
    );
    expect(snap[0].r).toBe(recapBefore);

    const archive = await op.agent
      .get(`/api/v1/spm/fiscal-years/${OLD}/snapshots/0/archive`)
      .buffer(true)
      .parse(binary)
      .expect(200);
    const zip = await JSZip.loadAsync(archive.body as Buffer);
    expect(Object.keys(zip.files).sort()).toEqual(['BACA-SAYA.txt', `REKAP-SPM-5A-TA${OLD}-rev0.json`]);

    const { rows: audit } = await pool.query(`SELECT action, detail::text d FROM audit_log WHERE id > $1`, [before]);
    expect(audit.map((r) => r.action)).toContain('fiscal_year.anonymize');
    expect(audit.map((r) => r.d ?? '').join(' ')).not.toContain(NIK_GONE);
  });

  it('kunci tahun tetap berlaku sesudahnya; anonimisasi ulang dan revisi ditolak', async () => {
    const page = await op.agent.get(`/api/v1/spm/${OLD}/residents?kelurahanId=${kelId}`).expect(200);
    const item = page.body.items[0] as { id: string; rowVersion: number };
    const patch = await op.agent
      .patch(`/api/v1/spm/${OLD}/residents/${item.id}`)
      .set('x-csrf-token', op.csrf)
      .send({ rowVersion: item.rowVersion, isPoor: true });
    expect(patch.status).toBe(423);
    await expect(
      pool.query(`UPDATE resident_records SET is_poor = true WHERE id = $1`, [item.id]),
    ).rejects.toThrow(/terkunci/);
    await expect(pool.query(`DELETE FROM fiscal_year_snapshots`)).rejects.toThrow(/hanya-tambah/);
    expect((await post(superAdmin, `/api/v1/spm/fiscal-years/${OLD}/anonymize`)).status).toBe(409);
    const rev = await post(admin, `/api/v1/spm/fiscal-years/${OLD}/revisions`, { reason: 'Uji revisi setelah anonimisasi' });
    expect(rev.status).toBe(409);
    const st = await admin.agent.get(`/api/v1/spm/fiscal-years/${OLD}/retention`).expect(200);
    expect(st.body.eligible).toBe(false);
    expect(st.body.anonymizedAt).not.toBeNull();
  });
});
