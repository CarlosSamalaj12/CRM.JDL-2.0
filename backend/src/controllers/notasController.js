import * as notasService from '../services/notasService.js';
import { enviarNotificacionWebPush } from '../helpers/webPushHelper.js';

function handleError(res, error, next) {
  if (error?.status) {
    return res.status(error.status).json({ message: error.message });
  }
  return next(error);
}

export async function getNotas(req, res, next) {
  try {
    const rows = await notasService.listNotasByOcupacion(req.params.idocupacion);
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function toggleReaccionNota(req, res, next) {
  try {
    const usuarioId = req.user?.id;
    if (!usuarioId) {
      return res.status(401).json({ message: 'No autenticado' });
    }
    const nota = await notasService.toggleReaccionNota(req.params.id, usuarioId, req.body.reaccion);
    if (nota) {
      req.io?.to(`evento:${nota.idocupacion}`).emit('nota:created', nota);
    }
    return res.json(nota);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function createNota(req, res, next) {
  try {
    const usuarioId = req.user?.id;
    if (!usuarioId) {
      return res.status(401).json({ message: 'Debes iniciar sesión' });
    }
    const { idocupacion } = req.params;
    const { contenido, mencion_a_id } = req.body;

    const { nota, dispatches } = await notasService.createNota({
      idocupacion,
      usuarioId,
      contenido,
      mencionAId: mencion_a_id,
    });

    for (const d of dispatches) {
      req.io?.to(`usuario:${d.mid}`).emit('notificacion:created', d.socketPayload);
      enviarNotificacionWebPush(d.mid, d.pushTitle, d.pushBody, {
        url: d.redirectUrl,
        autorId: usuarioId,
      }).catch((err) => console.error('[WebPush] Error enviando push mencion nota:', err));
    }

    req.io?.to(`evento:${idocupacion}`).emit('nota:created', nota);
    return res.status(201).json(nota);
  } catch (error) {
    return handleError(res, error, next);
  }
}
