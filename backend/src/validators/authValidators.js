import { z } from 'zod';

export const loginBodySchema = z.object({
  userId: z
    .union([z.string(), z.number()], { required_error: 'Credenciales incompletas.' })
    .transform((v) => String(v ?? '').trim())
    .refine((v) => v.length > 0, 'Credenciales incompletas.'),
  password: z
    .string({ required_error: 'Credenciales incompletas.' })
    .min(1, 'Credenciales incompletas.'),
});

export const firebaseAuthBodySchema = z
  .object({
    idToken: z.string().trim().optional(),
    displayName: z.string().optional().nullable(),
    photoURL: z.string().optional().nullable(),
  })
  .optional()
  .default({});
