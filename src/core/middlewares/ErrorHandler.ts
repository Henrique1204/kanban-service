import { AppError } from '@core/errors/AppError';
import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  next,
) => {
  if (response.headersSent) return next(error);

  if (error instanceof ZodError) {
    response.status(400).json({
      error: {
        message: 'Dados inválidos.',
        code: 'VALIDATION_ERROR',
        issues: error.issues.map(({ path, message }) => ({ path, message })),
      },
    });
    return;
  }

  const { statusCode, message, code } =
    error instanceof AppError ? error : new AppError(500);
  response.status(statusCode).json({ error: { message, code } });
};
