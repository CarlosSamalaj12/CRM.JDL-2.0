import * as tareasSemanalesService from '../services/tareasSemanalesService.js';
import { emitChange } from '../helpers/socketEvents.js';

function getIo(req) {
  return req.io || req.app?.get?.('io') || null;
}

function handleError(res, error, next) {
  if (error?.status) {
    return res.status(error.status).json({ message: error.message });
  }
  return next(error);
}

function emitUserNotifications(req, notifications = []) {
  const io = getIo(req);
  if (!io) return;
  for (const notif of notifications) {
    io.to(`usuario:${notif.targetUserId}`).emit('notificacion:created', notif.payload);
  }
}

export async function getTareasSemana(req, res, next) {
  try {
    const rows = await tareasSemanalesService.listTareasSemana(
      req.params.semana_lunes,
      req.query,
      req.user
    );
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getTareasByOcupacion(req, res, next) {
  try {
    const rows = await tareasSemanalesService.listTareasByOcupacion(
      req.params.id_ocupacion,
      req.query,
      req.user
    );
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function createTarea(req, res, next) {
  try {
    const result = await tareasSemanalesService.createTarea(req.body, req.user);
    emitChange(req, 'tarea_semanal', 'created', result.changePayload);
    emitUserNotifications(req, result.socketNotifications);
    return res.status(201).json(result.tarea);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function updateTarea(req, res, next) {
  try {
    const result = await tareasSemanalesService.updateTarea(req.params.id, req.body, req.user);
    if (!result.unchanged) {
      emitChange(req, 'tarea_semanal', 'updated', result.changePayload);
      emitUserNotifications(req, result.socketNotifications);
    }
    return res.json(result.tarea);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function deleteTarea(req, res, next) {
  try {
    const result = await tareasSemanalesService.deleteTarea(req.params.id, req.body || {});
    emitChange(req, 'tarea_semanal', 'deleted', { id: result.id });
    return res.json({ message: 'Tarea eliminada' });
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getHistorial(req, res, next) {
  try {
    const rows = await tareasSemanalesService.listHistorial(req.params.semana_lunes);
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getTareasMerged(req, res, next) {
  try {
    const merged = await tareasSemanalesService.listTareasMerged(
      req.params.semana_lunes,
      req.query,
      req.user
    );
    return res.json(merged);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function logHistorialEntry(req, res, next) {
  try {
    const result = await tareasSemanalesService.logHistorialEntry(req.body);
    return res.status(201).json(result);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function autoMarcarNoRealizado(_req, res, next) {
  try {
    const result = await tareasSemanalesService.autoMarcarNoRealizado();
    return res.json(result);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getTareaById(req, res, next) {
  try {
    const row = await tareasSemanalesService.getTareaById(req.params.id);
    return res.json(row);
  } catch (error) {
    return handleError(res, error, next);
  }
}
