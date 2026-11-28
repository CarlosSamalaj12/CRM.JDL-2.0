import { z } from 'zod';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const resolveExchangeRateQuerySchema = z.object({
  date: z
    .string()
    .trim()
    .optional()
    .default('')
    .transform((v) => v.slice(0, 10)),
});

export const exchangeRateHistoryIdParamSchema = z.object({
  id: z
    .string({ required_error: 'ID de registro histórico requerido.' })
    .trim()
    .min(1, 'ID de registro histórico requerido.')
    .max(64),
});

export const exchangeRateHistoryBodySchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== 'object') return raw;
    return {
      ...raw,
      fechaVigencia: String(raw.fechaVigencia ?? raw.fecha_vigencia ?? '').trim().slice(0, 10),
    };
  },
  z.object({
    fechaVigencia: z
      .string({ required_error: 'Fecha de vigencia inválida. Formato requerido: AAAA-MM-DD.' })
      .regex(ISO_DATE_REGEX, 'Fecha de vigencia inválida. Formato requerido: AAAA-MM-DD.'),
    tasa: z.coerce
      .number({ invalid_type_error: 'Tipo de cambio inválido. Debe ser un número mayor a 0.' })
      .finite('Tipo de cambio inválido. Debe ser un número mayor a 0.')
      .positive('Tipo de cambio inválido. Debe ser un número mayor a 0.'),
    notas: z.string().trim().max(255).optional().default(''),
  })
);

export const quickExchangeRateSchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== 'object') return raw;
    const rawVal = raw.exchangeRate ?? raw.rate ?? raw.value ?? raw.tasa;
    return { rate: rawVal };
  },
  z.object({
    rate: z.coerce
      .number({ invalid_type_error: 'Tipo de cambio inválido. Debe ser un número mayor a 0.' })
      .finite('Tipo de cambio inválido. Debe ser un número mayor a 0.')
      .positive('Tipo de cambio inválido. Debe ser un número mayor a 0.'),
  })
);
