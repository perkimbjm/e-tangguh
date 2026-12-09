import { ERROR_CODES, type ErrorCode } from '@etangguh/shared';
import { HttpException, HttpStatus } from '@nestjs/common';

/** Galat API berbentuk `{ error: { code, message, fields } }`. Pesan berbahasa Indonesia. */
export class ApiException extends HttpException {
  constructor(
    status: number,
    readonly code: ErrorCode | string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super({ error: { code, message, ...(fields ? { fields } : {}) } }, status);
  }
}

export const Errors = {
  validation: (fields: Record<string, string>, message = 'Data tidak sah') =>
    new ApiException(HttpStatus.BAD_REQUEST, ERROR_CODES.VALIDATION, message, fields),
  unauthenticated: () =>
    new ApiException(HttpStatus.UNAUTHORIZED, ERROR_CODES.UNAUTHENTICATED, 'Silakan masuk terlebih dahulu'),
  forbidden: (message = 'Anda tidak berwenang mengakses sumber daya ini') =>
    new ApiException(HttpStatus.FORBIDDEN, ERROR_CODES.FORBIDDEN, message),
  notFound: (message = 'Data tidak ditemukan') =>
    new ApiException(HttpStatus.NOT_FOUND, ERROR_CODES.NOT_FOUND, message),
  conflict: (message: string) => new ApiException(HttpStatus.CONFLICT, ERROR_CODES.CONFLICT, message),
  staleVersion: () =>
    new ApiException(
      HttpStatus.CONFLICT,
      ERROR_CODES.STALE_VERSION,
      'Data telah diubah pengguna lain. Muat ulang lalu ulangi perubahan Anda.',
    ),
  yearLocked: (year?: number) =>
    new ApiException(
      423,
      ERROR_CODES.YEAR_LOCKED,
      year
        ? `Tahun anggaran ${year} sudah final dan terkunci. Ajukan revisi untuk mengubah data.`
        : 'Tahun anggaran sudah final dan terkunci. Ajukan revisi untuk mengubah data.',
    ),
  csrf: () =>
    new ApiException(HttpStatus.FORBIDDEN, ERROR_CODES.CSRF, 'Token CSRF tidak sah. Muat ulang halaman.'),
  notImplemented: (message: string) =>
    new ApiException(HttpStatus.NOT_IMPLEMENTED, ERROR_CODES.NOT_IMPLEMENTED, message),
};
