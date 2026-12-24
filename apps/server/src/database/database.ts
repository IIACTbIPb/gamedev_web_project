import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { PACKAGE_ROOT } from '../common/package-root';
import type { Env } from '../config/env';

export type Database = PgDatabase<PgQueryResultHKT>;

export interface DatabaseConnection {
  db: Database;
  close: () => Promise<void>;
}

const MIGRATIONS = { migrationsFolder: join(PACKAGE_ROOT, 'drizzle') };
const OPTIONS = { casing: 'snake_case' } as const;

const connectPostgres = async (url: string): Promise<DatabaseConnection> => {
  const { Pool } = await import('pg');
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const { migrate } = await import('drizzle-orm/node-postgres/migrator');
  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, OPTIONS);
  await migrate(db, MIGRATIONS);
  return { db, close: () => pool.end() };
};

const connectPglite = async (dataDir: string): Promise<DatabaseConnection> => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  if (!dataDir.includes('://')) mkdirSync(dataDir, { recursive: true });
  const client = await PGlite.create(dataDir);
  const db = drizzle(client, OPTIONS);
  await migrate(db, MIGRATIONS);
  return { db, close: () => client.close() };
};

/** Подключается и сразу накатывает миграции. SQL в обоих случаях один — Postgres. */
export const connectDatabase = ({
  DATABASE_URL,
  PGLITE_DIR,
}: Pick<Env, 'DATABASE_URL' | 'PGLITE_DIR'>): Promise<DatabaseConnection> =>
  DATABASE_URL ? connectPostgres(DATABASE_URL) : connectPglite(PGLITE_DIR);

const UNIQUE_VIOLATION = '23505';

export const isUniqueViolation = (error: unknown): boolean => {
  if (!(error instanceof Error)) return false;
  if ('code' in error && error.code === UNIQUE_VIOLATION) return true;
  // Drizzle оборачивает ошибку драйвера в свою.
  return isUniqueViolation(error.cause);
};
