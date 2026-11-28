import { z } from 'zod';

export const posibleVentaIdParamSchema = z.object({
  id: z.string().trim().min(1, 'id requerido'),
});

export const createPosibleVentaSchema = z
  .object({
    nombreCliente: z
      .string({ required_error: 'El nombre del cliente es requerido' })
      .trim()
      .min(1, 'El nombre del cliente es requerido'),
    telefono: z.union([z.string(), z.number(), z.null()]).optional(),
    correo: z.union([z.string(), z.null()]).optional(),
    fechaEvento: z.union([z.string(), z.date(), z.null()]).optional(),
    salones: z.array(z.any()).optional(),
    pax: z.union([z.number(), z.string(), z.null()]).optional(),
    servicios: z.array(z.any()).optional(),
    notas: z.union([z.string(), z.null()]).optional(),
    vendedorId: z.union([z.string(), z.number(), z.null()]).optional(),
  })
  .passthrough();

export const updatePosibleVentaSchema = z
  .object({
    nombreCliente: z.union([z.string(), z.null()]).optional(),
    telefono: z.union([z.string(), z.number(), z.null()]).optional(),
    correo: z.union([z.string(), z.null()]).optional(),
    fechaEvento: z.union([z.string(), z.date(), z.null()]).optional(),
    salones: z.any().optional(),
    pax: z.union([z.number(), z.string(), z.null()]).optional(),
    servicios: z.any().optional(),
    notas: z.union([z.string(), z.null()]).optional(),
    ultimoSeguimientoEn: z.union([z.string(), z.date(), z.null()]).optional(),
    vendedorId: z.union([z.string(), z.number(), z.null()]).optional(),
    eventoId: z.union([z.string(), z.number(), z.null()]).optional(),
    estado: z.any().optional(),
  })
  .passthrough()
  .refine(
    (data) => data.estado === undefined,
    'El estado es automático: se calcula a partir del calendario. No se permite asignarlo manualmente.'
  )
  .refine(
    (data) => data.nombreCliente === undefined || String(data.nombreCliente || '').trim().length > 0,
    'El nombre del cliente es requerido'
  );

export const mensajeVendedorSchema = z.object({
  mensaje: z
    .string({ required_error: 'El mensaje no puede estar vacío' })
    .trim()
    .min(1, 'El mensaje no puede estar vacío')
    .max(500, 'El mensaje no puede exceder 500 caracteres'),
});
