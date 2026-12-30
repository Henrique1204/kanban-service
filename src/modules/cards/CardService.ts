import { AppError } from '@core/errors/AppError';
import { ColumnRepository } from '@modules/columns/ColumnRepository';
import type { Pool, PoolClient } from 'pg';
import { withTransaction } from '../../database/withTransaction.ts';
import { CardRepository } from './CardRepository.ts';
import type { CreateCard, UpdateCard } from './CardSchema.ts';
import { moveCard } from './MoveCard.ts';

function missingColumn() {
  return new AppError(404, 'Coluna não encontrada.', 'COLUMN_NOT_FOUND');
}
export class CardService {
  private readonly pool?: Pool;
  constructor(pool?: Pool) {
    this.pool = pool;
  }
  private async write<T>(
    operation: (cards: CardRepository, client: PoolClient) => Promise<T>,
  ) {
    if (!this.pool) throw new AppError(502);
    try {
      return await withTransaction(this.pool, (client) =>
        operation(new CardRepository(client), client),
      );
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(502);
    }
  }
  create(input: CreateCard) {
    return this.write(async (cards, client) => {
      const boardId = await new ColumnRepository(client).lockBoard(
        input.columnId,
        true,
      );
      if (!boardId || !(await cards.activeColumn(input.columnId, boardId)))
        throw missingColumn();
      return cards.append(input);
    });
  }
  update(id: string, input: UpdateCard) {
    return this.write(async (cards) => {
      const boardId = await cards.lockBoardForCard(id);
      const source = boardId && (await cards.currentColumn(id, boardId));
      if (!source)
        throw new AppError(404, 'Cartão não encontrado.', 'CARD_NOT_FOUND');
      const target = input.columnId ?? source;
      if (target === source && input.position === undefined)
        return cards.update(id, input);
      if (target !== source && !(await cards.activeColumn(target, boardId)))
        throw missingColumn();
      const position = await moveCard(
        cards,
        id,
        source,
        target,
        input.position,
      );
      return cards.update(id, { ...input, position });
    });
  }
}
