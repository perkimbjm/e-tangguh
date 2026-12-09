import { Client } from 'pg';
import { runMigrations } from '../src/db/migrate';

export const DEFAULT_TEST_DB = 'postgres://etangguh:etangguh@localhost:5432/etangguh_test';

/** Mengosongkan basis data uji lalu menjalankan seluruh migrasi. Data uji sepenuhnya sintetis. */
export default async function setup(): Promise<void> {
  const url = process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_DB;
  if (!/test/.test(new URL(url).pathname)) {
    throw new Error('Nama basis data uji wajib mengandung "test" agar tidak menghapus data lain');
  }
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('DROP SCHEMA IF EXISTS drizzle CASCADE');
    await client.query('DROP SCHEMA public CASCADE');
    await client.query('CREATE SCHEMA public');
  } finally {
    await client.end();
  }
  await runMigrations(url);
}
