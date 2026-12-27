import { success } from '@core/http/responses';
import type { Request, Response } from 'express';

export class HealthController {
  getHealth(_request: Request, response: Response) {
    response.json(success({ status: 'ok' }));
  }
}
