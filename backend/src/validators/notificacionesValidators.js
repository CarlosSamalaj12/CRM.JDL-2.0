import { z } from 'zod';

export const getNotificacionesQuerySchema = z.object({
  solo_no_leidas: z.string().optional(),
});

export const notificacionIdParamsSchema = z.object({
  id: z.string().trim().min(1, 'ID de notificación inválido'),
});
