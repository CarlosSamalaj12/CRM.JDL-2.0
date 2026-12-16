import * as eventsService from '../services/eventsService.js';
import { emitChange } from '../helpers/socketEvents.js';

function getIo(req) {
  return req.io || req.app?.get?.('io') || null;
}

function emitStateUpdated(req, payload) {
  const io = getIo(req);
  if (io) {
    io.emit('state-updated', { ...payload, timestamp: Date.now() });
  }
}

function handleError(res, error, next) {
  if (error?.status) {
    return res.status(error.status).json({
      ...(error.extra || {}),
      ...(error.code ? { code: error.code } : {}),
      message: error.message,
    });
  }
  return next(error);
}

export async function getWeeklyServices(req, res, next) {
  try {
    const rows = await eventsService.getWeeklyServices(req.query.date);
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getEvents(req, res, next) {
  try {
    const rows = await eventsService.listEvents({
      date: req.query.date,
      search: req.query.search,
    });
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getEventById(req, res, next) {
  try {
    const row = await eventsService.getEventById(req.params.id);
    return res.json(row);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getEventStats(_req, res, next) {
  try {
    const stats = await eventsService.getEventStats();
    return res.json(stats);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function checkEventConflicts(req, res, next) {
  try {
    const evaluation = await eventsService.checkEventConflicts(req.body || {});
    return res.json(evaluation);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getEventReservation(req, res, next) {
  try {
    const payload = await eventsService.getEventReservation(req.params.id);
    return res.json(payload);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function updateEventStatus(req, res, next) {
  try {
    const result = await eventsService.updateEventStatus(req.params.id, req.body || {});
    emitChange(req, 'evento_status', 'updated', result);
    emitStateUpdated(req, {
      type: 'events',
      action: 'status-updated',
      id: result.id,
      baseId: result.baseId,
      status: result.status,
    });
    return res.json({
      ok: true,
      id: result.id,
      baseId: result.baseId,
      status: result.status,
      message: 'Estatus actualizado correctamente',
    });
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function updateEventQuote(req, res, next) {
  try {
    const result = await eventsService.saveEventQuote(req.params.id, req.body || {});
    emitChange(req, 'quote', 'updated', {
      id: result.baseId,
      baseId: result.baseId,
      status: result.status,
    });
    emitStateUpdated(req, {
      type: 'quote',
      id: result.baseId,
      baseId: result.baseId,
      status: result.status,
    });
    return res.json({
      ok: true,
      id: result.baseId,
      quote: result.quote,
      status: result.status,
    });
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function createEvent(req, res, next) {
  try {
    const result = await eventsService.createEvent(req.body || {});
    emitChange(req, 'events', 'created', {
      id: result.savedEvent?.id,
      baseId: result.baseId,
      groupId: result.groupId,
    });
    emitStateUpdated(req, {
      type: 'events',
      action: 'created',
      id: result.savedEvent?.id,
      baseId: result.baseId,
      groupId: result.groupId,
    });
    return res.status(201).json({
      ok: true,
      event: result.savedEvent,
      expandedEvents: result.expandedEvents,
    });
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function updateEvent(req, res, next) {
  try {
    const result = await eventsService.updateEvent(req.params.id, req.body || {}, req.user || null);
    if (result.delegatedToQuote) {
      emitChange(req, 'quote', 'updated', {
        id: result.baseId,
        baseId: result.baseId,
        status: result.status,
      });
      emitStateUpdated(req, {
        type: 'quote',
        id: result.baseId,
        baseId: result.baseId,
        status: result.status,
      });
      return res.json({
        ok: true,
        id: result.baseId,
        quote: result.quote,
        status: result.status,
      });
    }

    emitChange(req, 'events', 'updated', {
      id: result.savedEvent?.id || result.rawId,
      baseId: result.baseId,
      groupId: result.groupId,
    });
    emitStateUpdated(req, {
      type: 'events',
      action: 'updated',
      id: result.rawId,
      baseId: result.baseId,
      groupId: result.groupId,
    });
    return res.json({
      ok: true,
      event: result.savedEvent,
      expandedEvents: result.expandedEvents,
    });
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function deleteEvent(req, res, next) {
  try {
    const result = await eventsService.deleteEvent(req.params.id, {
      deleteGroup: req.query?.deleteGroup === 'true',
    });
    emitChange(req, 'events', 'deleted', result);
    emitStateUpdated(req, {
      type: 'events',
      action: 'deleted',
      id: result.id,
      baseId: result.baseId,
      deleteGroup: result.deleteGroup,
    });
    return res.json({ ok: true, id: result.id });
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getEventHistory(req, res, next) {
  try {
    const history = await eventsService.getEventHistory(req.params.id);
    return res.json(history);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function createEventHistory(req, res, next) {
  try {
    const { entry, baseId } = await eventsService.createEventHistory(req.params.id, req.body || {});
    emitStateUpdated(req, { type: 'history', eventId: baseId });
    return res.status(201).json({ ok: true, entry });
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getEventReminders(req, res, next) {
  try {
    const reminders = await eventsService.getEventReminders(req.params.id);
    return res.json(reminders);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function createEventReminder(req, res, next) {
  try {
    const { reminder, baseId } = await eventsService.createEventReminder(
      req.params.id,
      req.body || {}
    );
    emitStateUpdated(req, { type: 'reminders', eventId: baseId });
    return res.status(201).json({ ok: true, reminder });
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function updateEventReminder(req, res, next) {
  try {
    const result = await eventsService.updateEventReminder(req.params.reminderId, req.body || {});
    emitStateUpdated(req, { type: 'reminders' });
    return res.json({ ok: true, id: result.id });
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function deleteEventReminder(req, res, next) {
  try {
    const result = await eventsService.deleteEventReminder(req.params.reminderId);
    emitStateUpdated(req, { type: 'reminders' });
    return res.json({ ok: true, id: result.id });
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function toggleEventReminder(req, res, next) {
  try {
    const result = await eventsService.toggleEventReminder(
      req.params.id,
      req.params.reminderId,
      req.body?.finalizado
    );
    emitStateUpdated(req, { type: 'reminders' });
    return res.json({ ok: true, id: result.id, finalizado: result.finalizado });
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getEventChecklist(req, res, next) {
  try {
    const checklist = await eventsService.getEventChecklist(req.params.id);
    return res.json({ ok: true, checklist });
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function saveEventChecklist(req, res, next) {
  try {
    const { checklist, targetId } = await eventsService.saveEventChecklist(
      req.params.id,
      req.body?.checklist
    );
    emitStateUpdated(req, { type: 'eventChecklists', eventoId: targetId });
    return res.json({ ok: true, checklist });
  } catch (error) {
    return handleError(res, error, next);
  }
}
