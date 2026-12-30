import { body } from '@core/http/jsonBody';
import { ResourceIdSchema } from '@core/http/ResourceIdSchema';
import { success } from '@core/http/responses';
import type { Router } from 'express';
import { CreateCardSchema, UpdateCardSchema } from './CardSchema.ts';
import type { CardService } from './CardService.ts';

export function cardRoutes(router: Router, service: CardService) {
  router.post('/cards', body, async (req, res) => {
    res
      .status(201)
      .json(success(await service.create(CreateCardSchema.parse(req.body))));
  });
  router.patch('/cards/:id', body, async (req, res) => {
    res.json(
      success(
        await service.update(
          ResourceIdSchema.parse(req.params.id),
          UpdateCardSchema.parse(req.body),
        ),
      ),
    );
  });
}
