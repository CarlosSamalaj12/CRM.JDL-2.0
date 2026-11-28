import { z } from 'zod';

export const subscribePushSchema = z.object({
  subscription: z.object(
    {
      endpoint: z
        .string({ required_error: 'Suscripción inválida: endpoint requerido' })
        .trim()
        .min(1, 'Suscripción inválida: endpoint requerido'),
      keys: z.object(
        {
          p256dh: z.string().trim().optional().default(''),
          auth: z.string().trim().optional().default(''),
        },
        { required_error: 'Suscripción inválida: faltan llaves de cifrado' }
      ),
    },
    { required_error: 'Suscripción inválida' }
  ),
});

export const unsubscribePushSchema = z.object({
  endpoint: z
    .string({ required_error: 'Endpoint requerido' })
    .trim()
    .min(1, 'Endpoint requerido'),
});

export const sendPushSchema = z.object({
  title: z.string().trim().max(200).optional().default('Jardines EMS'),
  body: z.string().trim().max(1000).optional().default(''),
  url: z.string().trim().max(500).optional().default('/'),
});
