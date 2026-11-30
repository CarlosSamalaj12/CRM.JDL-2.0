import * as notificacionesService from '../services/notificacionesService.js';

export async function getNotificaciones(req, res, next) {
  try {
    const rows = await notificacionesService.listNotificaciones(req.user?.id, {
      soloNoLeidas: req.query.solo_no_leidas === 'true',
    });
    return res.json(rows);
  } catch (error) {
    return next(error);
  }
}

export async function getNoLeidasCount(req, res, next) {
  try {
    const count = await notificacionesService.countNoLeidas(req.user?.id);
    return res.json({ count });
  } catch (error) {
    return next(error);
  }
}

export async function marcarLeida(req, res, next) {
  try {
    const result = await notificacionesService.marcarNotificacionLeida(req.params.id, req.user?.id);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function marcarTodasLeidas(req, res, next) {
  try {
    const result = await notificacionesService.marcarTodasNotificacionesLeidas(req.user?.id);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}
