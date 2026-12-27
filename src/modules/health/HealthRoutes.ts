import { Router } from 'express';
import type { HealthController } from './HealthController.ts';

export class HealthRoutes {
  readonly router = Router({ caseSensitive: true, strict: true });

  constructor(controller: HealthController) {
    // Evita as respostas automáticas do Express para HEAD e OPTIONS.
    this.router.all('/health', (request, response, next) => {
      if (request.method !== 'GET') return next();
      controller.getHealth(request, response);
    });
  }
}
