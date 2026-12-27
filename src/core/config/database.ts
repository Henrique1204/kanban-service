import { Pool } from 'pg';
import type { Logger } from 'pino';
import type { env } from './env.ts';

export async function connectDatabase(config: typeof env, logger: Logger) {
  if (!config.DATABASE_URL) return;

  const pool = new Pool({
    connectionString: config.DATABASE_URL,
    options: '-c timezone=UTC',
    ssl:
      config.NODE_ENV === 'production'
        ? { rejectUnauthorized: true }
        : undefined,
    connectionTimeoutMillis: 5000,
    statement_timeout: 5000,
  });
  pool.on('error', () =>
    logger.error('Conexão ociosa com PostgreSQL interrompida'),
  );

  try {
    await pool.query('SELECT 1');
    return pool;
  } catch (error) {
    await pool.end();
    throw error;
  }
}
