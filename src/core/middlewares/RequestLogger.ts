import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import type { Logger } from 'pino';

export function requestLogger(logger: Logger): RequestHandler {
  return (request, response, next) => {
    const requestId = randomUUID();
    const start = performance.now();
    response.setHeader('X-Request-Id', requestId);
    response.once('close', () => {
      const aborted = !response.writableFinished;
      const statusCode = response.headersSent ? response.statusCode : undefined;
      const level =
        response.statusCode >= 500
          ? 'error'
          : aborted || response.statusCode >= 400
            ? 'warn'
            : 'info';

      // Registre apenas o padrão da rota, nunca a URL enviada pelo cliente.
      logger[level](
        {
          requestId,
          method: request.method,
          route: request.route?.path,
          statusCode,
          durationMs: Math.round((performance.now() - start) * 100) / 100,
        },
        aborted ? 'Requisição interrompida' : 'Requisição concluída',
      );
    });
    next();
  };
}
