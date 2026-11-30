import { z } from 'zod';

export const configIdParamsSchema = z.object({
  id: z.string().trim().min(1, 'ID inválido'),
});

export const createConfigItemSchema = z.object({
  nombre: z.preprocess(
    (val) => (val === undefined || val === null ? '' : String(val).trim()),
    z.string().min(1, 'Nombre requerido')
  ),
});

export const updateConfigItemSchema = z.object({
  nombre: z.preprocess(
    (val) => (val === undefined ? undefined : String(val ?? '').trim()),
    z.string().min(1, 'El nombre no puede estar vacío').optional()
  ),
  activo: z.union([z.number(), z.boolean()]).optional(),
});
