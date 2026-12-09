import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setTestEnv, testPool } from '../helpers/app';

describe('audit_log hanya-tambah', () => {
  let pool: Pool;
  let id: number;

  beforeAll(async () => {
    setTestEnv();
    pool = testPool();
    const { rows } = await pool.query(
      `INSERT INTO audit_log (action, entity) VALUES ('uji.tulis', 'uji') RETURNING id`,
    );
    id = Number(rows[0].id);
  });
  afterAll(async () => {
    await pool.end();
  });

  it('UPDATE ditolak basis data', async () => {
    await expect(pool.query(`UPDATE audit_log SET action = 'ubah' WHERE id = $1`, [id])).rejects.toThrow(/hanya-tambah/);
  });

  it('DELETE ditolak basis data', async () => {
    await expect(pool.query(`DELETE FROM audit_log WHERE id = $1`, [id])).rejects.toThrow(/hanya-tambah/);
  });

  it('TRUNCATE ditolak basis data', async () => {
    await expect(pool.query(`TRUNCATE audit_log`)).rejects.toThrow(/hanya-tambah/);
  });

  it('entri tetap utuh', async () => {
    const { rows } = await pool.query(`SELECT action FROM audit_log WHERE id = $1`, [id]);
    expect(rows[0].action).toBe('uji.tulis');
  });
});
