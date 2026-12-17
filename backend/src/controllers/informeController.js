import * as informeService from '../services/informeService.js';

export { applyInformeResolutionsInternal } from '../services/informeService.js';

function getIo(req) {
  return req.io || req.app?.get?.('io') || null;
}

function forwardError(res, error, next) {
  if (error?.status) {
    return res.status(error.status).json({
      ok: false,
      message: error.message,
      ...(error.code ? { code: error.code } : {}),
      ...(error.details ? { details: error.details } : {}),
    });
  }
  return next(error);
}

export async function createInforme(req, res, next) {
  try {
    const informeData = await informeService.createInforme(
      req.body.id_ocupacion,
      req.user?.id || null
    );
    return res.status(201).json(informeData);
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function saveInformeCompleto(req, res, next) {
  try {
    const result = await informeService.saveInformeCompleto(req.body, req.user?.id || null);
    const io = getIo(req);
    if (io) {
      if (result.id_ocupacion && Array.isArray(result.dias)) {
        for (const diaData of result.dias) {
          io.to(`evento:${result.id_ocupacion}`).emit('informe:dia-created', diaData);
        }
      }
      io.emit('state-updated', {
        type: 'informes',
        id: result.id,
        id_ocupacion: result.id_ocupacion,
        timestamp: Date.now(),
      });
    }
    return res.status(201).json(result);
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function getInformesByOcupacion(req, res, next) {
  try {
    const rows = await informeService.listInformesByOcupacion(
      req.params.id_ocupacion,
      req.user
    );
    return res.json(rows);
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function getInformes(req, res, next) {
  try {
    const rows = await informeService.listInformes(req.user);
    return res.json(rows);
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function getInformeById(req, res, next) {
  try {
    const result = await informeService.getInformeById(req.params.id, req.user);
    return res.json(result);
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function getInformeByEventFields(req, res, next) {
  try {
    const result = await informeService.getInformeByEventFields(req.query);
    return res.json(result);
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function updateInforme(req, res, next) {
  try {
    await informeService.updateInforme(req.params.id, req.body, req.user?.id || null);
    return res.json({ message: 'ok' });
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function deleteInformeDias(req, res, next) {
  try {
    await informeService.deleteInformeDias(req.params.id, req.user?.id || null);
    return res.json({ message: 'ok' });
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function deleteInforme(req, res, next) {
  try {
    await informeService.deleteInforme(req.params.id);
    return res.status(204).send();
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function createInformeDia(req, res, next) {
  try {
    const { diaData, idOcupacion } = await informeService.createInformeDia(req.body);
    const io = getIo(req);
    if (io && idOcupacion) {
      io.to(`evento:${idOcupacion}`).emit('informe:dia-created', diaData);
    }
    return res.status(201).json(diaData);
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function deleteInformeDia(req, res, next) {
  try {
    await informeService.deleteInformeDia(req.params.id);
    return res.status(204).send();
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function getDiaMenuDetalle(req, res, next) {
  try {
    const rows = await informeService.getDiaMenuDetalle(req.params.dia_id);
    return res.json(rows);
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function saveDiaMenuDetalle(req, res, next) {
  try {
    const { insertados, created } = await informeService.saveDiaMenuDetalle(
      req.params.dia_id,
      req.body.items
    );
    return res.status(created ? 201 : 200).json({ message: 'ok', insertados });
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function updateDiaMenuItem(req, res, next) {
  try {
    const result = await informeService.updateDiaMenuItem(req.params.itemId, req.body);
    return res.json(result);
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export const updateDiaMenuItemNotas = updateDiaMenuItem;

export async function checkEventInformes(req, res, next) {
  try {
    const result = await informeService.checkEventInformes(req.params.eventId);
    return res.json(result);
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function resolveInformeConflicts(req, res, next) {
  try {
    const currentUser = req.user || { id: null, username: 'Sistema', role: 'FrontOffice' };
    const { rawId, applied } = await informeService.resolveInformeConflicts(
      req.body.eventId,
      req.body.resolutions,
      currentUser
    );

    const io = getIo(req);
    if (io) {
      io.emit('state-updated', { type: 'informes', timestamp: Date.now() });
      io.emit('informe:conflict-resolved', { eventId: rawId, count: applied.length });
    }

    return res.json({
      ok: true,
      message: 'Conflictos de informe resueltos exitosamente',
      appliedCount: applied.length,
      applied,
    });
  } catch (error) {
    return forwardError(res, error, next);
  }
}

export async function reassignInformeSlot(req, res, next) {
  try {
    const result = await informeService.reassignInformeSlot(
      req.params.id,
      req.body,
      req.user?.id || null
    );

    const io = getIo(req);
    if (io) {
      io.emit('state-updated', {
        type: 'informes',
        id: result.informeId,
        id_ocupacion: result.targetSlotId,
        timestamp: Date.now(),
      });
      io.emit('informe:reassigned', result);
    }

    return res.json({
      ok: true,
      message: 'Informe transferido al salón exitosamente',
      informeId: result.informeId,
      movedDiaId: result.movedDiaId,
      targetSlotId: result.targetSlotId,
      targetSalon: result.targetSalon,
      targetFecha: result.targetFecha,
      targetHorario: result.targetHorario,
      targetPax: result.targetPax,
    });
  } catch (error) {
    return forwardError(res, error, next);
  }
}
