import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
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

const YEAR = 2028;
const REF_DIR = path.resolve(
  __dirname,
  '../../../../specs/002-spm-data-dasar/reference/form-headers',
);

interface Ref {
  cells: Record<string, string>;
  merged_ranges: string[];
  /** Judul resmi bila lembar kerja rujukan tidak memuat baris judul (mis. 5.A.9). */
  official_title?: string;
}
const ref = (f: string): Ref =>
  JSON.parse(readFileSync(path.join(REF_DIR, `form-${f}.header.json`), 'utf8'));

/** Kepala laporan: judul (baris 1) + PROVINSI/KAB-KOTA/TA (baris 2-4), lalu kepala tabel rujukan. */
function shiftOf(r: Ref): { titled: boolean; shift: number } {
  const titled = /^FORM\s+5\.A/.test(r.cells.A1 ?? '');
  return { titled, shift: titled ? 3 : 4 };
}
const move = (addr: string, shift: number) => addr.replace(/\d+/, (n) => String(Number(n) + shift));

const binary = (res: Response, cb: (e: Error | null, b: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

describe('ekspor berkas emas (US2)', () => {
  let app: INestApplication;
  let pool: Pool;
  let op: Session;

  beforeAll(async () => {
    setTestEnv();
    app = await createTestApp();
    pool = testPool();
    const kels = await Promise.all(
      ['Kelayan', 'Mantuil', 'Pekapuran'].map((n) => createNamedKelurahan(pool, n)),
    );
    const hazards: Record<string, string[]> = {
      [kels[0]!.id]: ['banjir'],
      [kels[1]!.id]: ['banjir', 'angin_topan'],
      [kels[2]!.id]: ['epidemi'],
    };
    await prepareYear(
      app,
      pool,
      YEAR,
      kels.map((k) => k.id),
      (id) => hazards[id]!,
    );
    op = await loginAs(app, pool, 'operator_bpbd');
    for (const k of kels)
      await addResident(
        op,
        YEAR,
        residentBody(k.id, {
          kk: `99222200000${String(kels.indexOf(k)).padStart(5, '0')}`,
          isFamilyHead: true,
        }),
      );
    await addResident(
      op,
      YEAR,
      residentBody(kels[0]!.id, {
        nik: null,
        noNikReason: 'Bayi belum terdaftar',
        birthDate: '2025-01-01',
      }),
    );
    const officer = await op.agent
      .post(`/api/v1/spm/${YEAR}/officers`)
      .set('x-csrf-token', op.csrf)
      .send({
        nik: '9933440000000001',
        fullName: 'Petugas Emas Sintetis',
        gender: 'P',
        birthDate: '1985-05-05',
        position: 'linmas',
        dutyKelurahanId: kels[1]!.id,
        isTrcKlb: true,
        isTrcPdb: false,
        isPpe: false,
        isOps: true,
        postType: 'posko',
        postKelurahanId: kels[1]!.id,
        hazards: ['banjir'],
        address: 'Jl. Sintetis Petugas',
      });
    expect(officer.status, JSON.stringify(officer.body)).toBe(201);
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  const download = async (code: string, format = 'xlsx') => {
    const res = await op.agent
      .get(`/api/v1/spm/${YEAR}/forms/${code}/export?format=${format}`)
      .buffer(true)
      .parse(binary);
    expect(res.status, code).toBe(200);
    return res.body as Buffer;
  };

  it.each([
    ['5.A.1', '5a1'],
    ['5.A.2', '5a2'],
    ['5.A.3', '5a3'],
    ['5.A.4', '5a4'],
    ['5.A.5', '5a5'],
    ['5.A.6', '5a6'],
    ['5.A.7', '5a7'],
    ['5.A.8', '5a8'],
    ['5.A.9', '5a9'],
    ['5.A.10', '5a10'],
    ['5.A.11', '5a11'],
    ['5.A.12', '5a12'],
  ])('kepala XLSX Form %s sama dengan rujukan', async (code, f) => {
    const r = ref(f);
    const { titled, shift } = shiftOf(r);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await download(code)) as unknown as ExcelJS.Buffer);
    const ws = wb.worksheets[0]!;
    expect(String(ws.getCell('A2').value)).toBe('PROVINSI : KALIMANTAN SELATAN');
    expect(String(ws.getCell('A4').value)).toBe(`TAHUN ANGGARAN : ${YEAR}`);
    if (!titled)
      expect(String(ws.getCell('A1').value)).toMatch(
        new RegExp(`^FORM ${code.replace(/\./g, '\\.')} `),
      );
    if (r.official_title)
      expect(String(ws.getCell('A1').value)).toBe(`FORM ${code} ${r.official_title}`);
    for (const [addr, text] of Object.entries(r.cells)) {
      const isTitle = titled && addr === 'A1';
      const expected = code === '5.A.3' && addr === 'J3' ? 'VARIASI 3' : text; // ekspor memakai nomor variasi nyata
      expect(
        String(ws.getCell(isTitle ? addr : move(addr, shift)).value ?? ''),
        `${code} ${addr}`,
      ).toBe(expected);
    }
    const merges = new Set((ws.model as unknown as { merges: string[] }).merges);
    for (const m of r.merged_ranges) {
      const isTitle = titled && m.startsWith('A1:');
      expect(
        merges.has(
          isTitle
            ? m
            : m
                .split(':')
                .map((a) => move(a, shift))
                .join(':'),
        ),
        `${code} gabung ${m}`,
      ).toBe(true);
    }
    expect(merges.size).toBe(r.merged_ranges.length + (titled ? 0 : 1));
  });

  it('isi 5.A.1: orang tanpa NIK tampil dengan NIK kosong dan tetap tercantum', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await download('5.A.1')) as unknown as ExcelJS.Buffer);
    const ws = wb.worksheets[0]!;
    const data = [8, 9, 10, 11].map((n) => ws.getRow(n)); // data mulai sesudah kepala: baris 4 rujukan + geser 3
    const names = data.map((r) => String(r.getCell(2).value || r.getCell(3).value));
    expect(names.filter((n) => n.startsWith('Warga Sintetis'))).toHaveLength(4);
    const noNik = data.find((r) => !r.getCell(4).value);
    expect(noNik).toBeDefined();
    expect(String(noNik!.getCell(15).value)).toBe('Balita');
  });

  it('isi 5.A.5 ditulis menurut huruf kolom rujukan (kolom V dilompati)', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await download('5.A.5')) as unknown as ExcelJS.Buffer);
    const ws = wb.worksheets[0]!;
    const row = ws.getRow(3 + 4 + 1); // kepala rujukan s.d. baris 3, geser 4 (tanpa baris judul)
    expect(String(row.getCell('B').value)).toBe('Petugas Emas Sintetis');
    expect(String(row.getCell('R').value)).toBe('✓'); // satlinmas
    expect(row.getCell('V').value ?? null).toBeNull();
    expect(String(row.getCell('W').value)).toBe('✓'); // TRC KLB
    expect(String(row.getCell('Z').value)).toBe('✓'); // posko
    expect(String(row.getCell('H').value)).toBe('Jl. Sintetis Petugas');
    const pdf = await download('5.A.5', 'pdf');
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
  });

  it('PDF dan paket ZIP dihasilkan dan tercatat audit', async () => {
    const before = await maxAuditId(pool);
    const pdf = await download('5.A.2', 'pdf');
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
    const res = await op.agent
      .get(`/api/v1/spm/${YEAR}/forms/export-all`)
      .buffer(true)
      .parse(binary);
    expect(res.status).toBe(200);
    const zip = await JSZip.loadAsync(res.body as Buffer);
    expect(Object.keys(zip.files).sort()).toEqual(
      [
        '5.A.1',
        '5.A.2',
        '5.A.3',
        '5.A.4',
        '5.A.5',
        '5.A.6',
        '5.A.7',
        '5.A.8',
        '5.A.9',
        '5.A.10',
        '5.A.11',
        '5.A.12',
      ]
        .flatMap((c) => [`Form-${c}-TA${YEAR}.pdf`, `Form-${c}-TA${YEAR}.xlsx`])
        .sort(),
    );
    // Isi ZIP setara unduhan per formulir: judul tiap XLSX dan tanda tangan PDF.
    for (const name of Object.keys(zip.files)) {
      const buf = await zip.file(name)!.async('nodebuffer');
      const code = name.split('-')[1]!;
      if (name.endsWith('.pdf')) {
        expect(buf.subarray(0, 4).toString(), name).toBe('%PDF');
        continue;
      }
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
      expect(String(wb.worksheets[0]!.getCell('A1').value), name).toMatch(
        new RegExp(`^FORM ${code.replace(/\./g, '\\.')} `),
      );
    }
    const { rows } = await pool.query(`SELECT action FROM audit_log WHERE id > $1 ORDER BY id`, [
      before,
    ]);
    expect(rows.map((r) => r.action)).toEqual(['form.export', 'form.export_all']);
  }, 60_000);

  it('pendata kelurahan tidak dapat mengekspor formulir apa pun (403); formulir tak dikenal 404', async () => {
    const pendata = await loginAs(
      app,
      pool,
      'pendata_kelurahan',
      (await createNamedKelurahan(pool, 'Sungai')).id,
    );
    expect((await pendata.agent.get(`/api/v1/spm/${YEAR}/forms/5.A.4/export`)).status).toBe(403);
    expect((await pendata.agent.get(`/api/v1/spm/${YEAR}/forms/export-all`)).status).toBe(403);
    expect((await pendata.agent.get(`/api/v1/spm/${YEAR}/forms/5.A.1/export`)).status).toBe(403);
    expect((await pendata.agent.get(`/api/v1/spm/${YEAR}/forms/5.A.2/export`)).status).toBe(403);
    expect((await op.agent.get(`/api/v1/spm/${YEAR}/forms/5.A.13/export`)).status).toBe(404);
  });
});
