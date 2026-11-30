import { z } from 'zod';

export const equipoIdParamsSchema = z.object({
  id: z.string().trim().min(1, 'ID inválido'),
});

export const createEquipoSchema = z.object({
  nombre: z.preprocess(
    (val) => (val === undefined || val === null ? '' : String(val).trim()),
    z.string().min(1, 'El nombre del equipo es requerido')
  ),
  descripcion: z.preprocess(
    (val) => (val === undefined || val === null ? null : String(val).trim() || null),
    z.string().nullable().optional()
  ),
});

export const updateEquipoSchema = z
  .object({
    nombre: z.preprocess(
      (val) => (val === undefined ? undefined : String(val ?? '').trim()),
      z.string().min(1, 'El nombre del equipo no puede estar vacío').optional()
    ),
    descripcion: z.preprocess(
      (val) => (val === undefined ? undefined : (val === null ? null : String(val).trim() || null)),
      z.string().nullable().optional()
    ),
  })
  .refine((data) => data.nombre !== undefined || data.descripcion !== undefined, {
    message: 'Sin campos para actualizar',
  });
