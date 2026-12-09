import { type PipeTransform } from '@nestjs/common';
import type { ZodError, ZodTypeAny, z } from 'zod';
import { Errors } from '../errors/api-exception';

/** Memetakan isu Zod ke `fields` (jalur bertitik → pesan pertama). */
export function zodFieldErrors(error: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.length ? issue.path.join('.') : '_';
    if (!(key in fields)) fields[key] = translate(issue);
  }
  return fields;
}

function translate(issue: ZodError['issues'][number]): string {
  // Pesan kustom (bahasa Indonesia) dari skema dipertahankan.
  if (issue.code === 'custom' || !/^(Required|Expected|Invalid|String|Number|Unrecognized)/.test(issue.message)) {
    return issue.message;
  }
  switch (issue.code) {
    case 'invalid_type':
      return issue.received === 'undefined' ? 'Wajib diisi' : 'Tipe data tidak sah';
    case 'unrecognized_keys':
      return 'Terdapat bidang yang tidak dikenal';
    case 'too_small':
      return 'Nilai terlalu pendek atau kecil';
    case 'too_big':
      return 'Nilai terlalu panjang atau besar';
    case 'invalid_enum_value':
      return 'Pilihan tidak sah';
    case 'invalid_string':
      return 'Format tidak sah';
    default:
      return 'Nilai tidak sah';
  }
}

export class ZodValidationPipe<S extends ZodTypeAny> implements PipeTransform<unknown, z.infer<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.infer<S> {
    const result = this.schema.safeParse(value);
    if (!result.success) throw Errors.validation(zodFieldErrors(result.error));
    return result.data;
  }
}
