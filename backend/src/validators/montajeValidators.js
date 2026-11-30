import { z } from 'zod';

export const montajeDiaParamsSchema = z.object({
  dia_id: z.string().trim().min(1, 'ID de día inválido'),
});

export const saveMontajeSchema = z
  .object({
    tipo_montaje: z.any().optional(),
    num_personas: z.any().optional(),
    ubicacion: z.any().optional(),
    horario: z.any().optional(),
    observaciones: z.any().optional(),
    equipo_necesario: z.any().optional(),
    manteleria: z.any().optional(),
    cristaleria: z.any().optional(),
    mesas: z.any().optional(),
    sillas: z.any().optional(),
    estacion_cafe: z.any().optional(),
    estacion_bebidas: z.any().optional(),
    buffet: z.any().optional(),
    servicio_emplatado: z.any().optional(),
    desayunos: z.any().optional(),
    habitaciones: z.any().optional(),
  })
  .passthrough();
