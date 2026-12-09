import type { SessionUser } from '@etangguh/shared';
import { Inject, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { ENV, type Env } from '../../config/env';
import { hashSessionToken } from './csrf';
import { SessionRepository } from './session.repository';

@Injectable()
export class SessionService {
  constructor(
    private readonly repo: SessionRepository,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async open(userId: string, ip: string | null, userAgent: string | null) {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + this.env.SESSION_TTL_HOURS * 3600_000);
    await this.repo.create({ tokenHash: hashSessionToken(token), userId, expiresAt, ip, userAgent });
    return { token, expiresAt };
  }

  resolve(token: string): Promise<{ sessionId: string; user: SessionUser } | null> {
    return this.repo.findActive(hashSessionToken(token));
  }

  close(sessionId: string): Promise<void> {
    return this.repo.delete(sessionId);
  }

  closeAllForUser(userId: string): Promise<void> {
    return this.repo.deleteForUser(userId);
  }
}
