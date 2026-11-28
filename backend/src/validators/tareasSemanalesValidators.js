import { z } from 'zod';

const hasValue = (v) => v !== undefined && v !== null && String(v).trim().length > 0;

export const tareaIdParamSchema = z.object({
  id: z.string().trim().min(1, 'id requerido'),
});

export const ocupacionParamSchema = z.object({
  id_ocupacion: z.string().trim().min(1, 'id_ocupacion requerido'),
});

export const semanaParamSchema = z.object({
  semana_lunes: z.string().trim().min(1, 'semana_lunes requerido'),
});

export const createTareaSchema = z
  .object({
    semana_lunes: z.string().optional().nullable(),
    fecha_tarea: z.string().optional().nullable(),
    contenido: z
      .string({ required_error: 'usuario_id y contenido son requeridos' })
      .trim()
      .min(1, 'usuario_id y contenido son requeridos'),
    usuario_id: z
      .union([z.string(), z.number()], { required_error: 'usuario_id y contenido son requeridos' })
      .refine(hasValue, 'usuario_id y contenido son requeridos'),
    usuario_nombre: z.string().optional().nullable(),
    id_ocupacion: z.union([z.string(), z.number(), z.null()]).optional(),
    equipo_id: z.union([z.string(), z.number(), z.null()]).optional(),
    prioridad: z.string().optional().nullable(),
    solo_personal: z.boolean().optional(),
  })
  .passthrough();

export const updateTareaSchema = z
  .object({
    contenido: z.string().optional(),
    completada: z.union([z.boolean(), z.number()]).optional(),
    no_realizado: z.union([z.boolean(), z.number()]).optional(),
    id_ocupacion: z.union([z.string(), z.number(), z.null()]).optional(),
    prioridad: z.string().optional().nullable(),
    fecha_tarea: z.string().optional().nullable(),
    semana_lunes: z.string().optional().nullable(),
    equipo_id: z.union([z.string(), z.number(), z.null()]).optional(),
    solo_personal: z.boolean().optional(),
    usuario_id: z.union([z.string(), z.number(), z.null()]).optional(),
    usuario_nombre: z.string().optional().nullable(),
  })
  .passthrough();

export const deleteTareaBodySchema = z
  .object({
    usuario_id: z.union([z.string(), z.number(), z.null()]).optional(),
    usuario_nombre: z.string().optional().nullable(),
  })
  .passthrough()
  .optional()
  .default({});

export const logHistorialSchema = z
  .object({
    tarea_id: z
      .union([z.string(), z.number()], {
        required_error: 'tarea_id, accion y usuario_id son requeridos',
      })
      .refine(hasValue, 'tarea_id, accion y usuario_id son requeridos'),
    accion: z
      .string({ required_error: 'tarea_id, accion y usuario_id son requeridos' })
      .trim()
      .min(1, 'tarea_id, accion y usuario_id son requeridos'),
    usuario_id: z
      .union([z.string(), z.number()], {
        required_error: 'tarea_id, accion y usuario_id son requeridos',
      })
      .refine(hasValue, 'tarea_id, accion y usuario_id son requeridos'),
    contenido_previo: z.string().optional().nullable(),
    contenido_nuevo: z.string().optional().nullable(),
    usuario_nombre: z.string().optional().nullable(),
  })
  .passthrough();
