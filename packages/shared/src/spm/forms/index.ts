import { form5A1 } from './form-5a1';
import { form5A2 } from './form-5a2';
import { form5A3, form5A3Template } from './form-5a3';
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

export * from './types';
export * from './registry';
export { form5A1, form5A2, form5A3, form5A4, form5A5, form5A6, form5A7, form5A8, form5A9, form5A10, form5A11, form5A12 };

/**
 * Definisi terbaru per kode formulir (5.A.3 dengan tiga kelompok variasi seperti rujukan).
 * Harus sama dengan versi terbaru di registri (diuji di registry.spec.ts).
 */
export const FORM_DEFINITIONS: Record<string, FormDefinition> = {
  [form5A1.formCode]: form5A1,
  [form5A2.formCode]: form5A2,
  [form5A3Template.formCode]: form5A3Template,
  [form5A4.formCode]: form5A4,
  [form5A5.formCode]: form5A5,
  [form5A6.formCode]: form5A6,
  [form5A7.formCode]: form5A7,
  [form5A8.formCode]: form5A8,
  [form5A9.formCode]: form5A9,
  [form5A10.formCode]: form5A10,
  [form5A11.formCode]: form5A11,
  [form5A12.formCode]: form5A12,
};

/** Formulir yang lembar kerjanya memuat baris judul "FORM 5.A.x ..." di A1. */
export function hasTitleRow(form: FormDefinition): boolean {
  return /^FORM\s+5\.A/i.test(form.cells.A1 ?? '');
}

/** Formulir yang dapat diekspor (US2-US5): seluruh Form 5.A.1-5.A.12. */
export const EXPORT_FORMS = ['5.A.1', '5.A.2', '5.A.3', '5.A.4', '5.A.5', '5.A.6', '5.A.7', '5.A.8', '5.A.9', '5.A.10', '5.A.11', '5.A.12'] as const;

/** Formulir per kejadian: diekspor satu lembar per kejadian. */
export const EVENT_FORMS = ['5.A.9', '5.A.10', '5.A.11'] as const;
export type ExportFormCode = (typeof EXPORT_FORMS)[number];
