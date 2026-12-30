import { body } from '@core/http/jsonBody';
import { ResourceIdSchema } from '@core/http/ResourceIdSchema';
import { success } from '@core/http/responses';
import type { Router } from 'express';
import { CreateColumnSchema, UpdateColumnSchema } from './ColumnSchema.ts';
import type { ColumnService } from './ColumnService.ts';

export function columnRoutes(router: Router, service: ColumnService) {
  router.post('/columns', body, async (req, res) => {
    res
      .status(201)
      .json(success(await service.create(CreateColumnSchema.parse(req.body))));
  });
  router.patch('/columns/:id', body, async (req, res) => {
    res.json(
      success(
        await service.update(
          ResourceIdSchema.parse(req.params.id),
          UpdateColumnSchema.parse(req.body),
        ),
      ),
    );
  });
  router.delete('/columns/:id', async (req, res) => {
    await service.deactivate(ResourceIdSchema.parse(req.params.id));
    res.status(204).end();
  });
}
