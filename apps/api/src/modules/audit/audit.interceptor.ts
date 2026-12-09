import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { from, lastValueFrom, type Observable } from 'rxjs';
import { DbService } from '../../db/db.module';
import type { AuthedRequest } from '../../common/decorators/current-user.decorator';
import { AUDIT_KEY, type AuditMeta } from './audit.decorator';
import { AuditService, requestMeta } from './audit.service';

function entityIdOf(result: unknown, req: AuthedRequest): string | null {
  if (result && typeof result === 'object' && 'id' in result) {
    const id = (result as { id: unknown }).id;
    if (typeof id === 'string' || typeof id === 'number') return String(id);
  }
  const p = (req.params ?? {}) as Record<string, string | undefined>;
  return p.id ?? p.fy ?? null;
}

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly dbs: DbService,
    private readonly audit: AuditService,
  ) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const meta = this.reflector.get<AuditMeta | undefined>(AUDIT_KEY, ctx.getHandler());
    if (!meta) return next.handle();
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    return from(
      this.dbs.transaction(async () => {
        const result = await lastValueFrom(next.handle(), { defaultValue: undefined });
        await this.audit.record({
          action: meta.action,
          entity: meta.entity,
          entityId: entityIdOf(result, req),
          actor: req.user ? { id: req.user.id, role: req.user.role } : null,
          meta: requestMeta(req),
          detail: { method: req.method, route: req.route?.path as string | undefined },
        });
        return result;
      }),
    );
  }
}
