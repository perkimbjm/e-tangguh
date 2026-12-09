import { form5A1 } from './form-5a1';
import { form5A2 } from './form-5a2';
import { form5A3, form5A3Template } from './form-5a3';
import { form5A4 } from './form-5a4';
import { form5A5 } from './form-5a5';
import { form5A6 } from './form-5a6';
import type { FormDefinition } from './types';

export * from './types';
export { form5A1, form5A2, form5A3, form5A4, form5A5, form5A6 };

/** Definisi templat per kode formulir (5.A.3 dengan tiga kelompok variasi seperti rujukan). */
export const FORM_DEFINITIONS: Record<string, FormDefinition> = {
  [form5A1.formCode]: form5A1,
  [form5A2.formCode]: form5A2,
  [form5A3Template.formCode]: form5A3Template,
  [form5A4.formCode]: form5A4,
  [form5A5.formCode]: form5A5,
  [form5A6.formCode]: form5A6,
};

/** Formulir yang lembar kerjanya memuat baris judul "FORM 5.A.x ..." di A1. */
export function hasTitleRow(form: FormDefinition): boolean {
  return /^FORM\s+5\.A/i.test(form.cells.A1 ?? '');
}

/** Formulir yang sudah dapat diekspor (US2, US3). */
export const EXPORT_FORMS = ['5.A.1', '5.A.2', '5.A.3', '5.A.4', '5.A.5', '5.A.6'] as const;
export type ExportFormCode = (typeof EXPORT_FORMS)[number];
