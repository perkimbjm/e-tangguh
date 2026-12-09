import type { Role } from '@etangguh/shared';
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthedRequest } from '../decorators/current-user.decorator';
import { PUBLIC_KEY, ROLES_KEY } from '../decorators/roles.decorator';
import { Errors } from '../errors/api-exception';

/**
 * Default ditolak (Prinsip II): rute tanpa `@Roles` maupun `@Public` mengembalikan 403,
 * begitu pula peran yang tidak tercantum.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, targets)) return true;
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, targets);
    const user = ctx.switchToHttp().getRequest<AuthedRequest>().user;
    if (!roles || roles.length === 0 || !user || !roles.includes(user.role)) {
      throw Errors.forbidden();
    }
    return true;
  }
}
