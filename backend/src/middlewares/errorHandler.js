/**
 * Incluye el detalle técnico solo fuera de producción para evitar fugas de esquema/SQL.
 */
export function devErrorDetail(error) {
  if (process.env.NODE_ENV === 'production' || !error?.message) {
    return {};
  }
  return { detail: error.message };
}

export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

export function notFound(req, res) {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: 'Recurso no encontrado',
    },
  });
}

function sanitizeForLog(obj) {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') {
    if (obj.length > 800) {
      return obj.slice(0, 800) + "... [Truncado por tamaño]";
    }
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(sanitizeForLog);
  }
  if (typeof obj === 'object') {
    const res = {};
    for (const key of Object.getOwnPropertyNames(obj)) {
      try {
        res[key] = sanitizeForLog(obj[key]);
      } catch (err) {}
    }
    return res;
  }
  return obj;
}

export function errorHandler(err, req, res, _next) {
  const statusCode = err.statusCode || 500;
  const code = err.code || 'INTERNAL_ERROR';
  const message = err.isOperational ? err.message : 'Error interno del servidor';
  const isDev = process.env.NODE_ENV !== 'production';

  if (!err.isOperational) {
    console.error('[FATAL] Error no operacional:', sanitizeForLog(err));
  } else if (isDev) {
    console.error(`[${code}] ${err.message}`);
  }

  const response = {
    success: false,
    error: {
      code,
      message,
      ...(err.details && { details: err.details }),
      ...(isDev && { stack: err.stack }),
    },
  };

  res.status(statusCode).json(response);
}
