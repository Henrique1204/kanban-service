import { AppError } from '@core/errors/AppError';
import { rateLimit } from 'express-rate-limit';

export function createRateLimiter() {
  return rateLimit({
    windowMs: 60_000,
    limit: 100,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_request, _response, next) => next(new AppError(429)),
  });
}
