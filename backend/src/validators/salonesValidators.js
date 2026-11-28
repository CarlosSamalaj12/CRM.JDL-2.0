import { z } from 'zod';

export const saveSalonSchema = z.object({
  name: z
    .string({ required_error: 'El nombre del salón es obligatorio.' })
    .trim()
    .min(1, 'El nombre del salón es obligatorio.')
    .max(200, 'El nombre del salón excede el límite permitido (200 caracteres).'),
  previousName: z.string().trim().max(200).optional().default(''),
  capacity: z.coerce
    .number({ invalid_type_error: 'La capacidad Max PAX debe ser mayor a 0.' })
    .int('La capacidad Max PAX debe ser un número entero.')
    .positive('La capacidad Max PAX debe ser mayor a 0.'),
  active: z.boolean().optional().default(true),
  occupancyEnabled: z.boolean().optional().default(false),
  conflictEnabled: z.boolean().optional().default(true),
});

export const salonNameParamSchema = z.object({
  name: z
    .string({ required_error: 'Nombre de salón requerido.' })
    .trim()
    .min(1, 'Nombre de salón requerido.')
    .max(200),
});

export const toggleSalonStatusSchema = z.object({
  active: z.boolean({ required_error: 'El campo active (booleano) es obligatorio.' }),
});
