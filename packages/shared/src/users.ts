import { z } from 'zod';
import { ROLES } from './roles';

const phoneRegex = /^\+?[0-9]{9,15}$/;

export const createUserSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Format email tidak sah').nullish(),
    phone: z.string().trim().regex(phoneRegex, 'Format nomor ponsel tidak sah').nullish(),
    password: z.string().min(12, 'Kata sandi minimal 12 karakter').max(200),
    role: z.enum(ROLES),
    kelurahanId: z.string().uuid().nullish(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (!v.email && !v.phone) {
      ctx.addIssue({ code: 'custom', path: ['email'], message: 'Email atau nomor ponsel wajib diisi' });
    }
    if (v.role === 'pendata_kelurahan' && !v.kelurahanId) {
      ctx.addIssue({
        code: 'custom',
        path: ['kelurahanId'],
        message: 'Akun pendata kelurahan wajib terikat tepat satu kelurahan',
      });
    }
    if (v.role !== 'pendata_kelurahan' && v.kelurahanId) {
      ctx.addIssue({
        code: 'custom',
        path: ['kelurahanId'],
        message: 'Kelurahan hanya diisi untuk akun pendata kelurahan',
      });
    }
  });
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const setUserActiveSchema = z.object({ isActive: z.boolean() }).strict();
export type SetUserActiveInput = z.infer<typeof setUserActiveSchema>;
