import { z } from 'zod';

export const CreateBoardSchema = z.object({
  name: z
    .string({ error: 'Informe o nome do quadro como texto.' })
    .trim()
    .min(1, 'O nome do quadro é obrigatório.')
    .max(100, 'O nome do quadro deve ter no máximo 100 caracteres.'),
});

export type CreateBoardInput = z.infer<typeof CreateBoardSchema>;
