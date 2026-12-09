import path from 'node:path';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDb, createPool } from './client';

export async function runMigrations(url: string): Promise<void> {
  const pool = createPool(url);
  try {
    await migrate(createDb(pool), { migrationsFolder: path.join(__dirname, 'migrations') });
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL wajib diisi');
    process.exit(1);
  }
  runMigrations(url)
    .then(() => console.log('Migrasi selesai'))
    .catch((err: unknown) => {
      console.error('Migrasi gagal:', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
