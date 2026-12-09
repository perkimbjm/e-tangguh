import type { OfficerDto, RecapDrilldown, RecapTable } from '@etangguh/shared';
import type { INestApplication } from '@nestjs/common';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, loginAs, maxAuditId, setTestEnv, testPool, type Session } from '../helpers/app';
import { addResident, createNamedKelurahan, prepareYear, residentBody } from './spm-setup';

const YEAR = 2029;

describe('petugas dan aparatur (US3)', () => {
  let app: INestApplication;
  let pool: Pool;
  let op: Session;
  let kelA: { id: string };
  let kelOut: { id: string };
  const residentNik = '9922330000000001';

  beforeAll(async () => {
    setTestEnv();
    app = await createTestApp();
    pool = testPool();
    kelA = await createNamedKelurahan(pool, 'Pemurus');
    kelOut = await createNamedKelurahan(pool, 'Gadang');
    await prepareYear(app, pool, YEAR, [kelA.id]);
    op = await loginAs(app, pool, 'operator_bpbd');
    await addResident(op, YEAR, residentBody(kelA.id, { nik: residentNik, fullName: 'Warga Petugas Sintetis' }));
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  const post = (body: Record<string, unknown>) => op.agent.post(`/api/v1/spm/${YEAR}/officers`).set('x-csrf-token', op.csrf).send(body);
  const base = { isTrcKlb: false, isTrcPdb: false, isPpe: false, isOps: false, hazards: [] as string[] };
  const table = async (code: string) => (await op.agent.get(`/api/v1/spm/${YEAR}/recap/${code}`).expect(200)).body as RecapTable;
  const cell = (t: RecapTable, rowKey: string, col: string) => t.rows.find((r) => r.key === rowKey)!.cells[col]!;

  it('petugas yang NIK-nya sudah tercatat sebagai warga memakai baris persons yang sama', async () => {
    const before = await maxAuditId(pool);
    const res = await post({
      ...base,
      nik: residentNik,
      fullName: 'Nama Berbeda Diabaikan',
      gender: 'L',
      position: 'babinsa',
      dutyKelurahanId: kelA.id,
      isTrcPdb: true,
      hazards: ['banjir'],
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const o = res.body as OfficerDto;
    expect(o.employmentStatus).toBe('tni');
    expect(o.isResident).toBe(true);
    expect(o.nikMasked).not.toContain(residentNik);
    const { rows } = await pool.query(
      `SELECT count(DISTINCT p.id)::int n FROM persons p WHERE p.id IN (SELECT person_id FROM resident_records UNION SELECT person_id FROM officer_records) AND p.id = $1`,
      [o.personId],
    );
    expect(rows[0].n).toBe(1);
    const rr = await pool.query(`SELECT person_id FROM resident_records r JOIN fiscal_years f ON f.id = r.fiscal_year_id WHERE f.year = $1`, [YEAR]);
    expect(rr.rows[0].person_id).toBe(o.personId);
    const audit = await pool.query(`SELECT detail::text d FROM audit_log WHERE id > $1 AND action = 'officer.create'`, [before]);
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0].d).not.toContain(residentNik);

    // Orang yang sama tidak boleh dua kali pada tahun yang sama.
    expect((await post({ ...base, nik: residentNik, fullName: 'X', gender: 'L', position: 'linmas', dutyKelurahanId: kelA.id })).status).toBe(409);
  });

  it('petugas terhitung pada kolom aparatur 5.A.4 dan kolom petugas 5.A.6; penelusuran = nilai', async () => {
    await post({ ...base, nik: '9922330000000002', fullName: 'Kasi Sintetis', gender: 'P', position: 'kasi_trantibumlinmas', dutyKelurahanId: kelA.id, isOps: true, hazards: ['banjir', 'angin_topan'] }).expect(201);
    await post({ ...base, nik: null, noNikReason: 'Belum rekam KTP', fullName: 'Relawan Sintetis', gender: 'L', position: 'relawan', dutyKelurahanId: kelA.id, isPpe: true, isTrcPdb: true, hazards: ['banjir'] }).expect(201);
    // Kelurahan tugas tanpa kawasan rawan: tidak muncul di 5.A.4.
    await post({ ...base, nik: '9922330000000003', fullName: 'Linmas Luar', gender: 'L', position: 'linmas', dutyKelurahanId: kelOut.id }).expect(201);
    // Jabatan lainnya wajib memilih status kepegawaian.
    expect((await post({ ...base, nik: '9922330000000004', fullName: 'Lain', gender: 'L', position: 'lainnya' })).status).toBe(400);

    const a4 = await table('5.A.4');
    const A = `kel:${kelA.id}`;
    expect(['pns', 'tni', 'polri', 'satlinmas', 'kontrak', 'relawan'].map((c) => cell(a4, A, c).value)).toEqual([1, 1, 0, 0, 0, 1]);
    expect(cell(a4, 'all', 'satlinmas').value).toBe(0);

    const a6 = await table('5.A.6');
    const banjir = 'hz:banjir';
    expect(['trc_pdb', 'trc_klb', 'ppe', 'operasi', 'petugas'].map((c) => cell(a6, banjir, c).value)).toEqual([2, 0, 1, 1, 3]);
    expect(cell(a6, 'hz:angin_topan', 'petugas').value).toBe(1);
    expect(cell(a6, banjir, 'wajib_latih').value).toBe(cell(a6, banjir, 'kk').value! + 3);

    for (const [code, t] of [['5.A.4', a4], ['5.A.6', a6]] as const) {
      for (const row of t.rows) {
        for (const col of ['pns', 'tni', 'relawan', 'trc_pdb', 'ppe', 'operasi', 'petugas']) {
          const c = row.cells[col];
          if (!c) continue;
          const d = (await op.agent.get(`/api/v1/spm/${YEAR}/recap/${code}/cells/${c.cellKey}/rows`).expect(200)).body as RecapDrilldown;
          expect(d.rows.length, `${code} ${row.key} ${col}`).toBe(c.value);
          expect(JSON.stringify(d.rows)).not.toMatch(/99\d{14}/);
        }
      }
    }
  });

  it('ubah memakai row_version; hapus; pendata ditolak; dari relawan 501', async () => {
    const list = (await op.agent.get(`/api/v1/spm/${YEAR}/officers?q=Kasi`).expect(200)).body as OfficerDto[];
    expect(list).toHaveLength(1);
    const o = list[0]!;
    const patch = { rowVersion: o.rowVersion, ...base, position: 'kasi_trantibumlinmas', dutyKelurahanId: kelA.id, isOps: true, hazards: ['banjir'] };
    const ok = await op.agent.patch(`/api/v1/spm/${YEAR}/officers/${o.id}`).set('x-csrf-token', op.csrf).send(patch);
    expect(ok.status).toBe(200);
    expect((ok.body as OfficerDto).hazardMask).toBe(1 << 2); // banjir
    expect((await op.agent.patch(`/api/v1/spm/${YEAR}/officers/${o.id}`).set('x-csrf-token', op.csrf).send(patch)).status).toBe(409);

    const pendata = await loginAs(app, pool, 'pendata_kelurahan', kelA.id);
    expect((await pendata.agent.get(`/api/v1/spm/${YEAR}/officers`)).status).toBe(403);

    const vol = await op.agent
      .post(`/api/v1/spm/${YEAR}/officers/from-volunteer/00000000-0000-4000-8000-000000000001`)
      .set('x-csrf-token', op.csrf)
      .send({ ...base, dutyKelurahanId: kelA.id });
    expect(vol.status).toBe(501);

    const out = (await op.agent.get(`/api/v1/spm/${YEAR}/officers?kelurahanId=${kelOut.id}`).expect(200)).body as OfficerDto[];
    await op.agent.delete(`/api/v1/spm/${YEAR}/officers/${out[0]!.id}`).set('x-csrf-token', op.csrf).expect(200);
    expect(((await op.agent.get(`/api/v1/spm/${YEAR}/officers?kelurahanId=${kelOut.id}`).expect(200)).body as OfficerDto[]).length).toBe(0);
  });
});
