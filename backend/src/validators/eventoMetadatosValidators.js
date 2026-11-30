import { z } from 'zod';

export const metadatosParamsSchema = z.object({
  id: z.string().trim().min(1, 'ID de ocupación inválido'),
});

export const saveMetadatosSchema = z.object({
  desayunos: z.coerce.number().int().min(0).optional().default(0),
  habitaciones: z.coerce.number().int().min(0).optional().default(0),
  tiene_alertas: z.union([z.boolean(), z.number(), z.string()]).optional(),
  alertas_text: z.string().nullable().optional(),
});
