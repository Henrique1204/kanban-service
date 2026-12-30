import { AppError } from '@core/errors/AppError';
import express, { type RequestHandler } from 'express';

const parse = express.json({ limit: '16kb' });
export const body: RequestHandler = (req, res, next) =>
  parse(req, res, (error) =>
    next(
      error
        ? new AppError(400, 'Corpo JSON inválido ou acima de 16 KB.')
        : undefined,
    ),
  );
