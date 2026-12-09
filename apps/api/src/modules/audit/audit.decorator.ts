import { SetMetadata } from '@nestjs/common';

export const AUDIT_KEY = 'etg:audit';

export interface AuditMeta {
  action: string;
  entity: string;
}

/**
 * Menandai rute "Audit: ya". Handler dijalankan dalam satu transaksi bersama penulisan entri
 * audit, sehingga setiap permintaan berhasil menghasilkan tepat satu entri.
 */
export const Audit = (action: string, entity: string) =>
  SetMetadata(AUDIT_KEY, { action, entity } satisfies AuditMeta);
