import { z } from 'zod';

export const googleCallbackQuerySchema = z.object({
  code: z.string().trim().min(1, 'Falta el código de autorización.'),
});

export const calendarInviteSchema = z.object({
  date: z
    .string({ required_error: 'Faltan campos requeridos: date, time, eventName' })
    .trim()
    .min(1, 'Faltan campos requeridos: date, time, eventName'),
  time: z
    .string({ required_error: 'Faltan campos requeridos: date, time, eventName' })
    .trim()
    .min(1, 'Faltan campos requeridos: date, time, eventName'),
  eventName: z
    .string({ required_error: 'Faltan campos requeridos: date, time, eventName' })
    .trim()
    .min(1, 'Faltan campos requeridos: date, time, eventName'),
  email: z
    .string({ required_error: 'El email del usuario es requerido para crear la cita en Google Calendar' })
    .trim()
    .email('El email del usuario es requerido para crear la cita en Google Calendar'),
  notes: z.string().optional().nullable().default(''),
  reminderId: z.union([z.string(), z.number()]).optional().nullable(),
});

export const deleteReminderSchema = z.object({
  reminderId: z
    .union([z.string(), z.number()], { required_error: 'reminderId es requerido' })
    .transform((v) => String(v ?? '').trim())
    .refine((v) => v.length > 0, 'reminderId es requerido'),
  email: z.string().trim().optional().nullable(),
});
