import { z } from 'zod';

const hasValue = (v) => v !== undefined && v !== null && String(v).trim().length > 0;

export const idParamSchema = z.object({
  id: z.string().trim().min(1, 'id requerido'),
});

export const categoriaParamSchema = z.object({
  categoria: z.string().trim().min(1, 'categoria requerida'),
});

export const categoriaItemParamsSchema = z.object({
  categoria: z.string().trim().min(1, 'categoria requerida'),
  id: z.string().trim().min(1, 'id requerido'),
});

export const segmentoParamSchema = z.object({
  idSegmento: z.string().trim().min(1, 'ID o nombre del segmento es requerido'),
});

export const createHabitacionSchema = z
  .object({
    nombre_huesped: z
      .string({ required_error: 'El nombre del huésped es obligatorio' })
      .trim()
      .min(1, 'El nombre del huésped es obligatorio'),
    fecha_check_in: z
      .string({ required_error: 'Las fechas de check-in y check-out son obligatorias' })
      .trim()
      .min(1, 'Las fechas de check-in y check-out son obligatorias'),
    fecha_check_out: z
      .string({ required_error: 'Las fechas de check-in y check-out son obligatorias' })
      .trim()
      .min(1, 'Las fechas de check-in y check-out son obligatorias'),
    no_folio: z
      .union([z.string(), z.number()], { required_error: 'El número de folio es obligatorio' })
      .refine(hasValue, 'El número de folio es obligatorio'),
    id_vendedor: z.union([z.string(), z.number(), z.null()]).optional(),
    vendedor_nombre: z.string().optional().nullable(),
    id_medio_contacto: z.union([z.string(), z.number(), z.null()]).optional(),
    medio_contacto_nombre: z.string().optional().nullable(),
    id_tipo_cliente: z.union([z.string(), z.number(), z.null()]).optional(),
    tipo_cliente_nombre: z.string().optional().nullable(),
    id_forma_pago: z.union([z.string(), z.number(), z.null()]).optional(),
    forma_pago_nombre: z.string().optional().nullable(),
    modulo: z
      .union([z.string(), z.number()], { required_error: 'El módulo / sector es obligatorio' })
      .refine(hasValue, 'El módulo / sector es obligatorio'),
  })
  .passthrough()
  .refine(
    (b) => hasValue(b.id_vendedor) || hasValue(b.vendedor_nombre),
    'Debe seleccionar un vendedor asignado'
  )
  .refine(
    (b) => hasValue(b.id_medio_contacto) || hasValue(b.medio_contacto_nombre),
    'El medio de contacto es obligatorio'
  )
  .refine(
    (b) => hasValue(b.id_tipo_cliente) || hasValue(b.tipo_cliente_nombre),
    'El tipo de cliente es obligatorio'
  )
  .refine(
    (b) => hasValue(b.id_forma_pago) || hasValue(b.forma_pago_nombre),
    'La forma de pago es obligatoria'
  );

export const updateHabitacionSchema = z.object({}).passthrough();

export const registrarContactoSchema = z
  .object({
    tipo: z.string().optional().nullable(),
  })
  .optional()
  .default({});

export const createCatalogoItemSchema = z
  .object({
    nombre: z
      .string({ required_error: 'El nombre del elemento es requerido' })
      .trim()
      .min(1, 'El nombre del elemento es requerido'),
  })
  .passthrough();

export const updateCatalogoItemSchema = z.object({}).passthrough();

export const updateMetasSchema = z.object({
  mes: z
    .string({ required_error: 'El mes (YYYY-MM) es requerido' })
    .trim()
    .min(1, 'El mes (YYYY-MM) es requerido'),
  globalMonto: z.union([z.number(), z.string()]).optional(),
  vendedoresMetas: z
    .array(
      z.object({
        id_usuario: z.union([z.string(), z.number()]).optional().nullable(),
        monto: z.union([z.number(), z.string()]).optional(),
      })
    )
    .optional(),
});
