import { z } from 'zod';

const requiredIdStr = (message) =>
  z
    .union([z.string(), z.number()], { required_error: message })
    .transform((v) => String(v ?? '').trim())
    .refine((v) => v.length > 0, message);

export const createInformeSchema = z.object({
  id_ocupacion: requiredIdStr('El id_ocupacion es obligatorio'),
});

export const informeByEventQuerySchema = z.object({
  fecha: z
    .string({ required_error: 'La fecha del evento es requerida' })
    .trim()
    .min(1, 'La fecha del evento es requerida'),
  nombre: z.string().optional(),
  salon: z.string().optional(),
});

export const updateInformeSchema = z
  .object({
    fecha_creacion: z.string().trim().min(1).optional(),
  })
  .refine((data) => Boolean(data.fecha_creacion), 'No hay campos para actualizar');

export const createInformeDiaSchema = z.object({
  informe_id: z.coerce.number().int().positive('informe_id requerido'),
  fecha_evento: z.string().trim().min(1, 'fecha_evento requerida'),
  menu_id: z.union([z.number(), z.string(), z.null()]).optional(),
  descripcion_montaje: z.any().optional(),
  comentario_menu: z.string().optional().nullable(),
});

const diaMenuItemInputSchema = z
  .object({
    menu_item_id: z.union([z.number(), z.string(), z.null()]).optional(),
    ingrediente_id: z.union([z.number(), z.string()]),
    opcion_id: z.union([z.number(), z.string(), z.null()]).optional(),
    metodo_preparacion: z.string().optional().nullable(),
    cantidad_total: z.union([z.number(), z.string(), z.null()]).optional(),
    notas: z.string().optional().nullable(),
  })
  .passthrough();

export const saveDiaMenuDetalleSchema = z.object({
  items: z.array(diaMenuItemInputSchema, {
    required_error: 'Se requiere un array "items"',
    invalid_type_error: 'Se requiere un array "items"',
  }),
});

export const updateDiaMenuItemSchema = z
  .object({
    notas: z.union([z.string(), z.null()]).optional(),
    cantidad_total: z.union([z.number(), z.string(), z.null()]).optional(),
  })
  .refine(
    (data) => data.notas !== undefined || data.cantidad_total !== undefined,
    'Se requiere "notas" o "cantidad_total"'
  );

const resolutionItemSchema = z
  .object({
    informeId: z.union([z.number(), z.string()]).optional(),
    action: z.string().optional(),
    targetSlotId: z.union([z.string(), z.number(), z.null()]).optional(),
    targetSalon: z.string().optional().nullable(),
    targetHorario: z.string().optional().nullable(),
    targetFecha: z.string().optional().nullable(),
    sourceFecha: z.string().optional().nullable(),
    diaId: z.union([z.number(), z.string(), z.null()]).optional(),
  })
  .passthrough();

export const resolveConflictsSchema = z.object({
  eventId: z.union([z.string(), z.number(), z.null()]).optional(),
  resolutions: z.array(resolutionItemSchema).optional().default([]),
});

export const reassignSlotSchema = z.object({
  targetSlotId: requiredIdStr('targetSlotId es requerido'),
  targetSalon: z.string().optional().nullable(),
  targetHorario: z.string().optional().nullable(),
  targetFecha: z.string().optional().nullable(),
  sourceFecha: z.string().optional().nullable(),
  diaId: z.union([z.number(), z.string(), z.null()]).optional(),
});
