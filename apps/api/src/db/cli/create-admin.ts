/**
 * Membuat akun super admin pertama di produksi (T137). Kata sandi dibaca dari stdin (tidak
 * pernah dari argumen baris perintah agar tidak terekam di riwayat shell/daftar proses).
 *
 *   docker compose -f infra/docker-compose.prod.yml exec -T api \
 *     node dist/db/cli/create-admin.js --email admin@bpbd.example.go.id < berkas-sandi
 *
 * atau interaktif: `... exec api node dist/db/cli/create-admin.js --email ...` lalu ketik sandi.
 * Menolak bila email sudah terdaftar. Tidak menulis kata sandi ke log.
 */
import { createInterface } from 'node:readline';
import { eq } from 'drizzle-orm';
import { hashPassword } from '../../modules/auth/password';
import { createDb, createPool, type Database } from '../client';
import { users } from '../schema';

export const MIN_ADMIN_PASSWORD = 12;

export async function createAdmin(db: Database, email: string, password: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new Error('Email tidak sah');
  if (password.length < MIN_ADMIN_PASSWORD) throw new Error(`Kata sandi minimal ${MIN_ADMIN_PASSWORD} karakter`);
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, normalized)).limit(1);
  if (exists) throw new Error('Email sudah terdaftar');
  const [row] = await db
    .insert(users)
    .values({ email: normalized, role: 'super_admin', passwordHash: await hashPassword(password) })
    .returning({ id: users.id });
  return row!.id;
}

async function readPassword(): Promise<string> {
  if (process.stdin.isTTY) process.stdout.write('Kata sandi (tidak ditampilkan di log): ');
  const rl = createInterface({ input: process.stdin, terminal: false });
  for await (const line of rl) {
    rl.close();
    return line.replace(/\r$/, '');
  }
  return '';
}

async function main(argv: string[]): Promise<void> {
  const i = argv.indexOf('--email');
  const email = i >= 0 ? argv[i + 1] : undefined;
  if (!email) throw new Error('Pakai: create-admin --email <email> (kata sandi lewat stdin)');
  const password = await readPassword();
  const pool = createPool(process.env.DATABASE_URL ?? '');
  try {
    await createAdmin(createDb(pool), email, password);
    console.log('Akun super admin dibuat. Segera masuk dan simpan kata sandi di pengelola sandi.');
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((e: unknown) => {
    console.error('Gagal membuat admin:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
}
