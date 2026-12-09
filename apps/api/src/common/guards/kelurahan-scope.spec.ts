import type { SessionUser } from '@etangguh/shared';
import { describe, expect, it } from 'vitest';
import { KelurahanScope } from './kelurahan-scope';

const K1 = '00000000-0000-4000-8000-000000000001';
const K2 = '00000000-0000-4000-8000-000000000002';
const pendata: SessionUser = { id: 'u', email: null, phone: '0811', role: 'pendata_kelurahan', kelurahanId: K1 };
const operator: SessionUser = { ...pendata, role: 'operator_bpbd', kelurahanId: null };

describe('KelurahanScope', () => {
  it('pendata selalu dibatasi ke kelurahannya', () => {
    expect(KelurahanScope.resolve(pendata)).toBe(K1);
    expect(KelurahanScope.resolve(pendata, K1)).toBe(K1);
  });
  it('pendata yang meminta kelurahan lain ditolak 403', () => {
    expect(() => KelurahanScope.resolve(pendata, K2)).toThrow();
    expect(() => KelurahanScope.assertRowAccess(pendata, K2)).toThrow();
  });
  it('pendata tanpa kelurahan ditolak', () => {
    expect(() => KelurahanScope.resolve({ ...pendata, kelurahanId: null })).toThrow();
  });
  it('operator BPBD dapat memilih kelurahan atau semua', () => {
    expect(KelurahanScope.resolve(operator)).toBeNull();
    expect(KelurahanScope.resolve(operator, K2)).toBe(K2);
    expect(() => KelurahanScope.assertRowAccess(operator, K2)).not.toThrow();
  });
});
