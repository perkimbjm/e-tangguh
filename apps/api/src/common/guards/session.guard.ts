import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SESSION_COOKIE } from '../../modules/auth/csrf';
import { SessionService } from '../../modules/auth/session.service';
import type { AuthedRequest } from '../decorators/current-user.decorator';
import { PUBLIC_KEY } from '../decorators/roles.decorator';
import { Errors } from '../errors/api-exception';

/**
 * Guard global pertama: memuat sesi dari cookie. Rute non-publik tanpa sesi sah → 401.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    if (typeof token === 'string' && token.length > 0) {
      const found = await this.sessions.resolve(token);
      if (found) {
        req.user = found.user;
        req.sessionId = found.sessionId;
        req.sessionToken = token;
      }
    }
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;
    if (!req.user) throw Errors.unauthenticated();
    return true;
  }
}
