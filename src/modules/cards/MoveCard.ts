import { AppError } from '@core/errors/AppError';
import type { CardRepository } from './CardRepository.ts';

export async function moveCard(
  cards: CardRepository,
  id: string,
  source: string,
  target: string,
  position?: number,
) {
  const origin = await cards.orderedIds(source);
  const index = origin.indexOf(id);
  if (index < 0) throw new AppError(502);
  origin.splice(index, 1);
  const destination =
    source === target ? origin : await cards.orderedIds(target);
  const slot = position ?? destination.length;
  if (slot > destination.length)
    throw new AppError(400, 'Posição fora da coluna.', 'INVALID_POSITION');
  destination.splice(slot, 0, id);
  if (source !== target) await cards.reorder(source, origin);
  await cards.reorder(target, destination);
  return slot;
}
