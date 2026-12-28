import { AppError } from '@core/errors/AppError';
import type { BoardRepository } from './BoardRepository.ts';
import type { CreateBoardInput } from './BoardSchema.ts';

export class BoardService {
  private readonly boards: BoardRepository;
  constructor(boards: BoardRepository) {
    this.boards = boards;
  }
  private required<T>(board: T | undefined) {
    if (!board)
      throw new AppError(404, 'Quadro não encontrado.', 'BOARD_NOT_FOUND');
    return board;
  }
  create(input: CreateBoardInput) {
    return this.boards.create(input.name);
  }
  list() {
    return this.boards.list();
  }
  async find(id: string) {
    return this.required(await this.boards.find(id));
  }
  async rename(id: string, input: CreateBoardInput) {
    return this.required(await this.boards.rename(id, input.name));
  }
}
