import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../../config/env';
import { CSRF_HEADER, verifyCsrfToken } from '../../modules/auth/csrf';
import type { AuthedRequest } from '../decorators/current-user.decorator';
import { Errors } from '../errors/api-exception';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Permintaan pengubah dari sesi yang masuk wajib menyertakan token CSRF terikat sesi. */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(@Inject(ENV) private readonly env: Env) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    if (SAFE_METHODS.has(req.method) || !req.sessionToken) return true;
    const header = req.headers[CSRF_HEADER];
    if (typeof header !== 'string' || !verifyCsrfToken(this.env.SESSION_SECRET, req.sessionToken, header)) {
      throw Errors.csrf();
    }
    return true;
  }
}
