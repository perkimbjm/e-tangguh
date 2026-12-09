import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { buildResidentSheet } from './resident-sheet';

/** Contoh: pnpm spm:gen-fixture --rows 1000 --errors 50 --out /tmp/uji.xlsx */
async function main(): Promise<void> {
  const { values } = parseArgs({
    allowPositionals: true,
    options: {
      rows: { type: 'string', default: '1000' },
      errors: { type: 'string', default: '0' },
      out: { type: 'string', default: 'form-5a1-sintetis.xlsx' },
      kelurahan: { type: 'string', default: 'Kelurahan Sintetis' },
      kecamatan: { type: 'string', default: 'Kecamatan Sintetis' },
      year: { type: 'string' },
      seed: { type: 'string', default: '42' },
    },
  });
  const buf = await buildResidentSheet({
    rows: Number(values.rows),
    errors: Number(values.errors),
    kelurahan: values.kelurahan!,
    kecamatan: values.kecamatan!,
    year: values.year ? Number(values.year) : undefined,
    seed: Number(values.seed),
  });
  // pnpm menjalankan skrip dari folder paket; jalur relatif dihitung dari folder pemanggil.
  const out = path.resolve(process.env.INIT_CWD ?? process.cwd(), values.out!);
  writeFileSync(out, buf);
  console.log(`Ditulis ${out} (${values.rows} baris sintetis, ${values.errors} sengaja salah)`);
}

void main();
