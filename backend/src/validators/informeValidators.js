import { z } from 'zod';

const MAX_DECIMAL_10_2 = 99999999.99;
const MAX_TEXT_BYTES = 65535;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DECIMAL_STR_RE = /^-?\d+(\.\d+)?$/;

function isValidCalendarDate(dateStr) {
  if (!ISO_DATE_RE.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() + 1 === m &&
    dt.getUTCDate() === d
  );
}

const requiredIdStr = (message) =>
  z
    .union([z.string(), z.number()], { required_error: message })
    .transform((v) => String(v ?? '').trim())
    .refine((v) => v.length > 0, message);

function positiveIntSchema(message) {
  return z.preprocess(
    (val) => {
      if (typeof val === 'number') return val;
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (!/^\d+$/.test(trimmed)) return val;
        return Number(trimmed);
      }
      return val;
    },
    z
      .number({ required_error: message, invalid_type_error: message })
      .int(message)
      .positive(message)
      .refine((n) => Number.isSafeInteger(n), message)
  );
}

function nullablePositiveIntSchema(message) {
  return z.preprocess(
    (val) => {
      if (val === null || val === undefined) return null;
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (trimmed === '') return null;
        if (!/^\d+$/.test(trimmed)) return val;
        return Number(trimmed);
      }
      return val;
    },
    z
      .number({ invalid_type_error: message })
      .int(message)
      .positive(message)
      .refine((n) => Number.isSafeInteger(n), message)
      .nullable()
  );
}

const fechaEventoSchema = z
  .string({
    required_error: 'fecha_evento requerida',
    invalid_type_error: 'fecha_evento debe tener formato YYYY-MM-DD',
  })
  .trim()
  .refine(
    (v) => isValidCalendarDate(v),
    'fecha_evento debe ser una fecha válida en formato YYYY-MM-DD'
  );

const cantidadTotalSchema = z.preprocess(
  (val) => {
    if (val === null || val === undefined) return 0;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed === '') return 0;
      if (!DECIMAL_STR_RE.test(trimmed)) return val;
      return Number(trimmed);
    }
    return val;
  },
  z
    .number({ invalid_type_error: 'cantidad_total debe ser un número válido' })
    .finite('cantidad_total debe ser un número finito')
    .min(0, 'cantidad_total no puede ser negativa')
    .max(MAX_DECIMAL_10_2, `cantidad_total no puede exceder ${MAX_DECIMAL_10_2}`)
    .transform((n) => Math.round(n * 100) / 100)
);

const metodoPreparacionSchema = z
  .string({ invalid_type_error: 'metodo_preparacion debe ser texto' })
  .trim()
  .max(100, 'El método de preparación no puede exceder 100 caracteres')
  .transform((v) => (v.length > 0 ? v : null))
  .nullable();

const notasSchema = z
  .string({ invalid_type_error: 'notas debe ser texto' })
  .refine(
    (v) => Buffer.byteLength(v, 'utf8') <= MAX_TEXT_BYTES,
    'Las notas exceden el tamaño máximo permitido'
  )
  .transform((v) => (v.trim().length > 0 ? v : null))
  .nullable();

const comentarioMenuSchema = z
  .string({ invalid_type_error: 'comentario_menu debe ser texto' })
  .refine(
    (v) => Buffer.byteLength(v, 'utf8') <= MAX_TEXT_BYTES,
    'El comentario del menú excede el tamaño máximo permitido'
  )
  .transform((v) => (v.trim().length > 0 ? v : null))
  .nullable();

const descripcionMontajeSchema = z
  .preprocess((val) => {
    if (val === null || val === undefined) return null;
    if (typeof val === 'string') return val;
    if (typeof val === 'object') {
      try {
        return JSON.stringify(val);
      } catch {
        return val;
      }
    }
    return val;
  }, z.string({ invalid_type_error: 'descripcion_montaje inválida' }).nullable())
  .refine(
    (v) => v === null || Buffer.byteLength(v, 'utf8') <= MAX_TEXT_BYTES,
    'La configuración de montaje excede el tamaño máximo permitido'
  );

export const diaIdParamSchema = z.object({
  dia_id: positiveIntSchema('dia_id inválido'),
});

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
  informe_id: positiveIntSchema('informe_id requerido'),
  fecha_evento: fechaEventoSchema,
  menu_id: nullablePositiveIntSchema('menu_id inválido').optional().default(null),
  descripcion_montaje: descripcionMontajeSchema.optional().default(null),
  comentario_menu: comentarioMenuSchema.optional().default(null),
});

export const diaMenuItemInputSchema = z
  .object({
    menu_item_id: nullablePositiveIntSchema('menu_item_id inválido').optional().default(null),
    ingrediente_id: positiveIntSchema('ingrediente_id es obligatorio y debe ser un entero positivo'),
    ingrediente_nombre: z.string().max(255).optional().nullable(),
    opcion_id: nullablePositiveIntSchema('opcion_id inválido').optional().default(null),
    opcion_nombre: z.string().max(255).optional().nullable(),
    metodo_preparacion: metodoPreparacionSchema.optional().default(null),
    cantidad_total: cantidadTotalSchema.optional().default(0),
    notas: notasSchema.optional().default(null),
  })
  .passthrough();

export const saveDiaMenuDetalleSchema = z.object({
  items: z.array(diaMenuItemInputSchema, {
    required_error: 'Se requiere un array "items"',
    invalid_type_error: 'Se requiere un array "items"',
  }),
});

export const saveInformeCompletoDiaSchema = z.object({
  fecha_evento: fechaEventoSchema,
  menu_id: nullablePositiveIntSchema('menu_id inválido').optional().default(null),
  menu_nombre: z.string().max(255).optional().nullable(),
  descripcion_montaje: descripcionMontajeSchema.optional().default(null),
  comentario_menu: comentarioMenuSchema.optional().default(null),
  items: z.array(diaMenuItemInputSchema).optional().default([]),
});

export const saveInformeCompletoSchema = z.object({
  id_ocupacion: requiredIdStr('El id_ocupacion es obligatorio'),
  source_informe_id: nullablePositiveIntSchema('source_informe_id inválido').optional().default(null),
  dias: z
    .array(saveInformeCompletoDiaSchema, {
      required_error: 'Se requiere al menos un día para guardar el informe',
      invalid_type_error: 'El campo "dias" debe ser un arreglo',
    })
    .min(1, 'Debes incluir al menos un día con fecha válida para guardar el informe'),
});

export const updateDiaMenuItemSchema = z
  .object({
    notas: z.union([z.string(), z.null()]).optional(),
    cantidad_total: z.union([cantidadTotalSchema, z.null()]).optional(),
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
  targetPax: z.union([z.number(), z.string(), z.null()]).optional(),
  sourceFecha: z.string().optional().nullable(),
  sourceSalon: z.string().optional().nullable(),
  diaId: z.union([z.number(), z.string(), z.null()]).optional(),
  updateDayContent: z.boolean().optional(),
});
