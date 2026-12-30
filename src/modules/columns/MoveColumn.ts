import { AppError } from '@core/errors/AppError';
import type { ColumnRepository } from './ColumnRepository.ts';

export async function moveColumn(
  columns: ColumnRepository,
  boardId: string,
  id: string,
  position: number,
) {
  const ids = await columns.orderedIds(boardId);
  const current = ids.indexOf(id);
  if (current < 0) throw new AppError(502);
  if (position >= ids.length)
    throw new AppError(400, 'Posição fora do quadro.', 'INVALID_POSITION');
  ids.splice(current, 1);
  ids.splice(position, 0, id);
  await columns.reorder(boardId, ids);
}
