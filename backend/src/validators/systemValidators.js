import { z } from 'zod';

export const verifyMaintenanceCodeSchema = z.object({
  code: z.string().trim().optional().default(''),
});

export const disableMaintenanceSchema = z.object({
  code: z.string().trim().optional().default(''),
});

export const preparePrintSchema = z.object({
  html: z
    .string({ required_error: 'Falta contenido HTML' })
    .min(1, 'Falta contenido HTML'),
});

export const printIdParamSchema = z.object({
  id: z
    .string({ required_error: 'ID de impresión requerido' })
    .trim()
    .min(1, 'ID de impresión requerido')
    .max(64),
});
