import { AsyncLocalStorage } from 'node:async_hooks';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

export type Schema = typeof schema;
export type Database = NodePgDatabase<Schema>;
export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
export type DbOrTx = Database | Tx;

export function createPool(url: string): Pool {
  return new Pool({ connectionString: url, max: 10 });
}

export function createDb(pool: Pool): Database {
  return drizzle(pool, { schema });
}

const txStorage = new AsyncLocalStorage<Tx>();

/** Transaksi yang sedang berjalan pada konteks async ini, bila ada. */
export function activeTx(): Tx | undefined {
  return txStorage.getStore();
}

/**
 * Menjalankan `fn` dalam transaksi. Bila sudah berada dalam transaksi, `fn` ikut transaksi
 * itu (tanpa savepoint) sehingga audit dan perubahan data selalu commit bersama.
 */
export async function withTransaction<T>(db: Database, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const current = txStorage.getStore();
  if (current) return fn(current);
  return db.transaction((tx) => txStorage.run(tx, () => fn(tx)));
}
