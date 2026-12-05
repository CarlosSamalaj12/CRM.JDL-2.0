import * as userService from '../services/userService.js';
import { emitChange } from '../helpers/socketEvents.js';
import { devErrorDetail } from '../middlewares/errorHandler.js';

function getIo(req) {
  return req.io || req.app?.get?.('io') || null;
}

function handleError(res, error, fallbackMessage) {
  if (error?.status) {
    return res.status(error.status).json({ ok: false, message: error.message });
  }
  console.error(`[Users] ${fallbackMessage}:`, error);
  return res.status(500).json({ ok: false, message: fallbackMessage, ...devErrorDetail(error) });
}

export async function getUsers(_req, res, next) {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const rows = await userService.listUsers();
    return res.json(rows);
  } catch (error) {
    return next(error);
  }
}

export async function getUserMedia(req, res) {
  try {
    const media = await userService.getUserMedia(req.params.id);
    return res.json(media);
  } catch (error) {
    return handleError(res, error, 'Error al obtener media del usuario.');
  }
}

export async function updateUserEquipo(req, res) {
  try {
    await userService.updateUserEquipo(req.params.id, req.body?.equipo_id);
    emitChange(req, 'usuario', 'updated', { id: req.params.id });
    return res.json({ ok: true });
  } catch (error) {
    return handleError(res, error, 'Error al actualizar equipo');
  }
}

export async function createUser(req, res) {
  try {
    const created = await userService.createUser(req.body);
    emitChange(req, 'usuario', 'created', { id: created.id });
    const io = getIo(req);
    if (io) {
      io.emit('users-updated', { userId: created.id, timestamp: Date.now() });
    }
    return res.status(201).json(created);
  } catch (error) {
    return handleError(res, error, 'Error al crear usuario.');
  }
}

export async function updateUser(req, res) {
  try {
    const updated = await userService.updateUser(req.params.id, req.body, req.user);
    emitChange(req, 'usuario', 'updated', { id: req.params.id });
    const io = getIo(req);
    if (io) {
      io.emit('users-updated', { userId: req.params.id, timestamp: Date.now() });
    }
    return res.json(updated);
  } catch (error) {
    return handleError(res, error, 'Error al actualizar usuario.');
  }
}

export async function toggleUserActive(req, res) {
  try {
    const result = await userService.toggleUserActive(req.params.id);
    emitChange(req, 'usuario', 'updated', { id: req.params.id });
    const io = getIo(req);
    if (io) {
      io.emit('users-updated', {
        userId: req.params.id,
        action: 'toggle-active',
        active: result.active,
        timestamp: Date.now(),
      });
    }
    return res.json(result);
  } catch (error) {
    return handleError(res, error, 'Error al cambiar estado.');
  }
}

export async function deleteUser(req, res) {
  try {
    const result = await userService.deleteUser(req.params.id);
    emitChange(req, 'usuario', 'deleted', { id: req.params.id });
    const io = getIo(req);
    if (io) {
      io.emit('users-updated', {
        userId: req.params.id,
        action: 'deleted',
        timestamp: Date.now(),
      });
    }
    return res.json(result);
  } catch (error) {
    return handleError(res, error, 'Error al eliminar usuario.');
  }
}
