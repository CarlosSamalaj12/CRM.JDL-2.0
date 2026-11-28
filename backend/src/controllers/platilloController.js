import * as platilloService from '../services/platilloService.js';
import { emitChange } from '../helpers/socketEvents.js';

function handleError(res, error, next) {
  if (error?.status) {
    return res.status(error.status).json({ message: error.message });
  }
  return next(error);
}

export async function createPlatillo(req, res, next) {
  try {
    const created = await platilloService.createPlatillo(req.body);
    emitChange(req, 'platillo', 'created', { id: created.id });
    return res.status(201).json(created);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getPlatillos(_req, res, next) {
  try {
    const rows = await platilloService.listPlatillos();
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getPlatilloDetalle(req, res, next) {
  try {
    const detail = await platilloService.getPlatilloDetalle(req.params.id);
    return res.json(detail);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getSugerenciasDisponibles(_req, res, next) {
  try {
    const result = await platilloService.getSugerenciasDisponibles();
    return res.json(result);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function updatePlatillo(req, res, next) {
  try {
    const updated = await platilloService.updatePlatillo(req.params.id, req.body);
    emitChange(req, 'platillo', 'updated', { id: req.params.id });
    return res.json(updated);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function deletePlatillo(req, res, next) {
  try {
    await platilloService.deletePlatillo(req.params.id);
    emitChange(req, 'platillo', 'deleted', { id: req.params.id });
    return res.status(204).send();
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function addComponente(req, res, next) {
  try {
    const created = await platilloService.addComponente(req.params.platillo_id, req.body);
    emitChange(req, 'componente', 'created', {
      id: created.id,
      platillo_id: req.params.platillo_id,
    });
    return res.status(201).json(created);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function removeComponente(req, res, next) {
  try {
    await platilloService.removeComponente(req.params.comp_id);
    emitChange(req, 'componente', 'deleted', { id: req.params.comp_id });
    return res.status(204).send();
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function updateComponente(req, res, next) {
  try {
    const result = await platilloService.updateComponente(req.params.comp_id, req.body);
    emitChange(req, 'componente', 'updated', { id: req.params.comp_id });
    return res.json(result);
  } catch (error) {
    return handleError(res, error, next);
  }
}
