import { buildResidentSheet } from '@etangguh/spm-fixtures';
import type { INestApplication } from '@nestjs/common';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ImportCleanup } from '../../src/modules/spm/imports/import-cleanup';
import { createTestApp, loginAs, setTestEnv, testPool, type Session } from '../helpers/app';
import { createNamedKelurahan, prepareYear } from './spm-setup';

const YEAR = 2044;
const NIK = /99\d{14}/;

/** T134: perlindungan salinan data ber-NIK di luar tabel utama (berkas unggahan, nilai baris). */
describe('penanganan data impor (T134)', () => {
  let app: INestApplication;
  let pool: Pool;
  let kel: Awaited<ReturnType<typeof createNamedKelurahan>>;
  let op: Session;
  let pendata: Session;
  const storageDir = () => process.env.FILE_STORAGE_DIR!;

  beforeAll(async () => {
    setTestEnv();
    app = await createTestApp();
    pool = testPool();
    kel = await createNamedKelurahan(pool, 'Teluk Dalam');
    await prepareYear(app, pool, YEAR, [kel.id]);
    op = await loginAs(app, pool, 'operator_bpbd');
    pendata = await loginAs(app, pool, 'pendata_kelurahan', kel.id);
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  const sheet = (errors = 3) =>
    buildResidentSheet({ rows: 20, errors, kelurahan: kel.name, kecamatan: kel.kecamatan, year: YEAR, nikBlock: '0777' });
  const upload = async (s: Session = op) => {
    const res = await s.agent
      .post(`/api/v1/spm/${YEAR}/imports`)
      .set('x-csrf-token', s.csrf)
      .field('formCode', '5.A.1')
      .attach('file', await sheet(), 'form-5a1-sintetis.xlsx');
    expect(res.status).toBe(201);
    return res.body as { id: string; errors: unknown };
  };
  const batchFile = async (id: string) => {
    const { rows } = await pool.query(
      `SELECT b.file_id, f.storage_key, f.is_encrypted FROM import_batches b LEFT JOIN files f ON f.id = b.file_id WHERE b.id = $1`,
      [id],
    );
    return rows[0] as { file_id: string | null; storage_key: string | null; is_encrypted: boolean | null };
  };
  const payloadCount = async (id: string) =>
    (await pool.query(`SELECT count(*)::int n FROM import_rows WHERE batch_id = $1 AND payload_enc IS NOT NULL`, [id])).rows[0].n as number;

  it('berkas unggahan dan nilai baris tersimpan terenkripsi; galat tanpa nilai sel', async () => {
    const b = await upload();
    expect(JSON.stringify(b.errors)).not.toMatch(NIK);
    const f = await batchFile(b.id);
    expect(f.is_encrypted).toBe(true);
    const onDisk = readFileSync(path.join(storageDir(), f.storage_key!));
    // XLSX polos diawali tanda ZIP "PK"; isi tersimpan tidak boleh demikian.
    expect(onDisk.subarray(0, 2).toString('latin1')).not.toBe('PK');
    const { rows } = await pool.query(`SELECT payload_enc, errors::text e FROM import_rows WHERE batch_id = $1`, [b.id]);
    expect(rows.length).toBe(20);
    for (const r of rows) {
      expect(r.payload_enc).not.toBeNull();
      expect((r.payload_enc as Buffer).toString('latin1')).not.toMatch(NIK);
      expect(r.e).not.toMatch(NIK);
    }
  });

  it('konfirmasi menghapus berkas dari penyimpanan dan mengosongkan payload_enc', async () => {
    const b = await upload();
    const f = await batchFile(b.id);
    const conf = await op.agent.post(`/api/v1/spm/${YEAR}/imports/${b.id}/confirm`).set('x-csrf-token', op.csrf);
    expect(conf.status).toBe(200);
    expect(existsSync(path.join(storageDir(), f.storage_key!))).toBe(false);
    expect((await batchFile(b.id)).file_id).toBeNull();
    expect((await pool.query(`SELECT 1 FROM files WHERE id = $1`, [f.file_id])).rowCount).toBe(0);
    expect(await payloadCount(b.id)).toBe(0);
  });

  it('pembatalan menghapus berkas dan mengosongkan payload_enc', async () => {
    const b = await upload(pendata);
    const f = await batchFile(b.id);
    const res = await pendata.agent.post(`/api/v1/spm/${YEAR}/imports/${b.id}/cancel`).set('x-csrf-token', pendata.csrf);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('dibatalkan');
    expect(existsSync(path.join(storageDir(), f.storage_key!))).toBe(false);
    expect(await payloadCount(b.id)).toBe(0);
  });

  it('impor yang tidak ditindaklanjuti > 7 hari dibatalkan otomatis dan dibersihkan', async () => {
    const b = await upload();
    const f = await batchFile(b.id);
    await pool.query(`UPDATE import_batches SET created_at = now() - interval '8 days' WHERE id = $1`, [b.id]);
    await app.get(ImportCleanup).run();
    const { rows } = await pool.query(`SELECT status, file_id FROM import_batches WHERE id = $1`, [b.id]);
    expect(rows[0]).toEqual({ status: 'dibatalkan', file_id: null });
    expect(existsSync(path.join(storageDir(), f.storage_key!))).toBe(false);
    expect(await payloadCount(b.id)).toBe(0);
  });

  it('pendata kelurahan tidak dapat mengekspor formulir', async () => {
    for (const code of ['5.A.1', '5.A.2', '5.A.3']) {
      expect((await pendata.agent.get(`/api/v1/spm/${YEAR}/forms/${code}/export`)).status).toBe(403);
    }
  });
});
