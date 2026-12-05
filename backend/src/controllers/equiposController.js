import * as equiposService from '../services/equiposService.js';
import { emitChange } from '../helpers/socketEvents.js';

function handleError(res, error, next) {
  if (error?.status) {
    return res.status(error.status).json({ message: error.message });
  }
  return next(error);
}

export async function getEquipos(_req, res, next) {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const rows = await equiposService.listEquipos();
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function createEquipo(req, res, next) {
  try {
    const created = await equiposService.createEquipo(req.body);
    emitChange(req, 'equipo_trabajo', 'created', { id: created.id });
    return res.status(201).json(created);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function updateEquipo(req, res, next) {
  try {
    const { id } = req.params;
    const updated = await equiposService.updateEquipo(id, req.body);
    emitChange(req, 'equipo_trabajo', 'updated', { id });
    return res.json(updated);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function deleteEquipo(req, res, next) {
  try {
    const { id } = req.params;
    const result = await equiposService.deleteEquipo(id);
    emitChange(req, 'equipo_trabajo', 'deleted', { id });
    return res.json(result);
  } catch (error) {
    return handleError(res, error, next);
  }
}
