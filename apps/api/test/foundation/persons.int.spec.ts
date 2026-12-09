import type { INestApplication } from '@nestjs/common';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PersonsService } from '../../src/modules/persons/persons.service';
import { createTestApp, createUser, setTestEnv, testPool } from '../helpers/app';

describe('orang dan keluarga (satu orang satu catatan)', () => {
  let app: INestApplication;
  let pool: Pool;
  let svc: PersonsService;
  let actor: string;

  beforeAll(async () => {
    setTestEnv();
    app = await createTestApp();
    pool = testPool();
    svc = app.get(PersonsService);
    actor = (await createUser(pool, 'operator_bpbd')).id;
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  // NIK sintetis: kode wilayah 99 tidak dipakai daerah mana pun.
  const NIK = '9900011201900001';

  it('NIK yang sama memakai catatan orang yang sama; NIK tersimpan terenkripsi', async () => {
    const a = await svc.findOrCreateByNik(NIK, { fullName: 'Warga Sintetis Satu', gender: 'L', birthDate: '1990-01-12' }, actor);
    const b = await svc.findOrCreateByNik('9900 0112-0190 0001', { fullName: 'Nama Lain', gender: 'L' }, actor);
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(b.person.id).toBe(a.person.id);
    expect(b.person.fullName).toBe('Warga Sintetis Satu');
    const { rows } = await pool.query(`SELECT nik_enc, nik_last4 FROM persons WHERE id = $1`, [a.person.id]);
    expect(Buffer.from(rows[0].nik_enc).includes(Buffer.from(NIK))).toBe(false);
    expect(rows[0].nik_last4).toBe('0001');
    expect(svc.revealNik(a.person)).toBe(NIK);
  });

  it('tanpa NIK wajib alasan dan mengembalikan kandidat ganda', async () => {
    await expect(svc.createWithoutNik({ fullName: 'Warga Tanpa Nik', gender: 'P' }, '  ', actor)).rejects.toThrow();
    const first = await svc.createWithoutNik(
      { fullName: 'Siti Sintetis Aminah', gender: 'P', birthDate: '2001-05-05' },
      'Belum memiliki KTP',
      actor,
    );
    expect(first.candidates).toHaveLength(0);
    const second = await svc.createWithoutNik(
      { fullName: 'Siti Sintetis Aminah', gender: 'P', birthDate: '2001-05-05' },
      'Belum memiliki KTP',
      actor,
    );
    expect(second.candidates.map((c) => c.id)).toContain(first.person.id);
  });

  it('basis data menolak orang tanpa NIK dan tanpa alasan, serta tanggal lahir di masa depan', async () => {
    await expect(pool.query(`INSERT INTO persons (full_name, gender) VALUES ('X', 'L')`)).rejects.toThrow();
    await expect(
      pool.query(`INSERT INTO persons (full_name, gender, no_nik_reason, birth_date) VALUES ('X', 'L', 'a', CURRENT_DATE + 1)`),
    ).rejects.toThrow(/masa depan/);
  });

  it('keluarga dicari lewat kk_hash dan kepala keluarga diisi', async () => {
    const p = await svc.findOrCreateByNik('9900011201900002', { fullName: 'Kepala Sintetis', gender: 'L' }, actor);
    const f1 = await svc.findOrCreateFamily('9900010101000001', actor);
    const f2 = await svc.findOrCreateFamily('9900010101000001', actor, p.person.id);
    expect(f1.created).toBe(true);
    expect(f2.family.id).toBe(f1.family.id);
    expect(f2.family.headPersonId).toBe(p.person.id);
  });
});
