import type { SessionUser } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { and, eq, gt, lt } from 'drizzle-orm';
import { DbService } from '../../db/db.module';
import { sessions, users } from '../../db/schema';

@Injectable()
export class SessionRepository {
  constructor(private readonly dbs: DbService) {}

  async create(input: {
    tokenHash: Buffer;
    userId: string;
    expiresAt: Date;
    ip: string | null;
    userAgent: string | null;
  }): Promise<string> {
    const [row] = await this.dbs.db.insert(sessions).values(input).returning({ id: sessions.id });
    return row!.id;
  }

  async findActive(tokenHash: Buffer): Promise<{ sessionId: string; user: SessionUser } | null> {
    const [row] = await this.dbs.db
      .select({
        sessionId: sessions.id,
        id: users.id,
        email: users.email,
        phone: users.phone,
        role: users.role,
        kelurahanId: users.kelurahanId,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(
        and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date()), eq(users.isActive, true)),
      )
      .limit(1);
    if (!row) return null;
    const { sessionId, ...user } = row;
    return { sessionId, user };
  }

  async delete(sessionId: string): Promise<void> {
    await this.dbs.db.delete(sessions).where(eq(sessions.id, sessionId));
  }

  async deleteForUser(userId: string): Promise<void> {
    await this.dbs.db.delete(sessions).where(eq(sessions.userId, userId));
  }

  async deleteExpired(): Promise<void> {
    await this.dbs.db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  }
}
