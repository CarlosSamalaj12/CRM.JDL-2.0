import * as salonesService from '../services/salonesService.js';
import { emitChange } from '../helpers/socketEvents.js';
import { devErrorDetail } from '../middlewares/errorHandler.js';

export async function listSalones(req, res) {
  try {
    const includeConfig = req.query?.includeConfig === '1' || req.query?.includeConfig === 'true';
    const result = await salonesService.listSalones({ includeConfig });
    return res.json(result);
  } catch (error) {
    console.error('Error en GET /api/salones:', error);
    return res.status(500).json({ ok: false, message: 'No se pudieron leer los salones.', ...devErrorDetail(error) });
  }
}

export async function saveSalon(req, res) {
  try {
    const result = await salonesService.saveSalon(req.body);

    if (req.io) {
      req.io.emit('state-updated', { timestamp: Date.now(), entity: 'salon', name: result.name });
    }
    emitChange(req, 'salon', result.action, { name: result.name, previousName: result.previousName });

    return res.json({
      ok: true,
      salones: result.salones,
      disabledSalones: result.disabledSalones,
      salonCapacities: result.salonCapacities,
      salonOccupancyEnabled: result.salonOccupancyEnabled,
      salonConflictDisabled: result.salonConflictDisabled,
    });
  } catch (err) {
    if (err.isOperational) {
      return res.status(err.statusCode).json({ ok: false, code: err.code, message: err.message });
    }
    console.error('Error en POST /api/salones:', err);
    return res.status(500).json({ ok: false, message: 'Error al guardar el salón.', ...devErrorDetail(err) });
  }
}

export async function toggleSalonStatus(req, res) {
  try {
    const { name } = req.params;
    const { active } = req.body;
    const result = await salonesService.toggleSalonStatus(name, active);

    if (req.io) {
      req.io.emit('state-updated', { timestamp: Date.now(), key: 'disabledSalones', entity: 'salon', name: result.name });
    }
    emitChange(req, 'salon', 'status_updated', { name: result.name, active: result.active });

    return res.json(result);
  } catch (err) {
    if (err.isOperational) {
      return res.status(err.statusCode).json({ ok: false, code: err.code, message: err.message });
    }
    console.error('Error en PATCH /api/salones/:name/status:', err);
    return res.status(500).json({ ok: false, message: 'Error al cambiar el estado del salón.', ...devErrorDetail(err) });
  }
}

export async function deleteSalon(req, res) {
  try {
    const { name } = req.params;
    const result = await salonesService.deleteSalon(name);

    if (req.io) {
      req.io.emit('state-updated', { timestamp: Date.now(), entity: 'salon', action: 'deleted', name: result.name });
    }
    emitChange(req, 'salon', 'deleted', { name: result.name });

    return res.json({
      ok: true,
      salones: result.salones,
      disabledSalones: result.disabledSalones,
      salonCapacities: result.salonCapacities,
      salonOccupancyEnabled: result.salonOccupancyEnabled,
      salonConflictDisabled: result.salonConflictDisabled,
    });
  } catch (err) {
    if (err.isOperational) {
      return res.status(err.statusCode).json({
        ok: false,
        code: err.code,
        ...(err.inUse ? { inUse: true, usageCount: err.usageCount } : {}),
        message: err.message,
      });
    }
    console.error('Error en DELETE /api/salones/:name:', err);
    return res.status(500).json({ ok: false, message: 'Error al eliminar el salón.', ...devErrorDetail(err) });
  }
}
