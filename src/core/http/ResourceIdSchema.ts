import { z } from 'zod';

export const ResourceIdSchema = z.uuidv4({
  error: 'Informe um identificador UUID v4 válido.',
});
