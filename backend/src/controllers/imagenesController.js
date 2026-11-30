import * as imagenesService from '../services/imagenesService.js';
import { emitChange } from '../helpers/socketEvents.js';

function handleError(res, error, next) {
  if (error?.status) {
    return res.status(error.status).json({ message: error.message });
  }
  return next(error);
}

export async function getImagenes(req, res, next) {
  try {
    const rows = await imagenesService.listImagenes(req.params.id);
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function createImagen(req, res, next) {
  try {
    const informeId = req.params.id;
    const created = await imagenesService.createImagen(informeId, req.body);
    emitChange(req, 'informe_imagen', 'created', { id: created.id, informe_id: informeId });
    return res.status(201).json(created);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function uploadImagenFile(req, res, next) {
  try {
    const informeId = req.params.id;
    if (!req.file) {
      return res.status(400).json({ message: 'El archivo es obligatorio' });
    }
    const created = await imagenesService.uploadImagenFromBuffer(informeId, req.file, req.body);
    emitChange(req, 'informe_imagen', 'created', { id: created.id, informe_id: informeId });
    return res.status(201).json(created);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function updateImagen(req, res, next) {
  try {
    const { imgId } = req.params;
    const updated = await imagenesService.updateImagen(imgId, req.body);
    emitChange(req, 'informe_imagen', 'updated', { id: imgId });
    return res.json(updated);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function deleteImagen(req, res, next) {
  try {
    const { imgId } = req.params;
    const result = await imagenesService.deleteImagen(imgId);
    emitChange(req, 'informe_imagen', 'deleted', { id: imgId });
    return res.json(result);
  } catch (error) {
    return handleError(res, error, next);
  }
}
