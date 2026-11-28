import * as colaboracionService from '../services/colaboracionService.js';

function getIo(req) {
  return req.io || req.app?.get?.('io') || null;
}

function handleError(res, error, next) {
  if (error?.status) {
    return res.status(error.status).json({ message: error.message });
  }
  return next(error);
}

export async function getComentarios(req, res, next) {
  try {
    const comentarios = await colaboracionService.listComentarios(req.params.id);
    return res.json(comentarios);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function createComentario(req, res, next) {
  try {
    const { comentario, informeId, idOcupacion, socketNotifications } =
      await colaboracionService.createComentario(req.params.id, req.body, req.user);

    const io = getIo(req);
    if (io) {
      for (const notif of socketNotifications) {
        io.to(`usuario:${notif.targetUserId}`).emit('notificacion:created', notif.payload);
      }
      if (idOcupacion) {
        io.to(`evento:${idOcupacion}`).emit('comentario:created', {
          ...comentario,
          informe_id: informeId,
        });
      }
    }

    return res.status(201).json(comentario);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function marcarLeido(req, res, next) {
  try {
    const result = await colaboracionService.marcarLeido(req.params.id, req.user);
    return res.json(result);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getLecturas(req, res, next) {
  try {
    const rows = await colaboracionService.listLecturas(req.params.id);
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function toggleDestacado(req, res, next) {
  try {
    const result = await colaboracionService.toggleDestacado(
      req.params.id,
      req.body || {},
      req.user
    );
    return res.json(result);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getDestacados(req, res, next) {
  try {
    const rows = await colaboracionService.listDestacados(req.params.id);
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getHistorial(req, res, next) {
  try {
    const rows = await colaboracionService.listHistorial(req.params.id);
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function toggleReaccion(req, res, next) {
  try {
    const { comentario, idOcupacion } = await colaboracionService.toggleReaccion(
      req.params.id,
      req.params.comentarioId,
      req.body?.reaccion,
      req.user
    );
    const io = getIo(req);
    if (io && idOcupacion) {
      io.to(`evento:${idOcupacion}`).emit('comentario:created', comentario);
    }
    return res.json(comentario);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getUsuarios(_req, res, next) {
  try {
    const rows = await colaboracionService.listUsuariosMenciones();
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, next);
  }
}
