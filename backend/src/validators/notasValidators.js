import { z } from 'zod';

export const notasOcupacionParamsSchema = z.object({
  idocupacion: z.string().trim().min(1, 'ID de ocupación inválido'),
});

export const notaIdParamsSchema = z.object({
  id: z.string().trim().min(1, 'ID de nota inválido'),
});

export const createNotaSchema = z.object({
  contenido: z.preprocess(
    (val) => (val === undefined || val === null ? '' : String(val)),
    z.string().refine((s) => s.trim().length > 0, 'El contenido es obligatorio')
  ),
  mencion_a_id: z.union([z.array(z.union([z.string(), z.number()])), z.string(), z.number(), z.null()]).optional(),
});

export const toggleReaccionSchema = z.object({
  reaccion: z.preprocess(
    (val) => (val === undefined || val === null ? '' : String(val).trim()),
    z.string().min(1, 'Reacción requerida')
  ),
});
