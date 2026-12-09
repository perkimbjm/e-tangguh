import type { EquipmentDto, LogisticsDto } from '@etangguh/shared';
import type { INestApplication } from '@nestjs/common';
import ExcelJS from 'exceljs';
import type { Pool } from 'pg';
import type { Response } from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, loginAs, maxAuditId, setTestEnv, testPool, type Session } from '../helpers/app';
import { createNamedKelurahan, prepareYear } from './spm-setup';

const YEAR = 2035;

const binary = (res: Response, cb: (e: Error | null, b: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

describe('inventaris peralatan dan stok logistik (US5)', () => {
  let app: INestApplication;
  let pool: Pool;
  let op: Session;
  let kelId: string;

  beforeAll(async () => {
    setTestEnv();
    app = await createTestApp();
    pool = testPool();
    kelId = (await createNamedKelurahan(pool, 'Cempaka')).id;
    await prepareYear(app, pool, YEAR, [kelId]);
    op = await loginAs(app, pool, 'operator_bpbd');
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  const send = (method: 'post' | 'patch' | 'delete', url: string, body?: object) =>
    op.agent[method](`/api/v1/spm/${YEAR}${url}`).set('x-csrf-token', op.csrf).send(body ?? {});
  const download = async (code: string) => {
    const res = await op.agent.get(`/api/v1/spm/${YEAR}/forms/${code}/export?format=xlsx`).buffer(true).parse(binary);
    expect(res.status, code).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(res.body as unknown as ExcelJS.Buffer);
    return wb.worksheets[0]!;
  };

  it('lima peralatan dan lima barang logistik tersimpan dan terekspor', async () => {
    const before = await maxAuditId(pool);
    for (let i = 1; i <= 5; i++) {
      await send('post', '/equipment', { name: `Perahu karet ${i}`, quantity: 4, unit: 'unit', supportPencarian: true, qtyGood: 3, qtyBroken: 1, locationText: 'Gudang BPBD', institution: 'BPBD' }).expect(201);
      await send('post', '/logistics', { name: `Tenda keluarga ${i}`, quantity: 10.5, unit: 'buah', qtyGood: 10, qtyBroken: 0.5 }).expect(201);
    }
    const eq = (await op.agent.get(`/api/v1/spm/${YEAR}/equipment`).expect(200)).body as EquipmentDto[];
    const lg = (await op.agent.get(`/api/v1/spm/${YEAR}/logistics`).expect(200)).body as LogisticsDto[];
    expect([eq.length, lg.length]).toEqual([5, 5]);
    expect(eq[0]!.supportPencarian).toBe(true);
    expect(lg[0]!.quantity).toBe(10.5);
    const { rows } = await pool.query(`SELECT action, count(*)::int n FROM audit_log WHERE id > $1 GROUP BY action ORDER BY action`, [before]);
    expect(rows).toEqual([
      { action: 'equipment.create', n: 5 },
      { action: 'logistics.create', n: 5 },
    ]);

    const s7 = await download('5.A.7');
    const r7 = s7.getRow(3 + 4 + 1); // kepala s.d. baris 3, digeser 4
    expect([r7.getCell('B').value, r7.getCell('C').value, r7.getCell('E').value, r7.getCell('K').value, r7.getCell('L').value]).toEqual(['Perahu karet 1', '4 unit', '✓', 3, 1]);
    const s8 = await download('5.A.8');
    expect(String(s8.getCell('A1').value)).toBe('FORM 5.A.8 DAFTAR KETERSEDIAAN STOK LOGISTIK PENGUNGSIAN');
    const r8 = s8.getRow(4 + 3 + 1); // kepala s.d. baris 4, digeser 3 (berjudul)
    expect([r8.getCell('B').value, r8.getCell('C').value, r8.getCell('F').value, r8.getCell('G').value]).toEqual(['Tenda keluarga 1', '10.5 buah', 10, 0.5]);
  });

  it('jumlah baik + rusak melebihi ketersediaan ditolak (layanan dan basis data)', async () => {
    const res = await send('post', '/equipment', { name: 'Genset', quantity: 2, unit: 'unit', qtyGood: 2, qtyBroken: 1 });
    expect(res.status).toBe(400);
    expect(res.body.error.fields.qtyGood).toMatch(/melebihi/);
    expect((await send('post', '/logistics', { name: 'Selimut', quantity: 5, unit: 'lembar', qtyGood: 6 })).status).toBe(400);
    const fy = (await pool.query(`SELECT id FROM fiscal_years WHERE year = $1`, [YEAR])).rows[0].id;
    await expect(
      pool.query(`INSERT INTO equipment (fiscal_year_id, name, quantity, unit, qty_good, qty_broken) VALUES ($1, 'X', 1, 'unit', 1, 1)`, [fy]),
    ).rejects.toThrow(/equipment_qty/);
  });

  it('ubah dengan row_version, hapus, dan peran lain ditolak', async () => {
    const [first] = (await op.agent.get(`/api/v1/spm/${YEAR}/logistics`).expect(200)).body as LogisticsDto[];
    const body = { name: first!.name, quantity: 20, unit: 'buah', qtyGood: 20, qtyBroken: 0, rowVersion: first!.rowVersion };
    expect(((await send('patch', `/logistics/${first!.id}`, body).expect(200)).body as LogisticsDto).quantity).toBe(20);
    expect((await send('patch', `/logistics/${first!.id}`, body)).status).toBe(409);
    await send('delete', `/logistics/${first!.id}`).expect(200);
    expect((await send('delete', `/logistics/${first!.id}`)).status).toBe(404);
    const pendata = await loginAs(app, pool, 'pendata_kelurahan', kelId);
    expect((await pendata.agent.get(`/api/v1/spm/${YEAR}/equipment`)).status).toBe(403);
  });
});
