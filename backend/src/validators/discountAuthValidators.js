import { z } from 'zod';

const cleanNumber = z.preprocess((v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}, z.number());

export const solicitarDiscountAuthSchema = z.object({
  eventoId: z
    .union([z.string(), z.number()])
    .transform((v) => String(v ?? '').trim())
    .refine((v) => v.length > 0, 'Faltan datos requeridos (eventoId y solicitanteId)'),
  solicitanteId: z
    .union([z.string(), z.number()])
    .transform((v) => String(v ?? '').trim())
    .refine((v) => v.length > 0, 'Faltan datos requeridos (eventoId y solicitanteId)'),
  cotizacionId: z.union([z.string(), z.number(), z.null()]).optional(),
  tipoDescuento: z
    .string()
    .optional()
    .default('AMOUNT')
    .transform((v) => (String(v || 'AMOUNT').toUpperCase() === 'PERCENT' ? 'PERCENT' : 'AMOUNT')),
  valorDescuento: cleanNumber.optional().default(0),
  montoDescuento: cleanNumber.optional().default(0),
  eventoNombre: z.string().optional().nullable().default(''),
  eventoCliente: z.string().optional().nullable().default(''),
  eventoFecha: z.string().optional().nullable().default(''),
  eventoSalon: z.string().optional().nullable().default(''),
  eventoTotal: cleanNumber.optional().default(0),
});

export const cancelarDiscountAuthSchema = z.object({
  eventoId: z
    .union([z.string(), z.number()])
    .transform((v) => String(v ?? '').trim())
    .refine((v) => v.length > 0, 'eventoId requerido'),
  solicitanteId: z.union([z.string(), z.number(), z.null()]).optional().default(''),
});

export const responderDiscountAuthSchema = z.object({
  solicitudId: z.coerce.number().int().positive('Faltan datos'),
  autorizadorId: z
    .union([z.string(), z.number()])
    .transform((v) => String(v ?? '').trim())
    .refine((v) => v.length > 0, 'Faltan datos'),
  estado: z.enum(['aprobado', 'rechazado'], {
    errorMap: () => ({ message: 'Estado inválido' }),
  }),
  motivo: z.string().optional().nullable(),
});

export const userIdQuerySchema = z.object({
  userId: z.string().trim().optional().default(''),
});

export const eventoIdParamSchema = z.object({
  eventoId: z.string().trim().min(1, 'eventoId requerido').max(120),
});
