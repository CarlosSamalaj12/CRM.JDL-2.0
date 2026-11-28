import { z } from 'zod';

export const ALLOWED_SETTINGS_KEYS = new Set([
  'exchangeRate',
  'appointmentReminderOffset',
  'pastEventEditGraceDays',
  'maintenanceMode',
  'globalMonthlyGoals',
  'disabledSalones',
  'salonCapacities',
  'salonOccupancyEnabled',
  'salonConflictDisabled',
  'contractTemplates',
  'checklistTemplates',
  'informe_tiempos_orden',
  'informe_tipos_montaje',
  'occupancyWeeklyOps',
  'tipConfig',
]);

export const settingKeyParamSchema = z.object({
  key: z
    .string({ required_error: 'Clave de configuración requerida.' })
    .trim()
    .min(1, 'Clave de configuración requerida.')
    .superRefine((val, ctx) => {
      if (!ALLOWED_SETTINGS_KEYS.has(val)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Clave de configuración '${val}' no permitida.`,
        });
      }
    }),
});

export const tipConfigBodySchema = z.preprocess(
  (raw) => {
    const obj = raw && typeof raw === 'object' ? raw : {};
    const parsedNum = Number(obj.defaultPercent ?? obj.percent ?? 10);
    const clamped = Number.isFinite(parsedNum) ? Math.max(0, Math.min(100, parsedNum)) : 10;
    return {
      defaultPercent: clamped,
      enabled: obj.enabled !== false,
      note: String(obj.note || '').trim().slice(0, 500),
    };
  },
  z.object({
    defaultPercent: z.number().min(0).max(100),
    enabled: z.boolean(),
    note: z.string().max(500),
  })
);
