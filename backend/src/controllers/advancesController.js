import * as advancesService from '../services/advancesService.js';
import { devErrorDetail } from '../middlewares/errorHandler.js';

function getIo(req) {
  return req.io || req.app?.get?.('io') || null;
}

export async function getEvidence(req, res) {
  try {
    const evidence = await advancesService.getAdvanceEvidence(req.params.id);
    if (!evidence) {
      return res.status(404).send('Evidencia no encontrada.');
    }
    if (evidence.isBase64) {
      res.setHeader('Content-Type', evidence.contentType);
      res.setHeader('Content-Disposition', `inline; filename="${evidence.fileName}"`);
      return res.send(evidence.buffer);
    }
    return res.send(evidence.raw);
  } catch (error) {
    return res.status(500).send(`Error al obtener la evidencia: ${error.message}`);
  }
}

export async function getHistory(req, res) {
  try {
    const result = await advancesService.getAdvanceHistory(req.params.eventId);
    return res.json(result);
  } catch (error) {
    console.error('Error al obtener historial_anticipos:', error.message);
    return res.status(500).json({ message: error.message });
  }
}

export async function listByEvent(req, res) {
  try {
    const result = await advancesService.listEventAdvances(req.params.eventId);
    return res.json(result);
  } catch (error) {
    console.error('Error en GET /api/events/:eventId/anticipos:', error);
    return res.status(500).json({ message: 'Error al consultar anticipos.', ...devErrorDetail(error) });
  }
}

export async function createForEvent(req, res) {
  const { eventId } = req.params;
  try {
    const { baseId, advance } = await advancesService.createEventAdvance(
      eventId,
      req.body,
      req.user
    );
    const io = getIo(req);
    if (io) {
      io.emit('state-updated', { timestamp: Date.now(), entity: 'advances', eventId });
      io.emit('event-advances-updated', {
        eventId,
        baseId,
        advanceId: advance.id,
        action: 'added',
      });
    }
    return res.json({ success: true, advance });
  } catch (error) {
    console.error('Error en POST /api/events/:eventId/anticipos:', error);
    return res.status(500).json({ message: 'Error al guardar anticipo.', ...devErrorDetail(error) });
  }
}

export async function updateForEvent(req, res) {
  const { eventId, advanceId } = req.params;
  try {
    const { baseId } = await advancesService.updateEventAdvance(
      eventId,
      advanceId,
      req.body,
      req.user
    );
    const io = getIo(req);
    if (io) {
      io.emit('state-updated', { timestamp: Date.now(), entity: 'advances', eventId });
      io.emit('event-advances-updated', { eventId, baseId, advanceId, action: 'edited' });
    }
    return res.json({ success: true, advanceId });
  } catch (error) {
    console.error('Error en PUT /api/events/:eventId/anticipos/:advanceId:', error);
    return res
      .status(500)
      .json({ message: 'Error al actualizar anticipo.', ...devErrorDetail(error) });
  }
}

export async function deleteForEvent(req, res) {
  const { eventId, advanceId } = req.params;
  try {
    const body = req.body || {};
    const { baseId, deletedId } = await advancesService.deleteEventAdvance(
      eventId,
      advanceId,
      {
        actorId: body.actorId || req.query?.actorId || '',
        actorName: body.actorName || req.query?.actorName || '',
        reason: body.reason || req.query?.reason || '',
      },
      req.user
    );
    const io = getIo(req);
    if (io) {
      io.emit('state-updated', { timestamp: Date.now(), entity: 'advances', eventId });
      io.emit('event-advances-updated', { eventId, baseId, advanceId, action: 'deleted' });
    }
    return res.json({ success: true, deletedId });
  } catch (error) {
    console.error('Error en DELETE /api/events/:eventId/anticipos/:advanceId:', error);
    return res
      .status(500)
      .json({ message: 'Error al eliminar anticipo.', ...devErrorDetail(error) });
  }
}
