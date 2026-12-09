import type { CreateUserInput, Role, SessionUser } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { Errors } from '../../common/errors/api-exception';
import { DbService } from '../../db/db.module';
import { users } from '../../db/schema';
import { hashPassword } from '../auth/password';
import { SessionService } from '../auth/session.service';
import { RegionsRepository } from '../regions/regions.repository';

/** Peran yang boleh dikelola admin_bpbd; super_admin mengelola semua peran. */
const ADMIN_BPBD_MANAGES: Role[] = ['relawan', 'pengurus', 'pendata_kelurahan', 'operator_bpbd'];

const publicColumns = {
  id: users.id,
  email: users.email,
  phone: users.phone,
  role: users.role,
  kelurahanId: users.kelurahanId,
  isActive: users.isActive,
  lastLoginAt: users.lastLoginAt,
  createdAt: users.createdAt,
};

@Injectable()
export class UsersService {
  constructor(
    private readonly dbs: DbService,
    private readonly regions: RegionsRepository,
    private readonly sessions: SessionService,
  ) {}

  private assertCanManage(actor: SessionUser, role: Role): void {
    if (actor.role === 'super_admin') return;
    if (actor.role === 'admin_bpbd' && ADMIN_BPBD_MANAGES.includes(role)) return;
    throw Errors.forbidden('Anda tidak berwenang mengelola akun dengan peran ini');
  }

  list() {
    return this.dbs.db.select(publicColumns).from(users).orderBy(asc(users.createdAt));
  }

  async create(actor: SessionUser, input: CreateUserInput) {
    this.assertCanManage(actor, input.role);
    if (input.kelurahanId) {
      const region = await this.regions.findById(input.kelurahanId);
      if (!region || region.level !== 'kelurahan') {
        throw Errors.validation({ kelurahanId: 'Kelurahan tidak ditemukan' });
      }
    }
    const [row] = await this.dbs.db
      .insert(users)
      .values({
        email: input.email ?? null,
        phone: input.phone ?? null,
        passwordHash: await hashPassword(input.password),
        role: input.role,
        kelurahanId: input.kelurahanId ?? null,
        createdBy: actor.id,
      })
      .onConflictDoNothing()
      .returning(publicColumns);
    // Pesan konflik tidak menyebut kolom mana agar keberadaan akun lain tidak bocor.
    if (!row) throw Errors.conflict('Email atau nomor ponsel sudah dipakai akun lain');
    return row;
  }

  async setActive(actor: SessionUser, id: string, isActive: boolean) {
    if (actor.id === id) throw Errors.forbidden('Tidak dapat mengubah status akun sendiri');
    const [target] = await this.dbs.db.select(publicColumns).from(users).where(eq(users.id, id)).limit(1);
    if (!target) throw Errors.notFound('Akun tidak ditemukan');
    this.assertCanManage(actor, target.role);
    const [row] = await this.dbs.db
      .update(users)
      .set({ isActive })
      .where(eq(users.id, id))
      .returning(publicColumns);
    if (!isActive) await this.sessions.closeAllForUser(id);
    return row!;
  }
}
