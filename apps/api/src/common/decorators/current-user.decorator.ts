import type { SessionUser } from '@etangguh/shared';
import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export interface AuthedRequest extends Request {
  user?: SessionUser;
  sessionId?: string;
  sessionToken?: string;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): SessionUser | undefined =>
    ctx.switchToHttp().getRequest<AuthedRequest>().user,
);
