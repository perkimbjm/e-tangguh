import { describe, expect, it } from 'vitest';
import { form5A1 } from './form-5a1';
import { FORM_DEFINITIONS } from './index';
import { FORM_SET_VERSION, buildRegistry, formRegistry, getFormDefinition } from './registry';

describe('registri definisi formulir', () => {
  it('memuat 12 formulir dan versi himpunan', () => {
    expect(formRegistry().size).toBe(12);
    expect(FORM_SET_VERSION).toMatch(/^\d{4}\.\d+$/);
    expect(getFormDefinition('5.A.1')?.version).toBe(form5A1.version);
    expect(getFormDefinition('5.A.99')).toBeUndefined();
  });

  it('FORM_DEFINITIONS = versi terbaru tiap formulir di registri', () => {
    for (const [code, def] of Object.entries(FORM_DEFINITIONS)) expect(getFormDefinition(code)).toBe(def);
    expect(Object.keys(FORM_DEFINITIONS).sort()).toEqual([...formRegistry().keys()].sort());
  });

  it('menolak dua definisi dengan kode dan versi sama', () => {
    expect(() => buildRegistry([form5A1, { ...form5A1 }])).toThrow(/terdaftar dua kali/);
  });

  it('menerima versi baru dan memilihnya sebagai terbaru', () => {
    const reg = buildRegistry([form5A1, { ...form5A1, version: form5A1.version + 1 }]);
    expect(reg.get('5.A.1')!.map((d) => d.version)).toEqual([form5A1.version, form5A1.version + 1]);
  });

  it('menolak definisi tanpa regulasi sumber', () => {
    expect(() => buildRegistry([{ ...form5A1, regulationRef: '' }])).toThrow(/tidak lengkap/);
  });
});
