import { z } from 'zod';

export const ALLOWED_CRM_STATUSES = new Set([
  'Pre reserva',
  'Reserva sin Cotizacion',
  '1er Cotizacion',
  'Seguimiento',
  'Lista de Espera',
  'Confirmado',
  'Cancelado',
  'Mantenimiento',
  'Mantenimiento Realizado',
  'Perdido',
  'Realizado',
]);

export const NUMERIC_STATUS_MAP = {
  4: 'Confirmado',
  7: 'Pre reserva',
  8: 'Mantenimiento',
};

export const eventIdParamSchema = z.object({
  id: z.string().trim().min(1, 'ID de evento requerido'),
});

export const eventReminderParamsSchema = z.object({
  id: z.string().trim().min(1, 'ID de evento requerido'),
  reminderId: z.string().trim().min(1, 'ID de recordatorio requerido'),
});

export const checkConflictsSchema = z
  .object({
    slots: z.array(z.any()).optional(),
    excludeEventId: z.union([z.string(), z.number(), z.null()]).optional(),
    excludeGroupId: z.union([z.string(), z.number(), z.null()]).optional(),
  })
  .passthrough();

export const updateEventStatusSchema = z
  .object({
    estatus: z.union([z.number(), z.string(), z.null()]).optional(),
    status: z.union([z.string(), z.null()]).optional(),
    applyToGroup: z.boolean().optional(),
  })
  .passthrough()
  .superRefine((data, ctx) => {
    const { estatus, status } = data;
    if (estatus !== undefined && estatus !== null && estatus !== '') {
      if (![4, 7, 8].includes(Number(estatus))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['estatus'],
          message:
            'Estatus inválido. Debe ser 4 (Confirmado), 7 (Pre-reserva) u 8 (Mantenimiento)',
        });
      }
      return;
    }

    if (status !== undefined && status !== null && String(status).trim()) {
      const cleanStatus = String(status).trim();
      if (!ALLOWED_CRM_STATUSES.has(cleanStatus)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['status'],
          message: `Estatus inválido: "${cleanStatus}"`,
        });
      }
      return;
    }

    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['status'],
      message: 'Debe indicar estatus o status.',
    });
  });

export const updateEventQuoteSchema = z
  .object({
    quote: z
      .object(
        {},
        {
          required_error: 'Objeto quote requerido',
          invalid_type_error: 'Objeto quote requerido',
        }
      )
      .passthrough(),
    status: z.union([z.string(), z.null()]).optional(),
  })
  .passthrough();

export const createEventSchema = z.object({}).passthrough();

export const updateEventSchema = z.object({}).passthrough();

export const createEventHistorySchema = z
  .object({
    change: z.string().optional().nullable(),
    changeDescription: z.string().optional().nullable(),
    actorUserId: z.union([z.string(), z.number(), z.null()]).optional(),
    actorName: z.string().optional().nullable(),
  })
  .passthrough()
  .refine((data) => Boolean(String(data.change || data.changeDescription || '').trim()), {
    message: 'Descripción del cambio requerida',
    path: ['change'],
  });

export const createEventReminderSchema = z
  .object({
    id: z.union([z.string(), z.number()]).optional(),
    date: z.string().optional().nullable(),
    time: z.string().optional().nullable(),
    channel: z.string().optional().nullable(),
    notes: z.string().optional().nullable(),
    createdBy: z.union([z.string(), z.number(), z.null()]).optional(),
  })
  .passthrough();

export const updateEventReminderSchema = z
  .object({
    date: z.string().optional().nullable(),
    time: z.string().optional().nullable(),
    channel: z.string().optional().nullable(),
    notes: z.string().optional().nullable(),
  })
  .passthrough();

export const toggleEventReminderSchema = z
  .object({
    finalizado: z.union([z.boolean(), z.number()]).optional(),
  })
  .passthrough();

export const saveEventChecklistSchema = z
  .object({
    checklist: z
      .object(
        {},
        {
          required_error: 'Objeto checklist requerido',
          invalid_type_error: 'Objeto checklist requerido',
        }
      )
      .passthrough(),
  })
  .passthrough();
