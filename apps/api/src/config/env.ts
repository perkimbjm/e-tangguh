import { z } from 'zod';

const base64Key = (name: string) =>
  z
    .string({ required_error: `${name} wajib diisi` })
    .refine((v) => Buffer.from(v, 'base64').length === 32, {
      message: `${name} harus 32 byte dalam base64 (openssl rand -base64 32)`,
    });

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_URL: z.string().url('DATABASE_URL harus berupa URL postgres://'),
    SESSION_SECRET: z.string().min(32, 'SESSION_SECRET minimal 32 karakter'),
    SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(12),
    FIELD_ENC_KEY: base64Key('FIELD_ENC_KEY'),
    FIELD_ENC_KEY_VERSION: z.coerce.number().int().min(1).max(255),
    FIELD_ENC_OLD_KEYS: z.string().optional().default(''),
    BLIND_INDEX_KEY: base64Key('BLIND_INDEX_KEY'),
    FILE_STORAGE_DIR: z.string().min(1),
    LOGIN_RATE_LIMIT: z.coerce.number().int().positive().default(10),
    TRUST_PROXY: z.string().optional(),
  })
  .refine((e) => e.FIELD_ENC_KEY !== e.BLIND_INDEX_KEY, {
    message: 'BLIND_INDEX_KEY wajib berbeda dari FIELD_ENC_KEY',
    path: ['BLIND_INDEX_KEY'],
  });

export type Env = z.infer<typeof envSchema>;

export const ENV = Symbol('ENV');

/**
 * Memvalidasi variabel lingkungan. Galat menghentikan start aplikasi; pesan hanya menyebut
 * nama variabel, tidak pernah nilainya.
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `- ${i.path.join('.') || 'env'}: ${i.message}`);
    throw new Error(`Konfigurasi lingkungan tidak sah:\n${lines.join('\n')}`);
  }
  return parsed.data;
}
