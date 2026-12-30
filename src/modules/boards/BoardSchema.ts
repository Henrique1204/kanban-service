import { ResourceIdSchema } from '@core/http/ResourceIdSchema';
import { BoardCardSchema } from '@modules/cards/CardSchema';
import { z } from 'zod';

export const CreateBoardSchema = z.strictObject({
  name: z
    .string({ error: 'Informe o nome do quadro como texto.' })
    .trim()
    .min(1, 'O nome do quadro é obrigatório.')
    .max(100, 'O nome do quadro deve ter no máximo 100 caracteres.')
    .refine(
      (name) =>
        !name.includes('\0') &&
        !/(?:;\s*(?:drop|delete|insert|update|alter|truncate|select)\b|['"]\s*(?:or|and)\s+['"\d]+\s*=|\bunion\s+(?:all\s+)?select\b)/i.test(
          name,
        ),
      'O nome contém uma sequência inválida.',
    ),
});

export type CreateBoardInput = z.infer<typeof CreateBoardSchema>;

export const BoardSchema = z.object({ id: ResourceIdSchema, name: z.string() });
const ColumnSchema = z.object({
  id: ResourceIdSchema,
  name: z.string(),
  position: z.int().nonnegative(),
  cards: z.array(BoardCardSchema),
});
export const BoardDetailsSchema = BoardSchema.extend({
  columns: z.array(ColumnSchema),
});
