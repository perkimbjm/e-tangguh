import type { SessionUser } from '@etangguh/shared';
import { Errors } from '../errors/api-exception';

/**
 * Pembatasan kelurahan untuk `pendata_kelurahan` (FR-029). Wajib dipakai setiap repository
 * yang memuat data warga.
 *
 * - Pendata: mengembalikan `kelurahan_id` miliknya; permintaan yang menyebut kelurahan lain → 403.
 * - Peran BPBD: mengembalikan kelurahan yang diminta (atau `null` = semua kelurahan).
 */
export const KelurahanScope = {
  resolve(user: SessionUser, requestedKelurahanId?: string | null): string | null {
    if (user.role === 'pendata_kelurahan') {
      if (!user.kelurahanId) throw Errors.forbidden('Akun pendata belum terikat kelurahan');
      if (requestedKelurahanId && requestedKelurahanId !== user.kelurahanId) {
        throw Errors.forbidden('Anda hanya dapat mengakses data kelurahan Anda');
      }
      return user.kelurahanId;
    }
    return requestedKelurahanId ?? null;
  },

  /** Memastikan sebuah baris (dengan kelurahan tertentu) boleh diakses pengguna. */
  assertRowAccess(user: SessionUser, rowKelurahanId: string): void {
    if (user.role === 'pendata_kelurahan' && rowKelurahanId !== user.kelurahanId) {
      throw Errors.forbidden('Anda hanya dapat mengakses data kelurahan Anda');
    }
  },
};
