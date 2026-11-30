import * as montajeService from '../services/montajeService.js';
import { emitChange } from '../helpers/socketEvents.js';

function handleError(res, error, next) {
  if (error?.status) {
    return res.status(error.status).json({ message: error.message });
  }
  return next(error);
}

export async function saveMontaje(req, res, next) {
  try {
    const { dia_id } = req.params;
    const montaje = await montajeService.saveMontaje(dia_id, req.body, req.user?.id || null);
    emitChange(req, 'montaje', 'updated', { dia_id });
    return res.json({ message: 'Montaje guardado correctamente', montaje });
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getMontaje(req, res, next) {
  try {
    const data = await montajeService.getMontaje(req.params.dia_id);
    return res.json(data);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getTiposMontaje(_req, res) {
  return res.json(montajeService.listTiposMontaje());
}
