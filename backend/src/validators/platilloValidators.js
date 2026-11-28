import { z } from 'zod';

const hasValue = (v) => v !== undefined && v !== null && String(v).trim().length > 0;

export const platilloIdParamSchema = z.object({
  id: z.string().trim().min(1, 'id requerido'),
});

export const platilloParentParamSchema = z.object({
  platillo_id: z.string().trim().min(1, 'platillo_id requerido'),
});

export const componenteIdParamSchema = z.object({
  comp_id: z.string().trim().min(1, 'comp_id requerido'),
});

export const createPlatilloSchema = z
  .object({
    nombre_platillo: z
      .string({ required_error: 'El nombre del platillo es requerido' })
      .trim()
      .min(1, 'El nombre del platillo es requerido'),
    descripcion: z.string().optional().nullable(),
    precio_base: z.union([z.number(), z.string(), z.null()]).optional(),
    categoria_id: z.union([z.string(), z.number(), z.null()]).optional(),
  })
  .passthrough();

export const updatePlatilloSchema = z
  .object({
    nombre_platillo: z.string().optional(),
    descripcion: z.string().optional().nullable(),
    categoria_id: z.union([z.string(), z.number(), z.null()]).optional(),
    precio_base: z.union([z.number(), z.string(), z.null()]).optional(),
  })
  .passthrough();

export const addComponenteSchema = z
  .object({
    ingrediente_id: z
      .union([z.string(), z.number()], { required_error: 'ingrediente_id requerido' })
      .refine(hasValue, 'ingrediente_id requerido'),
    opcion_id: z.union([z.string(), z.number(), z.null()]).optional(),
    tipo_componente: z.string().optional().nullable(),
    cantidad: z.union([z.number(), z.string(), z.null()]).optional(),
    orden: z.union([z.number(), z.string(), z.null()]).optional(),
  })
  .passthrough();

export const updateComponenteSchema = z
  .object({
    opcion_id: z.union([z.string(), z.number(), z.null()]).optional(),
    cantidad: z.union([z.number(), z.string(), z.null()]).optional(),
    orden: z.union([z.number(), z.string(), z.null()]).optional(),
  })
  .passthrough();
