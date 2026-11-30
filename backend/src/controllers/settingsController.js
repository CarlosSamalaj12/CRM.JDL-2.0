import * as settingsService from '../services/settingsService.js';
import { emitChange } from '../helpers/socketEvents.js';
import { devErrorDetail } from '../middlewares/errorHandler.js';

export async function getTipConfig(_req, res) {
  try {
    const data = await settingsService.getTipConfig();
    return res.json(data);
  } catch (error) {
    console.error('Error al obtener configuración de propinas:', error);
    return res.status(500).json({ ok: false, message: 'Error al obtener configuración de propinas.', ...devErrorDetail(error) });
  }
}

export async function saveTipConfig(req, res) {
  try {
    const result = await settingsService.saveTipConfig(req.body);
    if (req.io) {
      req.io.emit('state-updated', { timestamp: Date.now(), key: 'tipConfig' });
    }
    emitChange(req, 'settings', 'updated', { key: 'tipConfig' });
    return res.json(result);
  } catch (error) {
    if (error.isOperational) {
      return res.status(error.statusCode).json({ ok: false, code: error.code, message: error.message });
    }
    console.error('Error al guardar configuración de propinas:', error);
    return res.status(500).json({ ok: false, message: 'Error al guardar configuración de propinas.', ...devErrorDetail(error) });
  }
}

export async function getSetting(req, res) {
  const { key } = req.params;
  try {
    const data = await settingsService.getSetting(key);
    return res.json(data);
  } catch (error) {
    if (error.isOperational) {
      return res.status(error.statusCode).json({ ok: false, code: error.code, message: error.message });
    }
    console.error(`Error al obtener configuración '${key}':`, error);
    return res.status(500).json({ ok: false, message: `Error al obtener configuración '${key}'.`, ...devErrorDetail(error) });
  }
}

export async function saveSetting(req, res) {
  const { key } = req.params;
  try {
    const result = await settingsService.saveSetting(key, req.body, req.query);

    if (req.io) {
      if (key === 'maintenanceMode') {
        req.io.emit('state-updated', {
          timestamp: Date.now(),
          key,
          value: result.value,
          startsAt: result.startsAt,
        });
        req.io.emit('maintenance-status-changed', {
          maintenanceMode: result.value,
          startsAt: result.startsAt,
          duration: result.duration ?? 30,
        });
      } else {
        req.io.emit('state-updated', { timestamp: Date.now(), key });
      }
    }
    emitChange(req, 'settings', 'updated', { key });

    if (key === 'maintenanceMode') {
      return res.json({
        ok: true,
        key: result.key,
        value: result.value,
        startsAt: result.startsAt,
        message: result.message,
      });
    }
    return res.json(result);
  } catch (error) {
    if (error.isOperational) {
      return res.status(error.statusCode).json({ ok: false, code: error.code, message: error.message });
    }
    console.error(`Error al guardar configuración '${key}':`, error);
    return res.status(500).json({ ok: false, message: `Error al guardar configuración '${key}'.`, ...devErrorDetail(error) });
  }
}
