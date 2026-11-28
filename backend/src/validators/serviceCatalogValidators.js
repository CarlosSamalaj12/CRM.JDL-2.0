import { z } from 'zod';

export const numericIdParamSchema = z.object({
  id: z.coerce.number().int().positive('ID numérico válido requerido.'),
});

export const catSubParamSchema = z.object({
  catId: z.string().trim().min(1, 'ID de categoría requerido.'),
  subId: z.string().trim().min(1, 'ID de subcategoría requerido.'),
});

export const serviceIdParamSchema = z.object({
  id: z.string().trim().min(1, 'ID de servicio requerido.').max(255),
});

export const plantillaIdParamSchema = z.object({
  id: z.string().trim().min(1, 'ID de plantilla requerido.').max(255),
});

export const categoriaBodySchema = z.object({
  nombre: z
    .string({ required_error: 'El nombre de la categoría es obligatorio.' })
    .trim()
    .min(1, 'El nombre de la categoría es obligatorio.')
    .max(200),
});

export const activoBodySchema = z.object({
  activo: z.boolean({ required_error: 'El campo activo (booleano) es obligatorio.' }),
});

export const subcategoriaQuerySchema = z.object({
  categoria_id: z
    .string()
    .optional()
    .transform((v) => {
      if (v === undefined || v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
    }),
});

export const subcategoriaBodySchema = z.object({
  id_categoria: z.coerce.number().int().positive('ID de categoría válido requerido.'),
  nombre: z
    .string({ required_error: 'El nombre de la subcategoría es obligatorio.' })
    .trim()
    .min(1, 'El nombre de la subcategoría es obligatorio.')
    .max(500),
});

const singleServiceObjectSchema = z
  .object({
    id: z.string().optional().nullable(),
    name: z.string().trim().max(500).optional().default('Sin nombre'),
    price: z.coerce.number().finite().min(0).optional().default(0),
    description: z.string().optional().nullable().default(''),
    category: z.string().optional().nullable().default('General'),
    subcategory: z.string().optional().nullable().default(''),
    quantityMode: z.string().optional().nullable().default('MANUAL'),
    id_categoria: z.union([z.number(), z.string(), z.null()]).optional(),
    id_subcategoria: z.union([z.number(), z.string(), z.null()]).optional(),
    active: z.boolean().optional().default(true),
  })
  .passthrough();

export const servicioBodySchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== 'object') return raw;
    return raw.servicio || raw.service || raw;
  },
  singleServiceObjectSchema
);

export const serviciosBatchSchema = z.preprocess(
  (raw) => {
    if (Array.isArray(raw)) return { servicios: raw };
    if (raw && typeof raw === 'object') {
      return { servicios: raw.servicios || raw.services || [] };
    }
    return { servicios: [] };
  },
  z.object({
    servicios: z
      .array(singleServiceObjectSchema, { required_error: 'Lista de servicios vacía o inválida.' })
      .min(1, 'Lista de servicios vacía o inválida.'),
  })
);

export const plantillaBodySchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== 'object') return raw;
    return raw.plantilla || raw.template || raw;
  },
  z
    .object({
      id: z.string().optional().nullable(),
      name: z
        .string({ required_error: 'Nombre de plantilla requerido.' })
        .trim()
        .min(1, 'Nombre de plantilla requerido.')
        .max(255),
      active: z.boolean().optional().default(true),
      items: z.array(z.record(z.any())).optional().default([]),
    })
    .passthrough()
);
