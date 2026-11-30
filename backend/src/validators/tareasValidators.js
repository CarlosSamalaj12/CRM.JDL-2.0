import { z } from 'zod';

export const tareasOcupacionParamsSchema = z.object({
  id_ocupacion: z.string().trim().min(1, 'id_ocupacion requerido'),
});

export const tareaIdParamsSchema = z.object({
  id: z.string().trim().min(1, 'ID de tarea inválido'),
});

export const getTareasUsuarioQuerySchema = z.object({
  usuario_id: z.preprocess(
    (val) => (val === undefined || val === null ? '' : String(val).trim()),
    z.string().min(1, 'usuario_id es requerido')
  ),
});

export const createTareaSchema = z.object({
  usuario_id: z.preprocess(
    (val) => (val === undefined || val === null ? '' : String(val).trim()),
    z.string().min(1, 'usuario_id y contenido son requeridos')
  ),
  usuario_nombre: z.string().nullable().optional(),
  contenido: z.preprocess(
    (val) => (val === undefined || val === null ? '' : String(val)),
    z.string().refine((s) => s.trim().length > 0, 'usuario_id y contenido son requeridos')
  ),
});

export const updateTareaSchema = z
  .object({
    completada: z.union([z.boolean(), z.number()]).optional(),
    contenido: z.string().optional(),
  })
  .refine((data) => data.completada !== undefined || data.contenido !== undefined, {
    message: 'Sin campos para actualizar',
  });
