import { Global, Inject, Injectable, Module, type OnModuleDestroy } from '@nestjs/common';
import type { Pool } from 'pg';
import { ENV, type Env } from '../config/env';
import {
  activeTx,
  createDb,
  createPool,
  withTransaction,
  type Database,
  type DbOrTx,
  type Tx,
} from './client';

export const PG_POOL = Symbol('PG_POOL');

@Injectable()
export class DbService implements OnModuleDestroy {
  readonly root: Database;

  constructor(@Inject(PG_POOL) private readonly pool: Pool) {
    this.root = createDb(pool);
  }

  /** Transaksi aktif bila ada, selain itu koneksi biasa. */
  get db(): DbOrTx {
    return activeTx() ?? this.root;
  }

  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return withTransaction(this.root, fn);
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}

@Global()
@Module({
  providers: [
    { provide: PG_POOL, inject: [ENV], useFactory: (env: Env) => createPool(env.DATABASE_URL) },
    DbService,
  ],
  exports: [DbService, PG_POOL],
})
export class DbModule {}
