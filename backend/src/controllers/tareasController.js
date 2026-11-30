import * as tareasService from '../services/tareasService.js';
import { emitChange } from '../helpers/socketEvents.js';
import { enviarNotificacionWebPush } from '../helpers/webPushHelper.js';

export async function getTareasUsuario(req, res, next) {
  try {
    const rows = await tareasService.listTareasUsuario(req.params.id_ocupacion, req.query.usuario_id);
    return res.json(rows);
  } catch (error) {
    return next(error);
  }
}

export async function createTarea(req, res, next) {
  try {
    const { id_ocupacion } = req.params;
    const { usuario_id, usuario_nombre, contenido } = req.body;
    const creadorId = req.user?.id;

    const { created, notificationDispatch } = await tareasService.createTarea({
      idOcupacion: id_ocupacion,
      usuarioId: usuario_id,
      usuarioNombre: usuario_nombre,
      contenido,
      creadorId,
      creadorNombre: req.user?.nombre,
    });

    emitChange(req, 'tarea_evento', 'created', { id: created.id, id_ocupacion });

    if (notificationDispatch) {
      req.io?.to(`usuario:${notificationDispatch.usuarioId}`).emit(
        'notificacion:created',
        notificationDispatch.socketPayload
      );
      enviarNotificacionWebPush(
        notificationDispatch.usuarioId,
        'Nueva tarea asignada',
        notificationDispatch.mensajeNotif,
        {
          url: notificationDispatch.pushUrl,
          autorId: creadorId,
        }
      ).catch((err) => console.error('[WebPush] Error enviando push asignacion tarea:', err));
    }

    return res.status(201).json(created);
  } catch (error) {
    return next(error);
  }
}

export async function updateTarea(req, res, next) {
  try {
    const { id } = req.params;
    const updated = await tareasService.updateTarea(id, req.body);
    emitChange(req, 'tarea_evento', 'updated', { id });
    return res.json(updated);
  } catch (error) {
    return next(error);
  }
}

export async function deleteTarea(req, res, next) {
  try {
    const { id } = req.params;
    const result = await tareasService.deleteTarea(id);
    emitChange(req, 'tarea_evento', 'deleted', { id });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function getTareasEvento(req, res, next) {
  try {
    const rows = await tareasService.listTareasEvento(req.params.id_ocupacion);
    return res.json(rows);
  } catch (error) {
    return next(error);
  }
}
