import type { Role } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { DbService } from '../../db/db.module';
import { auditLog } from '../../db/schema';

export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

export interface AuditEntry {
  action: string;
  entity: string;
  entityId: string | null;
  actor: { id: string; role: Role | string } | null;
  meta: RequestMeta;
  detail?: Record<string, unknown>;
}

export function requestMeta(req: Request): RequestMeta {
  return {
    ip: req.ip ?? null,
    userAgent: (req.headers['user-agent'] ?? '').slice(0, 300) || null,
  };
}

const FORBIDDEN_KEY = /(nik|(^|_)kk($|_)|no_kk|alamat|address|kesehatan|health|penyakit|darah|special_?needs|kebutuhan|password|sandi|token)/i;
const SIXTEEN_DIGITS = /\d{16}/;

/**
 * Membersihkan `detail` dari kunci atau nilai yang berpotensi data sensitif (Prinsip I).
 * Kunci terlarang dibuang; string berisi 16 digit beruntun disamarkan.
 */
export function sanitizeDetail(detail: Record<string, unknown> | undefined): Record<string, unknown> | null {
  if (!detail) return null;
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return SIXTEEN_DIGITS.test(v) ? '[disamarkan]' : v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(v)) {
        if (!FORBIDDEN_KEY.test(k)) out[k] = walk(val);
      }
      return out;
    }
    return v;
  };
  return walk(detail) as Record<string, unknown>;
}

@Injectable()
export class AuditService {
  constructor(private readonly dbs: DbService) {}

  /** Menulis entri audit dalam transaksi berjalan bila ada (commit/rollback bersama data). */
  async record(e: AuditEntry): Promise<void> {
    await this.dbs.db.insert(auditLog).values({
      actorUserId: e.actor?.id ?? null,
      actorRole: e.actor?.role ?? null,
      action: e.action,
      entity: e.entity,
      entityId: e.entityId,
      ip: e.meta.ip,
      userAgent: e.meta.userAgent,
      detail: sanitizeDetail(e.detail),
    });
  }
}
