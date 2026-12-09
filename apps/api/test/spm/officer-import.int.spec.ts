import type { ImportPreview, OfficerDto } from '@etangguh/shared';
import type { INestApplication } from '@nestjs/common';
import ExcelJS from 'exceljs';
import type { Pool } from 'pg';
import type { Response } from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, loginAs, setTestEnv, testPool, type Session } from '../helpers/app';
import { createNamedKelurahan, prepareYear } from './spm-setup';

const YEAR = 2030;

const binary = (res: Response, cb: (e: Error | null, b: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

describe('impor Form 5.A.5 (US3)', () => {
  let app: INestApplication;
  let pool: Pool;
  let op: Session;
  let kel: Awaited<ReturnType<typeof createNamedKelurahan>>;

  beforeAll(async () => {
    setTestEnv();
    app = await createTestApp();
    pool = testPool();
    kel = await createNamedKelurahan(pool, 'Tatah Makmur');
    await prepareYear(app, pool, YEAR, [kel.id]);
    op = await loginAs(app, pool, 'operator_bpbd');
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  /** Templat resmi dari server, diisi baris sintetis menurut huruf kolom (kolom V dilompati). */
  async function sheet(rows: Record<string, string | number>[]): Promise<Buffer> {
    const res = await op.agent.get(`/api/v1/spm/templates/5.A.5?fy=${YEAR}`).buffer(true).parse(binary);
    expect(res.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(res.body as unknown as ExcelJS.Buffer);
    const ws = wb.worksheets[0]!;
    rows.forEach((r, i) => {
      const row = ws.getRow(4 + i);
      row.getCell('A').value = i + 1;
      for (const [letter, v] of Object.entries(r)) row.getCell(letter).value = v;
    });
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  const upload = (buf: Buffer, s: Session = op) =>
    s.agent.post(`/api/v1/spm/${YEAR}/imports`).set('x-csrf-token', s.csrf).field('formCode', '5.A.5').attach('file', buf, 'form-5a5-sintetis.xlsx');

  it('baris sah tersimpan sebagai petugas; baris salah ditolak; unggah ulang tidak menggandakan', async () => {
    const good = (n: number, extra: Record<string, string | number>) => ({
      B: `Petugas Impor ${n}`,
      C: `99445500000000${String(n).padStart(2, '0')}`,
      E: 'L',
      F: 'Banjarmasin',
      G: '01/02/1990',
      H: 'Jl. Sintetis Impor',
      I: kel.name,
      J: kel.kecamatan,
      ...extra,
    });
    const buf = await sheet([
      good(1, { R: 'v', W: 'v', Z: 'v', U: 'Sertifikat SAR sintetis' }), // satlinmas, TRC KLB, posko
      good(2, { T: 'v', Y: 'v' }), // non-aparatur → relawan, PPE
      good(3, { O: 'v', P: 'v' }), // dua status → ditolak
      good(4, {}), // tanpa status → ditolak
    ]);
    const res = await upload(buf);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const p = res.body as ImportPreview;
    expect([p.rowsNew, p.rowsRejected]).toEqual([2, 2]);
    expect(JSON.stringify(p)).not.toMatch(/99\d{14}/);
    const done = await op.agent.post(`/api/v1/spm/${YEAR}/imports/${p.id}/confirm`).set('x-csrf-token', op.csrf).send({});
    expect(done.status, JSON.stringify(done.body)).toBe(200);

    const list = (await op.agent.get(`/api/v1/spm/${YEAR}/officers`).expect(200)).body as OfficerDto[];
    expect(list.map((o) => [o.fullName, o.position, o.employmentStatus]).sort()).toEqual([
      ['Petugas Impor 1', 'lainnya', 'satlinmas'],
      ['Petugas Impor 2', 'relawan', 'non_aparatur'],
    ]);
    const one = list.find((o) => o.fullName === 'Petugas Impor 1')!;
    expect([one.isTrcKlb, one.postType, one.postKelurahanId, one.dutyKelurahanId, one.isOps, one.hazardMask]).toEqual([true, 'posko', kel.id, kel.id, true, 0]);
    expect(one.certifications).toBe('Sertifikat SAR sintetis');

    const again = (await upload(buf)).body as ImportPreview;
    expect([again.rowsNew, again.rowsUnchanged]).toEqual([0, 2]);
  });

  it('pendata kelurahan tidak boleh mengimpor 5.A.5', async () => {
    const pendata = await loginAs(app, pool, 'pendata_kelurahan', kel.id);
    const buf = await sheet([]);
    expect((await upload(buf, pendata)).status).toBe(403);
  });
});
