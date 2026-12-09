import type { LoginInput, SessionUser } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { eq, or } from 'drizzle-orm';
import { DbService } from '../../db/db.module';
import { users } from '../../db/schema';
import { Errors } from '../../common/errors/api-exception';
import { ApiException } from '../../common/errors/api-exception';
import { AuditService, type RequestMeta } from '../audit/audit.service';
import { verifyAgainstDummy, verifyPassword } from './password';
import { SessionService } from './session.service';

const LOGIN_FAILED = 'Email/nomor ponsel atau kata sandi salah';

@Injectable()
export class AuthService {
  constructor(
    private readonly dbs: DbService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  async login(input: LoginInput, meta: RequestMeta) {
    const ident = input.identifier.trim();
    const [user] = await this.dbs.db
      .select()
      .from(users)
      .where(or(eq(users.email, ident.toLowerCase()), eq(users.phone, ident)))
      .limit(1);

    const ok = user ? await verifyPassword(user.passwordHash, input.password) : await verifyAgainstDummy(input.password);
    if (!user || !ok || !user.isActive) {
      // Identitas yang diketik tidak dicatat: dapat berupa data pribadi pihak lain.
      await this.audit.record({
        action: 'auth.login_gagal',
        entity: 'session',
        entityId: null,
        actor: user ? { id: user.id, role: user.role } : null,
        meta,
        detail: { alasan: !user ? 'akun_tidak_dikenal' : !ok ? 'kata_sandi_salah' : 'akun_nonaktif' },
      });
      throw new ApiException(401, 'MASUK_GAGAL', LOGIN_FAILED);
    }

    return this.dbs.transaction(async (tx) => {
      const session = await this.sessions.open(user.id, meta.ip, meta.userAgent);
      await tx.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
      await this.audit.record({
        action: 'auth.login',
        entity: 'session',
        entityId: user.id,
        actor: { id: user.id, role: user.role },
        meta,
      });
      const sessionUser: SessionUser = {
        id: user.id,
        email: user.email,
        phone: user.phone,
        role: user.role,
        kelurahanId: user.kelurahanId,
      };
      return { session, user: sessionUser };
    });
  }

  async logout(sessionId: string | undefined): Promise<void> {
    if (!sessionId) throw Errors.unauthenticated();
    await this.sessions.close(sessionId);
  }
}
