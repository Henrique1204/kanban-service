import { env } from '@core/config/env';
import { createLogger } from '@core/config/logger';
import { createDocsRoutes } from '@core/docs/DocsRoutes';
import { AppError } from '@core/errors/AppError';
import { errorHandler } from '@core/middlewares/ErrorHandler';
import { createRateLimiter } from '@core/middlewares/RateLimiter';
import { requestLogger } from '@core/middlewares/RequestLogger';
import { BoardController } from '@modules/boards/BoardController';
import { BoardRepository } from '@modules/boards/BoardRepository';
import { boardRoutes } from '@modules/boards/BoardRoutes';
import { BoardService } from '@modules/boards/BoardService';
import { cardRoutes } from '@modules/cards/CardRoutes';
import { CardService } from '@modules/cards/CardService';
import { columnRoutes } from '@modules/columns/ColumnRoutes';
import { ColumnService } from '@modules/columns/ColumnService';
import { HealthController } from '@modules/health/HealthController';
import { HealthRoutes } from '@modules/health/HealthRoutes';
import express from 'express';
import helmet from 'helmet';
import type { Pool } from 'pg';

export class App {
  readonly express = express();
  readonly v1 = express.Router({ caseSensitive: true, strict: true });

  constructor({
    mode = env.NODE_ENV,
    local = false,
    trustedProxies = env.TRUSTED_PROXY_IPS,
    logger = createLogger(),
    pool = undefined as Pool | undefined,
  } = {}) {
    this.express.set('env', mode);
    this.express.set('trust proxy', trustedProxies ?? []);
    this.express.enable('case sensitive routing');
    this.express.enable('strict routing');
    this.express.use(requestLogger(logger));
    this.express.use(
      helmet({
        strictTransportSecurity:
          mode === 'production' ? { includeSubDomains: false } : false,
      }),
    );

    const localDevelopment = local && mode === 'development';
    if (localDevelopment) {
      const healthRoutes = new HealthRoutes(new HealthController());
      this.express.use('/api', healthRoutes.router);
    }
    this.express.use(createRateLimiter());
    const boards = new BoardRepository(pool);
    boardRoutes(this.v1, new BoardController(new BoardService(boards)));
    columnRoutes(this.v1, new ColumnService(pool));
    cardRoutes(this.v1, new CardService(pool));
    this.express.use('/api/v1', this.v1);
    if (localDevelopment) {
      this.express.use('/api/docs', createDocsRoutes());
    }
    this.express.use(() => {
      throw new AppError(404, 'Not found');
    });
    this.express.use(errorHandler);
  }
}
