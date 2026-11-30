import { rateLimit } from 'express-rate-limit';

function createJsonLimiter({ windowMs, limit, message, okFormat = true }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json(okFormat ? { ok: false, message } : { message });
    },
  });
}

export const maintenanceRateLimiter = createJsonLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: 'Demasiados intentos de verificación de mantenimiento. Intenta nuevamente en unos minutos.',
  okFormat: true,
});

export const authRateLimiter = createJsonLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  message: 'Demasiados intentos de autenticación. Intenta nuevamente en unos minutos.',
  okFormat: true,
});

export const publicChecklistRateLimiter = createJsonLimiter({
  windowMs: 10 * 60 * 1000,
  limit: 60,
  message: 'Demasiadas solicitudes sobre el enlace público. Intenta nuevamente en unos minutos.',
  okFormat: false,
});
