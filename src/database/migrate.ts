import { connectDatabase } from '../core/config/database.ts';
import { env } from '../core/config/env.ts';
import { createLogger } from '../core/config/logger.ts';
import { migrate } from './migrations.ts';

const logger = createLogger();

async function run() {
  const pool = await connectDatabase(env, logger);
  if (!pool) throw new Error('DATABASE_URL ausente');
  try {
    const applied = await migrate(pool);
    logger.info({ applied }, 'Migrations concluídas');
  } finally {
    await pool.end();
  }
}

run().catch(() => {
  logger.error(
    'Falha nas migrations. Verifique a conexão, os arquivos e o histórico do banco.',
  );
  process.exitCode = 1;
});
