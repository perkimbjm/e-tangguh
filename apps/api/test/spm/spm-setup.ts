import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type { Pool } from 'pg';
import { createUser, login, type Session } from '../helpers/app';

/** Kelurahan sintetis dengan nama khas agar pencocokan nama tidak bertabrakan antar-uji. */
export async function createNamedKelurahan(pool: Pool, prefix: string) {
  const suffix = randomUUID().slice(0, 6);
  const kecName = `Kecamatan ${prefix} Sintetis ${suffix}`;
  const kelName = `${prefix} Rekaan ${suffix}`;
  const { rows: kec } = await pool.query<{ id: string }>(
    `INSERT INTO regions (code, name, level) VALUES ($1, $2, 'kecamatan') RETURNING id`,
    [`UJI-KEC-${suffix}`, kecName],
  );
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO regions (code, name, level, parent_id) VALUES ($1, $2, 'kelurahan', $3) RETURNING id`,
    [`UJI-KEL-${suffix}`, kelName, kec[0]!.id],
  );
  return { id: rows[0]!.id, name: kelName, kecamatan: kecName };
}

/** Membuka tahun anggaran dan kawasan rawan RW 1 (seluruh RT); jenis bawaan banjir. */
export async function prepareYear(
  app: INestApplication,
  pool: Pool,
  year: number,
  kelurahanIds: string[],
  hazardsFor: (kelurahanId: string) => string[] = () => ['banjir'],
): Promise<Session> {
  const admin = await login(app, (await createUser(pool, 'admin_bpbd')).email);
  const fy = await admin.agent.post('/api/v1/spm/fiscal-years').set('x-csrf-token', admin.csrf).send({ year });
  if (fy.status !== 201) throw new Error(`Gagal membuka tahun: ${fy.status}`);
  for (const kelurahanId of kelurahanIds) {
    const z = await admin.agent
      .post(`/api/v1/spm/${year}/hazard-zones`)
      .set('x-csrf-token', admin.csrf)
      .send({ kelurahanId, rw: '1', rt: null, hazards: hazardsFor(kelurahanId), basis: 'keputusan_bpbd', basisRef: 'SK Sintetis Uji 1' });
    if (z.status !== 201) throw new Error(`Gagal membuat kawasan: ${z.status} ${JSON.stringify(z.body)}`);
  }
  return admin;
}

let nikSeq = 0;

/** Isian warga sintetis (NIK berawalan 99) untuk POST /residents. */
export function residentBody(kelurahanId: string, o: Record<string, unknown> = {}) {
  nikSeq++;
  return {
    nik: `99${String(Date.now() % 1e6).padStart(6, '0')}${String(nikSeq).padStart(8, '0')}`,
    fullName: `Warga Sintetis ${nikSeq}`,
    gender: 'L',
    birthPlace: 'Banjarmasin',
    birthDate: '2000-01-01',
    isFamilyHead: false,
    kelurahanId,
    rw: '1',
    rt: '1',
    address: 'Jl. Sintetis RT 001 RW 001',
    isPoor: false,
    hasSpecialNeeds: false,
    source: 'Uji sintetis',
    sourceDate: '2026-01-10',
    ...o,
  };
}

export async function addResident(s: Session, year: number, body: Record<string, unknown>): Promise<string> {
  const res = await s.agent.post(`/api/v1/spm/${year}/residents`).set('x-csrf-token', s.csrf).send(body);
  if (res.status !== 201) throw new Error(`Gagal menambah warga: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.resident.id as string;
}
