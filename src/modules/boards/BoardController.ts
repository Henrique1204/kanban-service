import { ResourceIdSchema } from '@core/http/ResourceIdSchema';
import { success } from '@core/http/responses';
import type { RequestHandler } from 'express';
import { CreateBoardSchema } from './BoardSchema.ts';
import type { BoardService } from './BoardService.ts';

export class BoardController {
  private readonly service: BoardService;
  constructor(service: BoardService) {
    this.service = service;
  }
  create: RequestHandler = async (req, res) => {
    res
      .status(201)
      .json(
        success(await this.service.create(CreateBoardSchema.parse(req.body))),
      );
  };
  list: RequestHandler = async (_req, res) => {
    res.json(success(await this.service.list()));
  };
  find: RequestHandler = async (req, res) => {
    res.json(
      success(await this.service.find(ResourceIdSchema.parse(req.params.id))),
    );
  };
  rename: RequestHandler = async (req, res) => {
    res.json(
      success(
        await this.service.rename(
          ResourceIdSchema.parse(req.params.id),
          CreateBoardSchema.parse(req.body),
        ),
      ),
    );
  };
}
