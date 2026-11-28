import { z } from 'zod';

export const eventoIdParamSchema = z.object({
  eventoId: z.string().trim().min(1, 'eventoId requerido'),
});

export const linkIdParamSchema = z.object({
  id: z.string().trim().min(1, 'id requerido'),
});

export const publicTokenParamSchema = z.object({
  token: z.string().trim().min(16, 'Token inválido'),
});

export const createPublicLinkBodySchema = z
  .object({
    templateIds: z
      .array(z.union([z.number(), z.string()]))
      .optional()
      .transform((arr) =>
        Array.isArray(arr) ? arr.map(Number).filter(Number.isFinite) : undefined
      ),
    expiresInDays: z.preprocess(
      (v) => (v === undefined || v === null || v === '' ? 30 : Number(v)),
      z
        .number()
        .refine(Number.isFinite, 'expiresInDays inválido')
        .transform((n) => Math.max(1, Math.min(365, Math.floor(n))))
    ),
  })
  .optional()
  .default({ expiresInDays: 30 });

const publicChecklistAnswerSchema = z.object({
  itemId: z.union([z.number(), z.string()]).optional(),
  id: z.union([z.number(), z.string()]).optional(),
  rating: z.union([z.string(), z.null()]).optional(),
  comentario: z.union([z.string(), z.null()]).optional(),
  comment: z.union([z.string(), z.null()]).optional(),
});

export const submitPublicChecklistBodySchema = z.object({
  submitterNombre: z
    .string({ required_error: 'Indica tu nombre para continuar.' })
    .trim()
    .min(1, 'Indica tu nombre para continuar.'),
  submitterContacto: z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => (v == null ? '' : String(v).trim())),
  notas: z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => (v == null ? '' : String(v).trim())),
  items: z
    .array(publicChecklistAnswerSchema, {
      required_error: 'No se recibieron respuestas.',
      invalid_type_error: 'No se recibieron respuestas.',
    })
    .min(1, 'No se recibieron respuestas.'),
});
