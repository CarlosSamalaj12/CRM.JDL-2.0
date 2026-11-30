import { z } from 'zod';

export const informeIdParamsSchema = z.object({
  id: z.coerce.number().int().positive('ID de informe inválido'),
});

export const imagenIdParamsSchema = z.object({
  imgId: z.string().trim().min(1, 'ID de imagen inválido'),
});

export const createImagenSchema = z.object({
  url: z.preprocess(
    (val) => (val === undefined || val === null ? '' : String(val).trim()),
    z.string().min(1, 'La URL de la imagen es obligatoria')
  ),
  descripcion: z.string().nullable().optional(),
  dia_id: z.union([z.number(), z.string()]).nullable().optional(),
});

export const uploadImagenBodySchema = z.object({
  descripcion: z.string().nullable().optional(),
  dia_id: z.union([z.number(), z.string()]).nullable().optional(),
});

export const updateImagenSchema = z.object({
  descripcion: z.string().nullable().optional(),
});
