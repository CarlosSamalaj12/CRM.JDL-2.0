import { z } from 'zod';

const hasValue = (v) => v !== undefined && v !== null && String(v).trim().length > 0;

export const idParamSchema = z.object({
  id: z.string().trim().min(1, 'id requerido'),
});

export const createIngredienteSchema = z
  .object({
    nombre: z
      .string({ required_error: 'El nombre del ingrediente es requerido' })
      .trim()
      .min(1, 'El nombre del ingrediente es requerido'),
    tipo: z.string().optional().nullable(),
  })
  .passthrough();

export const updateIngredienteSchema = z
  .object({
    nombre: z.string().optional(),
    tipo: z.string().optional().nullable(),
  })
  .passthrough();

export const createOpcionIngredienteSchema = z
  .object({
    ingrediente_id: z
      .union([z.string(), z.number()], { required_error: 'ingrediente_id requerido' })
      .refine(hasValue, 'ingrediente_id requerido'),
    nombre_opcion: z
      .string({ required_error: 'El nombre de la opción es requerido' })
      .trim()
      .min(1, 'El nombre de la opción es requerido'),
  })
  .passthrough();

export const updateOpcionIngredienteSchema = z
  .object({
    nombre_opcion: z
      .string({ required_error: 'nombre_opcion requerido' })
      .trim()
      .min(1, 'nombre_opcion requerido'),
  })
  .passthrough();

export const createMenuSchema = z
  .object({
    nombre_menu: z
      .string({ required_error: 'El nombre del menú es requerido' })
      .trim()
      .min(1, 'El nombre del menú es requerido'),
    descripcion: z.string().optional().nullable(),
    categoria_id: z.union([z.string(), z.number(), z.null()]).optional(),
  })
  .passthrough();

export const updateMenuSchema = z
  .object({
    nombre_menu: z.string().optional(),
    descripcion: z.string().optional().nullable(),
    categoria_id: z.union([z.string(), z.number(), z.null()]).optional(),
  })
  .passthrough();

export const createMenuItemSchema = z
  .object({
    menu_id: z
      .union([z.string(), z.number()], { required_error: 'menu_id requerido' })
      .refine(hasValue, 'menu_id requerido'),
    ingrediente_id: z
      .union([z.string(), z.number()], { required_error: 'ingrediente_id requerido' })
      .refine(hasValue, 'ingrediente_id requerido'),
    opcion_id: z.union([z.string(), z.number(), z.null()]).optional(),
    cantidad: z.union([z.string(), z.number(), z.null()]).optional(),
  })
  .passthrough();

export const updateMenuItemSchema = z
  .object({
    opcion_id: z.union([z.string(), z.number(), z.null()]).optional(),
    cantidad: z.union([z.string(), z.number(), z.null()]).optional(),
  })
  .passthrough();

export const createCategoriaSchema = z
  .object({
    nombre: z
      .string({ required_error: 'El nombre de la categoría es requerido' })
      .trim()
      .min(1, 'El nombre de la categoría es requerido'),
  })
  .passthrough();

export const updateCategoriaSchema = z
  .object({
    nombre: z.string().optional(),
    activo: z.union([z.boolean(), z.number()]).optional(),
  })
  .passthrough();
