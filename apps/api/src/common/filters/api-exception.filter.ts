import { ERROR_CODES, type ApiErrorBody } from '@etangguh/shared';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiException } from '../errors/api-exception';

const STATUS_DEFAULTS: Record<number, [string, string]> = {
  400: [ERROR_CODES.VALIDATION, 'Permintaan tidak sah'],
  401: [ERROR_CODES.UNAUTHENTICATED, 'Silakan masuk terlebih dahulu'],
  403: [ERROR_CODES.FORBIDDEN, 'Anda tidak berwenang mengakses sumber daya ini'],
  404: [ERROR_CODES.NOT_FOUND, 'Data tidak ditemukan'],
  409: [ERROR_CODES.CONFLICT, 'Data bertentangan dengan data yang sudah ada'],
  413: [ERROR_CODES.PAYLOAD_TOO_LARGE, 'Berkas terlalu besar'],
  423: [ERROR_CODES.YEAR_LOCKED, 'Tahun anggaran sudah final dan terkunci'],
  429: [ERROR_CODES.RATE_LIMITED, 'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.'],
  501: [ERROR_CODES.NOT_IMPLEMENTED, 'Fitur belum tersedia'],
};

interface PgError {
  code?: string;
  hint?: string;
  constraint?: string;
}

function pgErrorOf(err: unknown): PgError | undefined {
  // drizzle membungkus galat pg pada `cause`.
  const candidates = [err, (err as { cause?: unknown })?.cause];
  for (const c of candidates) {
    if (c && typeof c === 'object' && typeof (c as PgError).code === 'string') {
      const code = (c as PgError).code!;
      if (/^[0-9A-Z]{5}$/.test(code)) return c as PgError;
    }
  }
  return undefined;
}

function fromPg(pg: PgError): [number, ApiErrorBody] | undefined {
  if (pg.hint === 'spm_year_locked' || pg.code === '55000') {
    return [423, body(...STATUS_DEFAULTS[423]!)];
  }
  if (pg.code === '23505') return [409, body(...STATUS_DEFAULTS[409]!)];
  if (pg.code === '23514' || pg.code === '23502' || pg.code === '22P02' || pg.code === '22007') {
    return [400, body(ERROR_CODES.VALIDATION, 'Data tidak memenuhi aturan')];
  }
  if (pg.code === '23503') return [400, body(ERROR_CODES.VALIDATION, 'Data rujukan tidak ditemukan')];
  if (pg.code === '42501') return [403, body(...STATUS_DEFAULTS[403]!)];
  return undefined;
}

function body(code: string, message: string, fields?: Record<string, string>): ApiErrorBody {
  return { error: { code, message, ...(fields ? { fields } : {}) } };
}

/**
 * Filter galat global. Pesan dari pustaka (berbahasa Inggris atau memuat nilai masukan) tidak
 * pernah diteruskan ke klien maupun log, untuk mencegah kebocoran NIK/KK lewat pesan galat.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('ApiExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const [status, payload] = this.toResponse(exception);
    if (status >= 500) {
      const name = exception instanceof Error ? exception.name : typeof exception;
      const pg = pgErrorOf(exception);
      this.logger.error(`Galat internal: ${name}${pg?.code ? ` (pg ${pg.code})` : ''}`);
    }
    res.status(status).json(payload);
  }

  private toResponse(exception: unknown): [number, ApiErrorBody] {
    if (exception instanceof ApiException) {
      return [exception.getStatus(), exception.getResponse() as ApiErrorBody];
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const [code, message] = STATUS_DEFAULTS[status] ?? [ERROR_CODES.INTERNAL, 'Terjadi galat'];
      return [status, body(code, message)];
    }
    const pg = pgErrorOf(exception);
    const mapped = pg && fromPg(pg);
    if (mapped) return mapped;
    return [
      HttpStatus.INTERNAL_SERVER_ERROR,
      body(ERROR_CODES.INTERNAL, 'Terjadi galat pada server. Silakan coba lagi.'),
    ];
  }
}
