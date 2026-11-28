import * as habitacionesService from '../services/habitacionesService.js';
import { emitChange } from '../helpers/socketEvents.js';

function handleError(res, error, tag, fallbackMessage) {
  if (error?.status) {
    return res.status(error.status).json({
      message: error.message,
      ...(error.extra || {}),
    });
  }
  console.error(`[habitacionesController.${tag}] Error:`, error);
  return res.status(500).json({ message: fallbackMessage, error: error?.message });
}

export async function getHabitaciones(req, res) {
  try {
    const result = await habitacionesService.listHabitaciones(req.query);
    return res.json(result);
  } catch (error) {
    return handleError(res, error, 'getHabitaciones', 'Error al consultar reservas de habitaciones');
  }
}

export async function getHabitacion(req, res) {
  try {
    const row = await habitacionesService.getHabitacionById(req.params.id);
    return res.json(row);
  } catch (error) {
    return handleError(res, error, 'getHabitacion', 'Error al consultar reserva');
  }
}

export async function createHabitacion(req, res) {
  try {
    const created = await habitacionesService.createHabitacion(req.body, req.user);
    emitChange(req, 'habitaciones', 'created', {
      id: created.id,
      nombre_huesped: created.nombre_huesped,
    });
    return res.status(201).json({
      message: 'Reserva de habitación registrada exitosamente',
      id: created.id,
      reserva: created.reserva,
    });
  } catch (error) {
    return handleError(res, error, 'createHabitacion', 'Error al registrar reserva de habitación');
  }
}

export async function updateHabitacion(req, res) {
  try {
    const { id } = await habitacionesService.updateHabitacion(req.params.id, req.body);
    emitChange(req, 'habitaciones', 'updated', { id });
    return res.json({ message: 'Reserva actualizada exitosamente', id });
  } catch (error) {
    return handleError(res, error, 'updateHabitacion', 'Error al actualizar reserva');
  }
}

export async function deleteHabitacion(req, res) {
  try {
    const isHard = req.query.hard === 'true' || req.query.force === 'true';
    const { id } = await habitacionesService.deleteHabitacion(req.params.id, { hard: isHard });
    emitChange(req, 'habitaciones', isHard ? 'deleted' : 'cancelled', { id });
    return res.json({
      message: isHard ? 'Reserva eliminada permanentemente' : 'Reserva cancelada exitosamente',
      id,
    });
  } catch (error) {
    return handleError(res, error, 'deleteHabitacion', 'Error al eliminar reserva');
  }
}

export async function registrarContacto(req, res) {
  try {
    const result = await habitacionesService.registrarContacto(req.params.id, req.body?.tipo);
    emitChange(req, 'habitaciones', 'contacted', { id: result.id, medio: result.medio });
    return res.json({
      message: 'Interacción de contacto registrada exitosamente',
      ...result,
    });
  } catch (error) {
    return handleError(res, error, 'registrarContacto', 'Error al registrar contacto');
  }
}

export async function getHuespedHistorial(req, res) {
  try {
    const rawQuery = req.query.query || req.query.telefono || req.query.correo || req.query.q;
    const result = await habitacionesService.getHuespedHistorial(rawQuery);
    return res.json(result);
  } catch (error) {
    return handleError(res, error, 'getHuespedHistorial', 'Error al consultar historial del huésped');
  }
}

export async function getCatalogos(req, res) {
  try {
    const rows = await habitacionesService.listCatalogos(req.params.categoria);
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, 'getCatalogos', 'Error al consultar catálogo');
  }
}

export async function createCatalogoItem(req, res) {
  try {
    const created = await habitacionesService.createCatalogoItem(req.params.categoria, req.body);
    emitChange(req, 'habitaciones', 'catalog_created', created);
    return res.status(201).json({
      message: 'Elemento agregado al catálogo',
      id: created.id,
      categoria: created.categoria,
    });
  } catch (error) {
    return handleError(res, error, 'createCatalogoItem', 'Error al crear elemento de catálogo');
  }
}

export async function updateCatalogoItem(req, res) {
  try {
    const updated = await habitacionesService.updateCatalogoItem(
      req.params.categoria,
      req.params.id,
      req.body
    );
    emitChange(req, 'habitaciones', 'catalog_updated', updated);
    return res.json({ message: 'Elemento de catálogo actualizado', id: updated.id });
  } catch (error) {
    return handleError(res, error, 'updateCatalogoItem', 'Error al actualizar elemento de catálogo');
  }
}

export async function getCatalogoItemUsage(req, res) {
  try {
    const result = await habitacionesService.getCatalogoItemUsage(
      req.params.categoria,
      req.params.id
    );
    return res.json(result);
  } catch (error) {
    return handleError(res, error, 'getCatalogoItemUsage', 'Error consultando uso del elemento');
  }
}

export async function deleteCatalogoItem(req, res) {
  try {
    const deleted = await habitacionesService.deleteCatalogoItem(
      req.params.categoria,
      req.params.id
    );
    emitChange(req, 'habitaciones', 'catalog_deleted', deleted);
    return res.json({
      message: `Elemento "${deleted.nombre}" eliminado exitosamente`,
      id: deleted.id,
      usageCount: 0,
    });
  } catch (error) {
    return handleError(res, error, 'deleteCatalogoItem', 'Error al desactivar elemento de catálogo');
  }
}

export async function getMetas(req, res) {
  try {
    const result = await habitacionesService.listMetas(req.query.mes);
    return res.json(result);
  } catch (error) {
    return handleError(res, error, 'getMetas', 'Error al obtener metas de habitaciones');
  }
}

export async function updateMetas(req, res) {
  try {
    const { mes } = await habitacionesService.saveMetas(req.body);
    emitChange(req, 'habitaciones', 'metas_updated', { mes });
    return res.json({ message: 'Metas de habitaciones actualizadas exitosamente', mes });
  } catch (error) {
    return handleError(res, error, 'updateMetas', 'Error al actualizar metas de habitaciones');
  }
}

export async function getCampanaClientesPorSegmento(req, res) {
  try {
    const rows = await habitacionesService.getCampanaClientesPorSegmento(req.params.idSegmento);
    return res.json(rows);
  } catch (error) {
    return handleError(
      res,
      error,
      'getCampanaClientesPorSegmento',
      'Error al consultar clientes por segmento'
    );
  }
}

export function uploadPromocionImagen(req, res) {
  try {
    const result = habitacionesService.processPromotionImageUpload(req.file, req.body);
    return res.json(result);
  } catch (error) {
    return handleError(res, error, 'uploadPromocionImagen', 'Error al procesar archivo de imagen');
  }
}
