import * as eventoMetadatosService from '../services/eventoMetadatosService.js';

export async function getMetadatos(req, res, next) {
  try {
    const data = await eventoMetadatosService.getMetadatos(req.params.id);
    return res.json(data);
  } catch (error) {
    return next(error);
  }
}

export async function saveMetadatos(req, res, next) {
  try {
    const { id } = req.params;
    const result = await eventoMetadatosService.saveMetadatos(id, req.body);
    req.io?.to(`evento:${id}`).emit('metadatos:updated', result);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}
