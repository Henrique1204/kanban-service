import { AppError } from '@core/errors/AppError';
import type { Pool } from 'pg';
import type { z } from 'zod';
import { withTransaction } from '../../database/withTransaction.ts';
import { ColumnRepository } from './ColumnRepository.ts';
import type { CreateColumnSchema, UpdateColumnSchema } from './ColumnSchema.ts';
import { moveColumn } from './MoveColumn.ts';

function missing() {
  return new AppError(404, 'Coluna não encontrada.', 'COLUMN_NOT_FOUND');
}

export class ColumnService {
  private readonly pool?: Pool;
  constructor(pool?: Pool) {
    this.pool = pool;
  }

  private async write<T>(operation: (columns: ColumnRepository) => Promise<T>) {
    if (!this.pool) throw new AppError(502);
    try {
      return await withTransaction(this.pool, (client) =>
        operation(new ColumnRepository(client)),
      );
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(502);
    }
  }

  create({ boardId, title }: z.infer<typeof CreateColumnSchema>) {
    return this.write(async (columns) => {
      if (!(await columns.lockBoard(boardId)))
        throw new AppError(404, 'Quadro não encontrado.', 'BOARD_NOT_FOUND');
      return columns.append(boardId, title);
    });
  }

  update(id: string, input: z.infer<typeof UpdateColumnSchema>) {
    return this.write(async (columns) => {
      const boardId = await columns.lockBoard(id, true);
      if (!boardId) throw missing();
      if (input.position !== undefined)
        await moveColumn(columns, boardId, id, input.position);
      const column = await columns.update(id, input.title);
      if (!column) throw missing();
      return column;
    });
  }

  deactivate(id: string) {
    return this.write(async (columns) => {
      if (
        !(await columns.lockBoard(id, true)) ||
        !(await columns.deactivate(id))
      )
        throw missing();
    });
  }
}
