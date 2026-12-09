/** Bentuk galat API (001/contracts/api.md). */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}

export const ERROR_CODES = {
  VALIDATION: 'VALIDASI_GAGAL',
  UNAUTHENTICATED: 'BELUM_MASUK',
  FORBIDDEN: 'TIDAK_BERWENANG',
  NOT_FOUND: 'TIDAK_DITEMUKAN',
  CONFLICT: 'KONFLIK',
  STALE_VERSION: 'VERSI_USANG',
  PAYLOAD_TOO_LARGE: 'BERKAS_TERLALU_BESAR',
  YEAR_LOCKED: 'TAHUN_TERKUNCI',
  RATE_LIMITED: 'LAJU_TERLAMPAUI',
  CSRF: 'CSRF_TIDAK_SAH',
  NOT_IMPLEMENTED: 'BELUM_TERSEDIA',
  INTERNAL: 'GALAT_INTERNAL',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
