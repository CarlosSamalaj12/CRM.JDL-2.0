import * as posiblesVentasService from '../services/posiblesVentasService.js';
import * as posiblesVentasMlService from '../services/posiblesVentasMlService.js';
import { emitChange } from '../helpers/socketEvents.js';

export { syncAllEstados } from '../services/posiblesVentasService.js';

function getIo(req) {
  return req.io || req.app?.get?.('io') || null;
}

function forwardError(res, error, next) {
  if (error?.status) {
    return res.status(error.status).json({ message: error.message });
  }
  return next(error);
}

export async function getPosiblesVentas(req, res, next) {
  try {
    const leads = await posiblesVentasService.listPosiblesVentas(req.user);
    return res.json(leads);
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function getPosibleVenta(req, res, next) {
  try {
    const lead = await posiblesVentasService.getPosibleVentaById(req.params.id, req.user);
    return res.json(lead);
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function createPosibleVenta(req, res, next) {
  try {
    const io = getIo(req);
    const created = await posiblesVentasService.createPosibleVenta(req.body, req.user, io);
    emitChange(req, 'posible_venta', 'created', { id: created.id });
    if (io) io.emit('notificacion:updated');
    return res.status(201).json(created);
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function updatePosibleVenta(req, res, next) {
  try {
    const io = getIo(req);
    const { mutated } = await posiblesVentasService.updatePosibleVenta(
      req.params.id,
      req.body,
      req.user,
      io
    );
    if (mutated) {
      emitChange(req, 'posible_venta', 'updated', { id: Number(req.params.id) });
      if (io) io.emit('notificacion:updated');
    }
    return res.json({ ok: true });
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function deletePosibleVenta(req, res, next) {
  try {
    const io = getIo(req);
    await posiblesVentasService.deletePosibleVenta(req.params.id, req.user);
    emitChange(req, 'posible_venta', 'deleted', { id: Number(req.params.id) });
    if (io) io.emit('notificacion:updated');
    return res.json({ ok: true });
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function getEliminadas(req, res, next) {
  try {
    const leads = await posiblesVentasService.listEliminadas(req.user);
    return res.json(leads);
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function restorePosibleVenta(req, res, next) {
  try {
    await posiblesVentasService.restorePosibleVenta(req.params.id, req.user);
    return res.json({ ok: true });
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function enviarMensajeVendedor(req, res, next) {
  try {
    const io = getIo(req);
    const result = await posiblesVentasService.enviarMensajeVendedor(
      req.params.id,
      req.body.mensaje,
      req.user,
      io
    );
    return res.status(201).json(result);
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function analyzeLeadMl(req, res, next) {
  try {
    const forceRetrain = Boolean(req.body?.forceRetrain);
    const result = await posiblesVentasMlService.analyzeLeadById(req.params.id, req.user, { forceRetrain });
    return res.json(result);
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function analyzeLeadsBatchMl(req, res, next) {
  try {
    const leadIds = Array.isArray(req.body?.leadIds) ? req.body.leadIds : [];
    const forceRetrain = Boolean(req.body?.forceRetrain);
    const result = await posiblesVentasMlService.analyzeLeadsBatch(leadIds, req.user, { forceRetrain });
    return res.json(result);
  } catch (error) {
    return forwardError(res, error, next);
  }
}
