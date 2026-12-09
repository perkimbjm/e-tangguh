import { z } from 'zod';
import { ROLES } from './roles';

export const loginSchema = z
  .object({
    identifier: z.string().trim().min(3, 'Email atau nomor ponsel wajib diisi').max(254),
    password: z.string().min(1, 'Kata sandi wajib diisi').max(200),
  })
  .strict();
export type LoginInput = z.infer<typeof loginSchema>;

export const sessionUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  role: z.enum(ROLES),
  kelurahanId: z.string().uuid().nullable(),
});
export type SessionUser = z.infer<typeof sessionUserSchema>;

export const meResponseSchema = z.object({
  user: sessionUserSchema,
  csrfToken: z.string(),
});
export type MeResponse = z.infer<typeof meResponseSchema>;
