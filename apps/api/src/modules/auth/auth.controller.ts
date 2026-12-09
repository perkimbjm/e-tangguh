import { loginSchema, type LoginInput, type MeResponse, type SessionUser } from '@etangguh/shared';
import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { ENV, type Env } from '../../config/env';
import { type AuthedRequest, CurrentUser } from '../../common/decorators/current-user.decorator';
import { ANY_SIGNED_IN, Public, Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { Audit } from '../audit/audit.decorator';
import { requestMeta } from '../audit/audit.service';
import { AuthService } from './auth.service';
import { SESSION_COOKIE, csrfTokenFor } from './csrf';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Post('login')
  @Public()
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ login: {} })
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MeResponse> {
    const { session, user } = await this.auth.login(body, requestMeta(req));
    res.cookie(SESSION_COOKIE, session.token, {
      httpOnly: true,
      secure: this.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      expires: session.expiresAt,
    });
    return { user, csrfToken: csrfTokenFor(this.env.SESSION_SECRET, session.token) };
  }

  @Post('logout')
  @Roles(...ANY_SIGNED_IN)
  @Audit('auth.logout', 'session')
  @HttpCode(204)
  async logout(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(req.sessionId);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
  }

  @Get('me')
  @Roles(...ANY_SIGNED_IN)
  me(@CurrentUser() user: SessionUser, @Req() req: AuthedRequest): MeResponse {
    return { user, csrfToken: csrfTokenFor(this.env.SESSION_SECRET, req.sessionToken!) };
  }
}
