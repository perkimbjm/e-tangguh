import type { RecapDrilldown, RecapTable } from '@etangguh/shared';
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
import { addResident, createNamedKelurahan, prepareYear, residentBody } from './spm-setup';

const YEAR = 2027;

describe('rekap 5.A.3, 5.A.4, 5.A.6 (US2)', () => {
  let app: INestApplication;
  let pool: Pool;
  let op: Session;
  let kelA: { id: string };
  let kelB: { id: string };

  beforeAll(async () => {
    setTestEnv();
    app = await createTestApp();
    pool = testPool();
    kelA = await createNamedKelurahan(pool, 'Alalak');
    kelB = await createNamedKelurahan(pool, 'Basirih');
    await prepareYear(app, pool, YEAR, [kelA.id, kelB.id], (id) =>
      id === kelB.id ? ['banjir', 'angin_topan'] : ['banjir'],
    );
    op = await loginAs(app, pool, 'operator_bpbd');
    const pendataA = await loginAs(app, pool, 'pendata_kelurahan', kelA.id);
    const KK_A = '9911110000000001';
    const KK_B = '9911110000000002';
    // Kelurahan A: kepala keluarga miskin, anak balita, warga tanpa NIK berkebutuhan khusus.
    await addResident(
      op,
      YEAR,
      residentBody(kelA.id, {
        kk: KK_A,
        isFamilyHead: true,
        isPoor: true,
        birthDate: '2000-03-01',
      }),
    );
    await addResident(op, YEAR, residentBody(kelA.id, { kk: KK_A, birthDate: '2024-06-01' }));
    await addResident(
      op,
      YEAR,
      residentBody(kelA.id, {
        nik: null,
        noNikReason: 'Belum rekam KTP',
        hasSpecialNeeds: true,
        specialNeeds: 'Tunanetra',
        birthDate: '1995-02-02',
      }),
    );
    // Kelurahan B: kepala keluarga tidak miskin dan anggota lansia.
    await addResident(
      op,
      YEAR,
      residentBody(kelB.id, { kk: KK_B, isFamilyHead: true, birthDate: '1990-01-01' }),
    );
    await addResident(op, YEAR, residentBody(kelB.id, { kk: KK_B, birthDate: '1950-01-01' }));
    // Tidak boleh terhitung: menunggu persetujuan, dan nonaktif.
    await addResident(pendataA, YEAR, residentBody(kelA.id));
    const gone = await addResident(op, YEAR, residentBody(kelA.id));
    await op.agent
      .post(`/api/v1/spm/${YEAR}/residents/${gone}/deactivate`)
      .set('x-csrf-token', op.csrf)
      .send({ reason: 'pindah', date: '2026-02-01', rowVersion: 1 })
      .expect(200);
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  const table = async (code: string) =>
    (await op.agent.get(`/api/v1/spm/${YEAR}/recap/${code}`).expect(200)).body as RecapTable;
  const cell = (t: RecapTable, rowKey: string, col: string) =>
    t.rows.find((r) => r.key === rowKey)!.cells[col]!.value;

  it('angka sesuai hitungan manual; menunggu dan nonaktif tidak terhitung; tanpa NIK terhitung', async () => {
    const a4 = await table('5.A.4');
    const A = `kel:${kelA.id}`;
    const B = `kel:${kelB.id}`;
    expect([
      cell(a4, A, 'jiwa'),
      cell(a4, A, 'kk'),
      cell(a4, A, 'kk_miskin'),
      cell(a4, A, 'abk'),
      cell(a4, A, 'rentan'),
    ]).toEqual([3, 1, 1, 1, 1]);
    expect([
      cell(a4, B, 'jiwa'),
      cell(a4, B, 'kk'),
      cell(a4, B, 'kk_miskin'),
      cell(a4, B, 'rentan'),
    ]).toEqual([2, 1, 0, 1]);
    expect(cell(a4, A, 'pns')).toBe(0); // belum ada petugas pada tahun ini

    const a6 = await table('5.A.6');
    expect([
      cell(a6, 'hz:banjir', 'jiwa'),
      cell(a6, 'hz:banjir', 'kk'),
      cell(a6, 'hz:banjir', 'desa'),
    ]).toEqual([5, 2, 2]);
    expect([
      cell(a6, 'hz:angin_topan', 'jiwa'),
      cell(a6, 'hz:angin_topan', 'kk'),
      cell(a6, 'hz:angin_topan', 'desa'),
    ]).toEqual([2, 1, 1]);
    expect(cell(a6, 'hz:banjir', 'wajib_latih')).toBe(2); // kolom 4 (2 KK) + kolom 10 (0 petugas)

    const a3 = await table('5.A.3');
    expect(a3.columns.filter((c) => c.key.endsWith('_jenis'))).toHaveLength(2);
    expect([cell(a3, 'all', 'total_kk'), cell(a3, 'all', 'total_jiwa')]).toEqual([2, 5]);
  });

  it('untuk setiap sel, jumlah baris penelusuran = nilai sel', async () => {
    const before = await maxAuditId(pool);
    let checked = 0;
    for (const code of ['5.A.3', '5.A.4', '5.A.6']) {
      const t = await table(code);
      for (const row of t.rows) {
        for (const [col, c] of Object.entries(row.cells)) {
          if (c.value === null || col === 'wajib_latih') continue;
          const res = await op.agent.get(
            `/api/v1/spm/${YEAR}/recap/${code}/cells/${c.cellKey}/rows`,
          );
          expect(res.status, `${code} ${row.key} ${col}`).toBe(200);
          const d = res.body as RecapDrilldown;
          expect(d.rows.length, `${code} ${row.key} ${col}`).toBe(c.value);
          expect(JSON.stringify(d.rows)).not.toMatch(/99\d{14}/);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(50);
    const { rows } = await pool.query(
      `SELECT count(*)::int n FROM audit_log WHERE id > $1 AND action = 'recap.drilldown'`,
      [before],
    );
    expect(rows[0].n).toBe(checked);
  }, 120_000);

  it('pendata hanya melihat kelurahannya; sel petugas dapat ditelusuri', async () => {
    const pendata = await loginAs(app, pool, 'pendata_kelurahan', kelB.id);
    const t = (await pendata.agent.get(`/api/v1/spm/${YEAR}/recap/5.A.4`).expect(200))
      .body as RecapTable;
    expect(t.rows.filter((r) => r.kind === 'kelurahan').map((r) => r.key)).toEqual([
      `kel:${kelB.id}`,
    ]);
    const pns = t.rows[0]!.cells.pns!;
    const d = (
      await pendata.agent
        .get(`/api/v1/spm/${YEAR}/recap/5.A.4/cells/${pns.cellKey}/rows`)
        .expect(200)
    ).body as RecapDrilldown;
    expect(d.available).toBe(true);
    expect(d.rows).toHaveLength(0);
    const a4op = await table('5.A.4');
    const otherCell = a4op.rows.find((r) => r.key === `kel:${kelA.id}`)!.cells.jiwa!.cellKey;
    expect(
      (await pendata.agent.get(`/api/v1/spm/${YEAR}/recap/5.A.4/cells/${otherCell}/rows`)).status,
    ).toBe(404);
  });
  it('mengubah kerawanan satu warga memindahkan angka antar-variasi 5.A.3 (skenario 8)', async () => {
    const before = await table('5.A.3');
    const variations = before.columns.filter((c) => c.key.endsWith('_jenis')).length;
    const total = (t: RecapTable) => [cell(t, 'all', 'total_kk'), cell(t, 'all', 'total_jiwa')];
    // Warga lansia kelurahan B (banjir + angin topan) dipindah ke variasi "banjir" saja.
    const list = await op.agent
      .get(`/api/v1/spm/${YEAR}/residents?kelurahanId=${kelB.id}`)
      .expect(200);
    const target = (
      list.body.items as { id: string; rowVersion: number; isFamilyHead: boolean }[]
    ).find((r) => !r.isFamilyHead)!;
    const banjirOnly = (t: RecapTable) => {
      const col = t.columns.find(
        (c) =>
          c.key.endsWith('_jenis') &&
          t.rows.find((r) => r.key === 'all')!.labels[c.key] === 'Banjir',
      );
      return cell(t, 'all', col!.key.replace('_jenis', '_jiwa'));
    };
    const res = await op.agent
      .patch(`/api/v1/spm/${YEAR}/residents/${target.id}`)
      .set('x-csrf-token', op.csrf)
      .send({ rowVersion: target.rowVersion, hazards: ['banjir'] });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const after = await table('5.A.3');
    expect(after.columns.filter((c) => c.key.endsWith('_jenis'))).toHaveLength(variations);
    expect(banjirOnly(after)).toBe(Number(banjirOnly(before)) + 1);
    expect(total(after)).toEqual([
      Number(cell(before, 'all', 'total_kk')) + 1,
      cell(before, 'all', 'total_jiwa'),
    ]); // KK B kini di dua variasi
  });
});
