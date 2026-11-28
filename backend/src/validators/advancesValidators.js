import { z } from 'zod';

const optionalStr = z
  .union([z.string(), z.number(), z.null()])
  .optional()
  .transform((v) => (v == null ? '' : String(v).trim()));

const positiveAmount = z.preprocess(
  (v) => Number(v || 0),
  z
    .number({ invalid_type_error: 'El monto del anticipo debe ser mayor a 0.' })
    .refine((n) => Number.isFinite(n) && n > 0, 'El monto del anticipo debe ser mayor a 0.')
);

export const advanceIdParamSchema = z.object({
  id: z.string().trim().min(1, 'id requerido'),
});

export const eventIdParamSchema = z.object({
  eventId: z.string().trim().min(1, 'eventId requerido.'),
});

export const eventAdvanceParamsSchema = z.object({
  eventId: z.string().trim().min(1, 'eventId y advanceId requeridos.'),
  advanceId: z.string().trim().min(1, 'eventId y advanceId requeridos.'),
});

export const createAdvanceBodySchema = z.object({
  id: optionalStr,
  amount: positiveAmount,
  date: optionalStr,
  paymentType: optionalStr.transform((v) => v || 'Efectivo'),
  voucherNumber: optionalStr,
  description: optionalStr,
  createdByUserId: optionalStr,
  createdByName: optionalStr,
  createdAt: optionalStr,
  evidenceDataUrl: optionalStr,
  evidenceName: optionalStr,
  evidenceType: optionalStr,
});

export const updateAdvanceBodySchema = z.object({
  amount: positiveAmount,
  date: optionalStr,
  paymentType: optionalStr.transform((v) => v || 'Efectivo'),
  voucherNumber: optionalStr,
  description: optionalStr,
  actorId: optionalStr,
  editedByUserId: optionalStr,
  actorName: optionalStr,
  editedByName: optionalStr,
  evidenceDataUrl: optionalStr,
  evidenceName: optionalStr,
  evidenceType: optionalStr,
  removeEvidence: z.boolean().optional().default(false),
});

export const deleteAdvanceBodySchema = z
  .object({
    actorId: optionalStr,
    actorName: optionalStr,
    reason: optionalStr,
  })
  .optional()
  .default({});
