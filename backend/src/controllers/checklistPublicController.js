import * as checklistPublicService from '../services/checklistPublicService.js';
import { devErrorDetail } from '../middlewares/errorHandler.js';

function getIo(req) {
  return req.io || req.app?.get?.('io') || null;
}

function handleServiceError(res, error, fallbackMsg) {
  if (error?.status) {
    return res.status(error.status).json({
      message: error.message,
      ...(error.extra || {}),
    });
  }
  console.error(`[ChecklistPublic] ${fallbackMsg}:`, error?.message || error);
  return res.status(500).json({ message: fallbackMsg, ...devErrorDetail(error) });
}

export async function createLink(req, res) {
  try {
    const baseUrl = checklistPublicService.resolvePublicBaseUrl(req);
    const created = await checklistPublicService.createPublicLink(
      req.params.eventoId,
      req.body || {},
      req.user,
      baseUrl
    );
    return res.status(201).json(created);
  } catch (error) {
    return handleServiceError(res, error, 'Error al generar link público de checklist.');
  }
}

export async function listLinks(req, res) {
  try {
    const baseUrl = checklistPublicService.resolvePublicBaseUrl(req);
    const result = await checklistPublicService.listPublicLinksForEvent(
      req.params.eventoId,
      baseUrl
    );
    return res.json(result);
  } catch (error) {
    return handleServiceError(res, error, 'Error al listar links públicos de checklist.');
  }
}

export async function revokeLink(req, res) {
  try {
    const result = await checklistPublicService.revokePublicLink(req.params.id, req.user);
    return res.json(result);
  } catch (error) {
    return handleServiceError(res, error, 'Error al revocar link público de checklist.');
  }
}

export async function getPublicForm(req, res) {
  try {
    const result = await checklistPublicService.getPublicChecklistByToken(req.params.token);
    return res.json(result);
  } catch (error) {
    return handleServiceError(res, error, 'Error al obtener formulario público de checklist.');
  }
}

export async function submitPublicForm(req, res) {
  try {
    const result = await checklistPublicService.submitPublicChecklist(req.params.token, req.body);

    const io = getIo(req);
    if (io) {
      try {
        io.emit('checklist-public-submitted', {
          eventoId: result.eventoId,
          linkId: result.linkId,
          at: result.submittedAt,
          submitterNombre: result.submitterNombre,
          submitterContacto: result.submitterContacto,
        });
        io.emit('state-updated', { type: 'eventChecklists', eventoId: result.eventoId });
      } catch {
        // Ignorar errores de socket para no afectar la respuesta del cliente
      }
    }

    return res.json({ ok: true, submittedAt: result.submittedAt });
  } catch (error) {
    return handleServiceError(res, error, 'Error al guardar respuesta pública de checklist.');
  }
}
