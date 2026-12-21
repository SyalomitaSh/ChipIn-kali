import { z } from 'zod';

export const groupIdParamsSchema = z.object({
  groupId: z.string().uuid('ID grup tidak valid'),
});
