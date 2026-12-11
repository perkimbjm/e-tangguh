import type { Role } from '@etangguh/shared';
import { type INestApplication, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROLES_KEY } from '../../src/common/decorators/roles.decorator';
import { AUDIT_KEY } from '../../src/modules/audit/audit.decorator';
import { PersonsModule } from '../../src/modules/persons/persons.module';
import { FiscalYearsModule } from '../../src/modules/spm/fiscal-years/fiscal-years.module';
import { SpmModule } from '../../src/modules/spm/spm.module';
import {
  createTestApp,
  loginAs,
  maxAuditId,
  setTestEnv,
  testPool,
  type Session,
} from '../helpers/app';
import { createNamedKelurahan, prepareYear } from './spm-setup';

const YEAR = 2038;

/**
 * Salinan contracts/api.md (metode, jalur, peran K/O/A/S, audit). Setiap perubahan izin wajib
 * mengubah kontrak dan tabel ini bersamaan; uji gagal bila rute aktual berbeda.
 */
const CONTRACT = `
GET spm/fiscal-years KOAS -
POST spm/fiscal-years AS ya
PATCH spm/fiscal-years/:fy/settings AS ya
POST spm/fiscal-years/:fy/finalize AS ya
POST spm/fiscal-years/:fy/revisions AS ya
GET spm/fiscal-years/:fy/snapshots OAS -
GET spm/fiscal-years/:fy/snapshots/:rev/archive OAS ya
GET spm/fiscal-years/:fy/retention AS -
POST spm/fiscal-years/:fy/anonymize S ya
GET spm/:fy/hazard-zones KOAS -
POST spm/:fy/hazard-zones AS ya
PATCH spm/:fy/hazard-zones/:id AS ya
DELETE spm/:fy/hazard-zones/:id AS ya
GET spm/:fy/residents KOAS -
POST spm/:fy/residents/search KOAS -
GET spm/:fy/residents/:id KOAS ya
POST spm/:fy/residents KOAS ya
PATCH spm/:fy/residents/:id KOAS ya
POST spm/:fy/residents/:id/deactivate KOAS ya
POST spm/:fy/residents/approve OAS ya
POST spm/:fy/residents/return OAS ya
GET spm/:fy/completeness KOAS -
POST spm/persons/:id/merge AS ya
GET spm/:fy/corrections OAS -
POST spm/:fy/corrections OAS ya
POST spm/:fy/corrections/:id/resolve OAS ya
GET spm/templates/:formCode KOAS -
POST spm/:fy/imports KOAS ya
GET spm/:fy/imports/:id KOAS -
GET spm/:fy/imports/:id/errors.xlsx KOAS ya
POST spm/:fy/imports/:id/region-mapping KOAS -
POST spm/:fy/imports/:id/confirm KOAS ya
POST spm/:fy/imports/:id/cancel KOAS ya
GET spm/:fy/officers OAS -
POST spm/:fy/officers OAS ya
POST spm/:fy/officers/from-volunteer/:volunteerId OAS ya
PATCH spm/:fy/officers/:id OAS ya
DELETE spm/:fy/officers/:id OAS ya
GET spm/:fy/events OAS -
POST spm/:fy/events OAS ya
GET spm/:fy/events/:id OAS -
PATCH spm/:fy/events/:id OAS ya
GET spm/:fy/events/:id/affected OAS -
POST spm/:fy/events/:id/affected OAS ya
PATCH spm/:fy/events/:id/affected/:personId OAS ya
GET spm/:fy/events/:id/officers OAS -
PUT spm/:fy/events/:id/officers/:officerId OAS ya
DELETE spm/:fy/events/:id/officers/:officerId OAS ya
GET spm/:fy/equipment OAS -
POST spm/:fy/equipment OAS ya
PATCH spm/:fy/equipment/:id OAS ya
DELETE spm/:fy/equipment/:id OAS ya
GET spm/:fy/logistics OAS -
POST spm/:fy/logistics OAS ya
PATCH spm/:fy/logistics/:id OAS ya
DELETE spm/:fy/logistics/:id OAS ya
GET spm/:fy/recap/:formCode KOAS -
GET spm/:fy/recap/:formCode/cells/:cellKey/rows KOAS ya
GET spm/:fy/forms/:formCode/export OAS ya
GET spm/:fy/forms/export-all OAS ya
`
  .trim()
  .split('\n')
  .map((l) => {
    const [method, path, roles, audit] = l.split(' ') as [string, string, string, string];
    return { method, path, roles, audit: audit === 'ya' };
  });

const LETTER: Partial<Record<Role, string>> = {
  pendata_kelurahan: 'K',
  operator_bpbd: 'O',
  admin_bpbd: 'A',
  super_admin: 'S',
};
const ALL_ROLES: Role[] = [
  'relawan',
  'pengurus',
  'pendata_kelurahan',
  'operator_bpbd',
  'admin_bpbd',
  'super_admin',
];
const allowed = (letters: string, role: Role) => !!LETTER[role] && letters.includes(LETTER[role]!);

/** Rute aktual dibaca dari metadata Nest (bukan dari kontrak), agar rute tak terdokumentasi ketahuan. */
function discoverRoutes() {
  const out: { method: string; path: string; roles: string; audit: boolean }[] = [];
  for (const mod of [FiscalYearsModule, SpmModule, PersonsModule]) {
    for (const ctrl of (Reflect.getMetadata('controllers', mod) ?? []) as (new (
      ...a: never[]
    ) => object)[]) {
      const base = Reflect.getMetadata(PATH_METADATA, ctrl) as string;
      const proto = ctrl.prototype as Record<string, unknown>;
      for (const key of Object.getOwnPropertyNames(proto)) {
        const h = proto[key];
        if (key === 'constructor' || typeof h !== 'function') continue;
        const sub = Reflect.getMetadata(PATH_METADATA, h) as string | undefined;
        if (sub === undefined) continue;
        const roles = (
          (Reflect.getMetadata(ROLES_KEY, h) ??
            Reflect.getMetadata(ROLES_KEY, ctrl) ??
            []) as Role[]
        )
          .map((r) => LETTER[r] ?? r)
          .join('');
        out.push({
          method: RequestMethod[Reflect.getMetadata(METHOD_METADATA, h) as number]!,
          path: [base, sub].filter((p) => p && p !== '/').join('/'),
          roles,
          audit: !!Reflect.getMetadata(AUDIT_KEY, h),
        });
      }
    }
  }
  return out;
}

const UUID = '00000000-0000-4000-8000-0000000000aa';
const concrete = (path: string) =>
  '/api/v1/' +
  path
    .replace(':fy', String(YEAR))
    .replace(':formCode', '5.A.1')
    .replace(':cellKey', '5.A.3|x|y')
    .replace(':rev', '0')
    .replace(/:[A-Za-z]+/g, UUID);

describe('matriks izin seluruh jalur SPM (T122)', () => {
  let app: INestApplication;
  let pool: Pool;
  const sessions = new Map<Role, Session>();
  let kelId: string;

  beforeAll(async () => {
    setTestEnv();
    app = await createTestApp();
    pool = testPool();
    kelId = (await createNamedKelurahan(pool, 'Kertak Hanyar')).id;
    sessions.set('admin_bpbd', await prepareYear(app, pool, YEAR, [kelId]));
    for (const role of ALL_ROLES) {
      if (!sessions.has(role)) {
        sessions.set(
          role,
          await loginAs(app, pool, role, role === 'pendata_kelurahan' ? kelId : undefined),
        );
      }
    }
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  const call = (s: Session | null, method: string, url: string, body: object = {}) => {
    const m = method.toLowerCase() as 'get' | 'post' | 'patch' | 'put' | 'delete';
    if (!s) return request(app.getHttpServer())[m](url).send(body);
    const req = s.agent[m](url);
    return m === 'get' ? req : req.set('x-csrf-token', s.csrf).send(body);
  };

  it('rute aktual sama persis dengan kontrak (peran dan audit)', () => {
    const key = (r: { method: string; path: string; roles: string; audit: boolean }) =>
      `${r.method} ${r.path} ${r.roles} ${r.audit ? 'ya' : '-'}`;
    expect(discoverRoutes().map(key).sort()).toEqual(CONTRACT.map(key).sort());
  });

  it('setiap permintaan berhasil pada jalur "Audit: ya" menulis tepat satu entri; jalur lain nol', async () => {
    const admin = sessions.get('admin_bpbd')!;
    const op = sessions.get('operator_bpbd')!;
    const seen = new Set<string>();
    const step = async (
      s: Session,
      method: string,
      path: string,
      body: object,
      expectAction: string | null,
    ) => {
      const before = await maxAuditId(pool);
      const res = await call(s, method, `/api/v1/spm/${path}`, body);
      expect(res.status, `${method} ${path} ${JSON.stringify(res.body)}`).toBeLessThan(300);
      const { rows } = await pool.query<{ action: string }>(
        'SELECT action FROM audit_log WHERE id > $1',
        [before],
      );
      expect(
        rows.map((x) => x.action),
        `${method} ${path}`,
      ).toEqual(expectAction ? [expectAction] : []);
      if (expectAction) seen.add(expectAction);
      return res.body as Record<string, unknown> & { id: string; rowVersion: number };
    };
    const y = YEAR;
    await step(op, 'GET', `${y}/hazard-zones`, {}, null);
    const zone = await step(
      admin,
      'POST',
      `${y}/hazard-zones`,
      {
        kelurahanId: kelId,
        rw: '2',
        rt: null,
        hazards: ['banjir'],
        basis: 'keputusan_bpbd',
        basisRef: 'SK Sintetis Matriks',
      },
      'hazard_zone.create',
    );
    await step(admin, 'DELETE', `${y}/hazard-zones/${zone.id}`, {}, 'hazard_zone.delete');
    const created = await step(
      op,
      'POST',
      `${y}/residents`,
      {
        nik: `9977${String(Date.now() % 1e6).padStart(6, '0')}000001`,
        fullName: 'Warga Sintetis Matriks',
        gender: 'P',
        birthPlace: 'Banjarmasin',
        birthDate: '1990-01-01',
        isFamilyHead: false,
        kelurahanId: kelId,
        rw: '1',
        rt: '1',
        address: 'Jl. Sintetis Matriks',
        isPoor: false,
        hasSpecialNeeds: false,
        source: 'Uji sintetis',
        sourceDate: '2026-01-10',
      },
      'resident.create',
    );
    const rid = (created.resident as { id: string }).id;
    await step(op, 'GET', `${y}/residents?kelurahanId=${kelId}`, {}, null);
    await step(op, 'GET', `${y}/residents/${rid}`, {}, 'resident.view_detail');
    await step(
      op,
      'POST',
      `${y}/residents/${rid}/deactivate`,
      { reason: 'pindah', date: '2026-02-01', rowVersion: 1 },
      'resident.deactivate',
    );
    const eq = await step(
      op,
      'POST',
      `${y}/equipment`,
      { name: 'Pelampung', quantity: 3, unit: 'buah', qtyGood: 3, qtyBroken: 0 },
      'equipment.create',
    );
    await step(op, 'DELETE', `${y}/equipment/${eq.id}`, {}, 'equipment.delete');
    const lg = await step(
      op,
      'POST',
      `${y}/logistics`,
      { name: 'Selimut', quantity: 10, unit: 'buah', qtyGood: 10, qtyBroken: 0 },
      'logistics.create',
    );
    await step(op, 'DELETE', `${y}/logistics/${lg.id}`, {}, 'logistics.delete');
    await step(op, 'GET', `${y}/recap/5.A.3`, {}, null);
    await step(op, 'GET', `${y}/forms/5.A.1/export?format=xlsx`, {}, 'form.export');
    await step(
      admin,
      'PATCH',
      `fiscal-years/${y}/settings`,
      { ageReferenceDate: `${y}-06-30` },
      'fiscal_year.update_settings',
    );
    await step(admin, 'POST', `fiscal-years/${y}/finalize`, {}, 'fiscal_year.finalize');
    await step(op, 'GET', `fiscal-years/${y}/snapshots`, {}, null);
    await step(
      op,
      'GET',
      `fiscal-years/${y}/snapshots/0/archive`,
      {},
      'fiscal_year.download_archive',
    );
    await step(
      admin,
      'POST',
      `fiscal-years/${y}/revisions`,
      { reason: 'Uji matriks izin dan audit' },
      'fiscal_year.open_revision',
    );
    expect(seen.size).toBe(14);

    // Permintaan gagal tidak meninggalkan entri audit (transaksi dibatalkan).
    const before = await maxAuditId(pool);
    expect((await call(op, 'DELETE', `/api/v1/spm/${y}/equipment/${UUID}`)).status).toBe(404);
    expect(await maxAuditId(pool)).toBe(before);
  });
  // Dijalankan terakhir: panggilan peran yang diizinkan dapat mengubah status tahun (mis. finalisasi).
  it('tanpa sesi → 401; peran di luar kontrak → 403; peran dalam kontrak tidak ditolak oleh penjaga peran', async () => {
    const failures: string[] = [];
    for (const r of CONTRACT) {
      const url = concrete(r.path);
      const anon = await call(null, r.method, url);
      if (anon.status !== 401) failures.push(`anon ${r.method} ${r.path} → ${anon.status}`);
      for (const role of ALL_ROLES) {
        const res = await call(sessions.get(role)!, r.method, url);
        const ok = allowed(r.roles, role);
        // Peran yang diizinkan boleh mendapat 400/404/409/423 karena id contoh fiktif, tetapi bukan
        // 401/403 (403 dari penjaga peran memakai kode TIDAK_BERWENANG yang sama, jadi diperiksa ketat).
        if (ok && (res.status === 401 || res.status === 403)) {
          failures.push(`${role} ${r.method} ${r.path} → ${res.status} (seharusnya diizinkan)`);
        }
        if (!ok && res.status !== 403)
          failures.push(`${role} ${r.method} ${r.path} → ${res.status} (seharusnya 403)`);
      }
    }
    expect(failures).toEqual([]);
  });
});
