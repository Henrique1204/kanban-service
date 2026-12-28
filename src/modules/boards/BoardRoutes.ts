import { AppError } from '@core/errors/AppError';
import express, { type RequestHandler, type Router } from 'express';
import type { BoardController } from './BoardController.ts';

const parse = express.json({ limit: '16kb' });
const body: RequestHandler = (req, res, next) =>
  parse(req, res, (error) =>
    next(
      error
        ? new AppError(400, 'Corpo JSON inválido ou acima de 16 KB.')
        : undefined,
    ),
  );

export function boardRoutes(router: Router, controller: BoardController) {
  router.route('/boards').get(controller.list).post(body, controller.create);
  router
    .route('/boards/:id')
    .get(controller.find)
    .patch(body, controller.rename);
}
