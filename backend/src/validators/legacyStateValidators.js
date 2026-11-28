import { z } from 'zod';

export const putLegacyStateSchema = z.object({
  state: z.record(z.string(), z.any(), {
    required_error: 'Body invalido. Use { state: {...} }.',
    invalid_type_error: 'Body invalido. Use { state: {...} }.',
  }),
});
