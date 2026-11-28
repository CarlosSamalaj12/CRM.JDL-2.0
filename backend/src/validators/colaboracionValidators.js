import { z } from 'zod';

export const informeIdParamSchema = z.object({
  id: z.string().trim().min(1, 'id requerido'),
});

export const comentarioReaccionParamsSchema = z.object({
  id: z.string().trim().min(1, 'id requerido'),
  comentarioId: z.string().trim().min(1, 'comentarioId requerido'),
});

export const createComentarioSchema = z
  .object({
    contenido: z.string().optional().default(''),
    dia_id: z.union([z.string(), z.number(), z.null()]).optional(),
    mencion_a_id: z
      .union([z.array(z.union([z.string(), z.number()])), z.string(), z.number(), z.null()])
      .optional(),
    parent_id: z.union([z.string(), z.number(), z.null()]).optional(),
  })
  .passthrough();

export const toggleDestacadoSchema = z
  .object({
    dia_id: z.union([z.string(), z.number(), z.null()]).optional(),
    razon: z.string().optional().nullable(),
  })
  .passthrough()
  .optional()
  .default({});

export const toggleReaccionSchema = z
  .object({
    reaccion: z
      .string({ required_error: 'Reacción requerida' })
      .trim()
      .min(1, 'Reacción requerida'),
  })
  .passthrough();
