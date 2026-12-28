import { connectDatabase } from '@core/config/database';
import { env } from '@core/config/env';
import { createLogger } from '@core/config/logger';
import { registerShutdown } from '@core/shutdown';
import { App } from './App.ts';

const local = process.argv.includes('--local-env');
const logger = createLogger(local && env.NODE_ENV === 'development');

async function start() {
  const pool = await connectDatabase(env, logger);
  const app = new App({ local, logger, pool });
  if (pool) logger.info('Conexão com PostgreSQL verificada');

  const server = app.express.listen(env.PORT, '0.0.0.0', async (error) => {
    if (error) {
      logger.error({ port: env.PORT }, 'Falha ao iniciar a API');
      process.exitCode = 1;
      await pool?.end();
      return;
    }
    logger.info({ port: env.PORT }, 'Kanban API iniciada');
  });

  registerShutdown(server, logger, {
    closeResources: async () => {
      await pool?.end();
    },
  });
}

start().catch(() => {
  logger.error('Falha ao iniciar a API ou conectar ao PostgreSQL');
  process.exitCode = 1;
});
