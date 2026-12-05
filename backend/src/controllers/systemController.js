import * as systemService from '../services/systemService.js';
import { devErrorDetail } from '../middlewares/errorHandler.js';

const PRINT_CSP =
  "default-src 'none'; script-src 'unsafe-inline' 'self' 'unsafe-eval'; style-src 'unsafe-inline' https: http:; img-src 'self' data: blob: https: http:; font-src 'self' data: https: http:; connect-src 'self' https: http: ws: wss:;";

const EXPIRED_PRINT_HTML = `
      <div style="font-family: Arial, sans-serif; text-align: center; padding: 40px; color: #334155; background: #f8fafc; height: 100vh; margin: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;">
        <h2>Enlace de impresión expirado</h2>
        <p>Por favor, genera la cotización nuevamente desde el CRM.</p>
      </div>
    `;

export async function getHealth(_req, res) {
  try {
    const result = await systemService.checkDatabaseHealth();
    return res.json(result);
  } catch (error) {
    return res.status(500).json({ ok: false, db: 'error', message: error.message });
  }
}

export function getVersion(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  return res.json(systemService.readAppVersion(req.io));
}

export async function getMaintenanceStatus(_req, res) {
  try {
    const status = await systemService.getMaintenanceStatus();
    return res.json(status);
  } catch (error) {
    console.error('Error checking maintenance status:', error);
    return res.json({ maintenanceMode: false, startsAt: null, error: error.message });
  }
}

export function verifyMaintenanceCode(req, res) {
  const code = req.body?.code || req.query?.code || '';
  if (systemService.verifyMaintenanceCode(code)) {
    return res.json({ ok: true, valid: true, message: 'Código verificado correctamente.' });
  }
  return res.status(401).json({
    ok: false,
    valid: false,
    code: 'INVALID_ADMIN_CODE',
    message: 'Contraseña o código de administrador incorrecto.',
  });
}

export async function disableMaintenance(req, res) {
  try {
    const rawCode = req.body?.code || req.query?.code || '';
    const { authorized } = systemService.authorizeMaintenanceDisable({
      rawCode,
      authHeader: req.headers.authorization,
    });

    if (!authorized) {
      return res.status(401).json({
        ok: false,
        code: 'INVALID_ADMIN_CODE',
        message: 'Código de administrador incorrecto o no autorizado.',
      });
    }

    const result = await systemService.disableMaintenanceMode();

    if (req.io) {
      req.io.emit('maintenance-status-changed', { maintenanceMode: false, startsAt: null });
      req.io.emit('state-updated', { timestamp: Date.now(), key: 'maintenanceMode', value: false, startsAt: null });
    }

    return res.json(result);
  } catch (error) {
    if (error.isOperational) {
      return res.status(error.statusCode).json({
        ok: false,
        code: error.code,
        ...(error.version ? { version: error.version } : {}),
        message: error.message,
      });
    }
    console.error('Error al desactivar modo mantenimiento:', error);
    return res.status(500).json({
      ok: false,
      message: 'Error interno al desactivar modo mantenimiento.',
      ...devErrorDetail(error),
    });
  }
}

export function preparePrint(req, res) {
  const result = systemService.preparePrintDocument(req.body.html);
  return res.json(result);
}

export function renderPrint(req, res) {
  const html = systemService.getPrintDocument(req.params.id);
  if (!html) {
    return res.status(404).send(EXPIRED_PRINT_HTML);
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Security-Policy', PRINT_CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  return res.send(html);
}
