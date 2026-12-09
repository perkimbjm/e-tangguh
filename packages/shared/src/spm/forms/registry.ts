import { form5A1 } from './form-5a1';
import { form5A2 } from './form-5a2';
import { form5A3Template } from './form-5a3';
import { form5A4 } from './form-5a4';
import { form5A5 } from './form-5a5';
import { form5A6 } from './form-5a6';
import { form5A7 } from './form-5a7';
import { form5A8 } from './form-5a8';
import { form5A9 } from './form-5a9';
import { form5A10 } from './form-5a10';
import { form5A11 } from './form-5a11';
import { form5A12 } from './form-5a12';
import type { FormDefinition } from './types';

/**
 * Registri definisi formulir berversi (Prinsip VII). Definisi TIDAK disimpan di basis data:
 * berkas ini satu-satunya sumber. Versi yang sudah dipakai tahun final tidak boleh diubah;
 * perubahan = definisi baru dengan `version` lebih tinggi, ditambahkan ke daftar di bawah,
 * dan `FORM_SET_VERSION` dinaikkan.
 */
export const FORM_SET_VERSION = '2026.1';

const ALL: readonly FormDefinition[] = [
  form5A1,
  form5A2,
  form5A3Template,
  form5A4,
  form5A5,
  form5A6,
  form5A7,
  form5A8,
  form5A9,
  form5A10,
  form5A11,
  form5A12,
];

export type FormRegistry = ReadonlyMap<string, readonly FormDefinition[]>;

/** Menyusun registri; menolak definisi tanpa kelengkapan wajib atau kode+versi ganda. */
export function buildRegistry(defs: readonly FormDefinition[]): FormRegistry {
  const map = new Map<string, FormDefinition[]>();
  for (const d of defs) {
    if (!d.formCode || !Number.isInteger(d.version) || d.version < 1 || !d.regulationRef || !d.title) {
      throw new Error(`Definisi formulir ${d.formCode || '(tanpa kode)'} tidak lengkap`);
    }
    if (!d.sheetName || d.headerLastRow < 1 || d.columns.length === 0) {
      throw new Error(`Tata letak formulir ${d.formCode} v${d.version} tidak lengkap`);
    }
    const list = map.get(d.formCode) ?? [];
    if (list.some((x) => x.version === d.version)) {
      throw new Error(`Formulir ${d.formCode} versi ${d.version} terdaftar dua kali`);
    }
    list.push(d);
    list.sort((a, b) => a.version - b.version);
    map.set(d.formCode, list);
  }
  return map;
}

let cache: FormRegistry | undefined;

/** Registri tervalidasi (dibangun saat pertama dipakai agar tidak membebani bundel antarmuka). */
export function formRegistry(): FormRegistry {
  return (cache ??= buildRegistry(ALL));
}

/** Definisi sebuah formulir; tanpa `version` = versi terbaru. */
export function getFormDefinition(formCode: string, version?: number): FormDefinition | undefined {
  const list = formRegistry().get(formCode);
  if (!list) return undefined;
  return version === undefined ? list[list.length - 1] : list.find((d) => d.version === version);
}
