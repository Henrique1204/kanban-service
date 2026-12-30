import { ResourceIdSchema } from '@core/http/ResourceIdSchema';
import { z } from 'zod';

const title = z
  .string()
  .trim()
  .min(1)
  .regex(/^[^\0]+$/);
const position = z.int32().nonnegative();
export const CreateColumnSchema = z.strictObject({
  boardId: ResourceIdSchema,
  title,
});
export const UpdateColumnSchema = z
  .strictObject({ title: title.optional(), position: position.optional() })
  .refine(
    (input) => input.title !== undefined || input.position !== undefined,
    'Informe title ou position.',
  );
export const ColumnSchema = z.object({
  id: ResourceIdSchema,
  boardId: ResourceIdSchema,
  title: z.string().min(1),
  position,
});
