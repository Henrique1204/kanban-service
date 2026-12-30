import { body } from '@core/http/jsonBody';
import type { Router } from 'express';
import type { BoardController } from './BoardController.ts';

export function boardRoutes(router: Router, controller: BoardController) {
  router.route('/boards').get(controller.list).post(body, controller.create);
  router
    .route('/boards/:id')
    .get(controller.find)
    .patch(body, controller.rename);
}
