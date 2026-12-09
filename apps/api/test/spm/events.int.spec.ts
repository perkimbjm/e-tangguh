import type { AffectedDto, EventDto, EventOfficerDto, OfficerDto } from '@etangguh/shared';
import type { INestApplication } from '@nestjs/common';
import ExcelJS from 'exceljs';
import type { Pool } from 'pg';
import type { Response } from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, loginAs, maxAuditId, setTestEnv, testPool, type Session } from '../helpers/app';
import { addResident, createNamedKelurahan, prepareYear, residentBody } from './spm-setup';

const YEAR = 2034;

const binary = (res: Response, cb: (e: Error | null, b: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

describe('kejadian bencana, warga terdampak, petugas aktif (US4)', () => {
  let app: INestApplication;
  let pool: Pool;
  let op: Session;
  let kel: Awaited<ReturnType<typeof createNamedKelurahan>>;
  let residentPersonId: string;
  const residentNik = '9955660000000001';
  let event: EventDto;

  beforeAll(async () => {
    setTestEnv();
    app = await createTestApp();
    pool = testPool();
    kel = await createNamedKelurahan(pool, 'Benua Anyar');
    await prepareYear(app, pool, YEAR, [kel.id]);
    op = await loginAs(app, pool, 'operator_bpbd');
    const rid = await addResident(op, YEAR, residentBody(kel.id, { nik: residentNik, fullName: 'Warga Terdampak Sintetis' }));
    residentPersonId = (await pool.query(`SELECT person_id FROM resident_records WHERE id = $1`, [rid])).rows[0].person_id;
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  const send = (method: 'post' | 'patch' | 'put' | 'delete', url: string, body?: object) =>
    op.agent[method](`/api/v1/spm/${YEAR}${url}`).set('x-csrf-token', op.csrf).send(body ?? {});
  const base = { name: 'Banjir Sintetis', hazardType: 'banjir', occurredAt: '2026-01-10T06:00:00+08:00', reportedAt: '2026-01-10T08:00:00+08:00', locationText: 'RT 1 RW 1' };

  it('kategori status darurat: tanpa penetapan, 10 jam, 30 jam setelah laporan', async () => {
    const before = await maxAuditId(pool);
    const none = await send('post', '/events', { ...base, kelurahanId: kel.id, latitude: -3.32, longitude: 114.59 });
    expect(none.status, JSON.stringify(none.body)).toBe(201);
    event = none.body as EventDto;
    expect(event.emergencyStatus).toBe('tidak_dikeluarkan');
    expect([event.latitude, event.longitude]).toEqual([-3.32, 114.59]);
    const ten = (await send('post', '/events', { ...base, name: 'Angin Sintetis', emergencyDeclaredAt: '2026-01-10T18:00:00+08:00' }).expect(201)).body as EventDto;
    expect(ten.emergencyStatus).toBe('kurang_24_jam');
    const thirty = (await send('post', '/events', { ...base, name: 'Kebakaran Sintetis', emergencyDeclaredAt: '2026-01-11T14:00:00+08:00' }).expect(201)).body as EventDto;
    expect(thirty.emergencyStatus).toBe('lebih_24_jam');
    expect((await send('post', '/events', { ...base, reportedAt: '2026-01-10T05:00:00+08:00' })).status).toBe(400);
    const { rows } = await pool.query(`SELECT count(*)::int n FROM audit_log WHERE id > $1 AND action = 'event.create'`, [before]);
    expect(rows[0].n).toBe(3);

    // Ubah dengan row_version: penetapan 30 jam → kategori berubah.
    const upd = await send('patch', `/events/${ten.id}`, { ...base, name: 'Angin Sintetis', emergencyDeclaredAt: '2026-01-11T14:00:00+08:00', rowVersion: 1 });
    expect((upd.body as EventDto).emergencyStatus).toBe('lebih_24_jam');
    expect((await send('patch', `/events/${ten.id}`, { ...base, rowVersion: 1 })).status).toBe(409);
  });

  it('warga terdampak: warga tercatat dipakai ulang; korban baru membuat persons; status menambah riwayat', async () => {
    const personsBefore = (await pool.query(`SELECT count(*)::int n FROM persons`)).rows[0].n as number;
    const a1 = await send('post', `/events/${event.id}/affected`, { personId: residentPersonId, status: 'medis_darurat', isDisplaced: true });
    expect(a1.status, JSON.stringify(a1.body)).toBe(201);
    expect((a1.body as AffectedDto).isResident).toBe(true);
    // NIK warga yang sudah tercatat → orang yang sama, tidak membuat persons baru.
    expect((await send('post', `/events/${event.id}/affected`, { nik: residentNik, fullName: 'X', gender: 'L', status: 'selamat' })).status).toBe(409);
    const a2 = (await send('post', `/events/${event.id}/affected`, { nik: '9955660000000002', fullName: 'Korban Baru Sintetis', gender: 'P', status: 'hilang' }).expect(201)).body as AffectedDto;
    expect(a2.isResident).toBe(false);
    await send('post', `/events/${event.id}/affected`, { noNikReason: 'Tidak membawa identitas', fullName: 'Korban Tanpa NIK', gender: 'L', status: 'meninggal' }).expect(201);
    const personsAfter = (await pool.query(`SELECT count(*)::int n FROM persons`)).rows[0].n as number;
    expect(personsAfter - personsBefore).toBe(2);

    const up = await send('patch', `/events/${event.id}/affected/${a2.personId}`, { status: 'selamat', isDisplaced: true, note: 'Ditemukan', rowVersion: a2.rowVersion });
    expect(up.status).toBe(200);
    const h = (up.body as AffectedDto).history;
    expect(h.map((x) => x.status)).toEqual(['hilang', 'selamat']);
    expect((await send('patch', `/events/${event.id}/affected/${a2.personId}`, { status: 'meninggal', isDisplaced: false, rowVersion: a2.rowVersion })).status).toBe(409);
    await expect(pool.query(`UPDATE affected_status_history SET note = 'x'`)).rejects.toThrow(/hanya-tambah/);
    expect(JSON.stringify(up.body)).not.toMatch(/99\d{14}/);
  });

  it('petugas aktif per kejadian dan ekspor 5.A.9-5.A.12', async () => {
    const mk = async (nik: string, position: string) =>
      (
        await send('post', '/officers', { nik, fullName: `Petugas ${nik.slice(-2)}`, gender: 'L', position, dutyKelurahanId: kel.id, isTrcKlb: false, isTrcPdb: false, isPpe: false, isOps: true, hazards: ['banjir'] }).expect(201)
      ).body as OfficerDto;
    const o1 = await mk('9955660000000011', 'babinsa');
    const o2 = await mk('9955660000000012', 'relawan');
    const p1 = await send('put', `/events/${event.id}/officers/${o1.id}`, { isTrcPdb: true, postType: 'pos_lapangan', postKelurahanId: kel.id });
    expect(p1.status, JSON.stringify(p1.body)).toBe(200);
    expect((p1.body as EventOfficerDto).postKecamatanName).toBe(kel.kecamatan);
    await send('put', `/events/${event.id}/officers/${o2.id}`, { isOps: true, postType: 'posko', postKelurahanId: kel.id }).expect(200);
    await send('put', `/events/${event.id}/officers/${o2.id}`, { isOps: true, isPpe: true, postType: 'posko', postKelurahanId: kel.id }).expect(200);
    const list = (await op.agent.get(`/api/v1/spm/${YEAR}/events/${event.id}/officers`).expect(200)).body as EventOfficerDto[];
    expect(list).toHaveLength(2);
    expect(list.find((x) => x.officerRecordId === o2.id)!.isPpe).toBe(true);
    expect((await send('put', `/events/${event.id}/officers/00000000-0000-4000-8000-000000000009`, {})).status).toBe(400);

    const download = async (code: string, q = '') => {
      const res = await op.agent.get(`/api/v1/spm/${YEAR}/forms/${code}/export?format=xlsx${q}`).buffer(true).parse(binary);
      expect(res.status, code).toBe(200);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(res.body as unknown as ExcelJS.Buffer);
      return wb;
    };
    const w12 = await download('5.A.12');
    const r12 = w12.worksheets[0]!;
    // Kepala 5.A.12 berakhir di baris 3, digeser 4 → data mulai baris 8.
    const statuses = [8, 9, 10].map((n) => ['G', 'H', 'I'].map((c) => String(r12.getRow(n).getCell(c).value ?? '')).join('|'));
    expect(statuses.sort()).toEqual(['||✓', '||✓', '✓||'].sort()); // waktu kejadian sama: urutan ditentukan id
    expect(String(r12.getRow(8).getCell('D').value)).toBe('06:00');
    expect(String(r12.getRow(8).getCell('E').value)).toBe('08:00');

    const w9 = await download('5.A.9');
    expect(w9.worksheets).toHaveLength(3); // satu lembar per kejadian
    expect(w9.worksheets.some((ws) => String(ws.getCell('A1').value).includes('KEJADIAN: Banjir Sintetis'))).toBe(true);
    const w10 = await download('5.A.10', `&event=${event.id}`);
    expect(w10.worksheets).toHaveLength(1);
    const rows10 = [8, 9, 10].map((n) => w10.worksheets[0]!.getRow(n));
    const resident = rows10.find((r) => String(r.getCell('B').value) === 'Warga Terdampak Sintetis')!;
    expect(String(resident.getCell('J').value)).toBe('✓'); // medis darurat
    expect(String(resident.getCell('M').value)).toBe('✓'); // warga rawan
    const w11 = await download('5.A.11', `&event=${event.id}`);
    const rows11 = [8, 9].map((n) => w11.worksheets[0]!.getRow(n));
    const babinsa = rows11.find((r) => String(r.getCell('B').value) === 'Petugas 11')!;
    expect([String(babinsa.getCell('L').value), String(babinsa.getCell('S').value), String(babinsa.getCell('X').value)]).toEqual(['✓', '✓', kel.name]);

    await send('delete', `/events/${event.id}/officers/${o2.id}`).expect(200);
    const pendata = await loginAs(app, pool, 'pendata_kelurahan', kel.id);
    expect((await pendata.agent.get(`/api/v1/spm/${YEAR}/events`)).status).toBe(403);
    expect((await pendata.agent.get(`/api/v1/spm/${YEAR}/forms/5.A.12/export`)).status).toBe(403);
  });
});
