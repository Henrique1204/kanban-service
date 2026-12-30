import { ResourceIdSchema } from '@core/http/ResourceIdSchema';
import { z } from 'zod';

const text = z
  .string()
  .regex(/^[^\0]*$/, 'O texto não pode conter o caractere nulo.');
export const CreateCardSchema = z.strictObject({
  columnId: ResourceIdSchema,
  title: text.trim().min(1),
  description: text
    .nullable()
    .optional()
    .describe(
      'Markdown literal, inclusive espaços, quebras de linha e blocos SQL.',
    ),
  dueDate: z.iso
    .date()
    .refine((value) => !value.startsWith('0000'))
    .nullable()
    .optional(),
});
export const UpdateCardSchema = CreateCardSchema.partial()
  .extend({
    position: z.int32().nonnegative().optional(),
    closedAt: z.iso
      .datetime({ offset: true, precision: 3 })
      .refine((value) => !value.startsWith('0000'))
      .nullable()
      .optional(),
  })
  .refine(
    (input) => Object.keys(input).length > 0,
    'Informe pelo menos um campo.',
  );
export type CreateCard = z.infer<typeof CreateCardSchema>;
export type UpdateCard = z.infer<typeof UpdateCardSchema>;

export const BoardCardSchema = z.object({
  id: ResourceIdSchema,
  title: z.string(),
  description: z.string().nullable(),
  position: z.int().nonnegative(),
  createdAt: z.iso.datetime({ offset: true }),
  dueDate: z.iso.date().nullable(),
  closedAt: z.iso.datetime({ offset: true }).nullable(),
});
export const CardSchema = BoardCardSchema.extend({
  columnId: ResourceIdSchema,
});
