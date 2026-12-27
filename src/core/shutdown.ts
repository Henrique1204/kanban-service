import type { Server } from 'node:http';
import type { Logger } from 'pino';

type ShutdownOptions = {
  timeoutMs?: number;
  closeResources?: () => Promise<void>;
};

export function registerShutdown(
  server: Server,
  logger: Logger,
  { timeoutMs = 10_000, closeResources }: ShutdownOptions = {},
) {
  let stopping = false;

  // Uma conexão ativa durante close() pode voltar ao estado keep-alive.
  server.prependListener('request', (_request, response) => {
    response.once('finish', () => {
      if (stopping) setImmediate(() => server.closeIdleConnections());
    });
  });

  function shutdown(signal: NodeJS.Signals) {
    if (stopping) return;
    stopping = true;
    logger.info({ signal }, 'Encerramento da API iniciado');

    const deadline = setTimeout(() => {
      logger.error({ timeoutMs }, 'Prazo de encerramento da API excedido');
      server.closeAllConnections();
      process.exit(1);
    }, timeoutMs);

    server.close(async (error) => {
      try {
        await closeResources?.();
        if (error) throw error;
        logger.info('API encerrada');
      } catch {
        logger.error('Falha ao encerrar a API');
        process.exitCode = 1;
      } finally {
        // Mantém o limite se algum recurso ainda sustentar o processo.
        deadline.unref();
      }
    });
  }

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
