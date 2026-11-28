import crypto from 'crypto';
import pool from '../config/db.js';
import { asDate } from '../helpers/quoteFinancials.js';

const VALID_RATINGS = new Set(['muy_malo', 'malo', 'regular', 'bueno', 'excelente']);
const publicSubmitAttempts = new Map();

function toStr(v) {
  return v == null ? '' : String(v);
}

function createHttpError(status, message, extra = {}) {
  const err = new Error(message);
  err.status = status;
  err.extra = extra;
  return err;
}

function safeJsonParse(raw, fallback) {
  if (raw == null) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw));
  } catch {
    return fallback;
  }
}

export function checkPublicSubmitRateLimit(token, max = 5, windowMs = 60_000) {
  const now = Date.now();
  if (publicSubmitAttempts.size > 500) {
    for (const [key, timestamps] of publicSubmitAttempts.entries()) {
      const fresh = timestamps.filter((t) => now - t < windowMs);
      if (fresh.length) publicSubmitAttempts.set(key, fresh);
      else publicSubmitAttempts.delete(key);
    }
  }
  const arr = (publicSubmitAttempts.get(token) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) {
    publicSubmitAttempts.set(token, arr);
    return false;
  }
  arr.push(now);
  publicSubmitAttempts.set(token, arr);
  return true;
}

export function computeLinkStatus(link, nowMs = Date.now()) {
  if (!link) return 'revoked';
  const expMs = link.expiresAt ? Date.parse(link.expiresAt) : null;
  if (link.revokedAt) return 'revoked';
  if (expMs != null && !Number.isNaN(expMs) && expMs < nowMs) return 'expired';
  if (link.submittedAt) return 'submitted';
  return 'active';
}

export function resolvePublicBaseUrl(req) {
  let originHeader = req.headers?.origin || '';
  if (!originHeader && req.headers?.referer) {
    try {
      originHeader = new URL(req.headers.referer).origin;
    } catch {
      originHeader = '';
    }
  }
  if (
    originHeader &&
    (originHeader.includes('localhost:') || originHeader.includes('127.0.0.1:'))
  ) {
    return originHeader;
  }

  const host = String(req.headers?.['x-forwarded-host'] || req.headers?.host || '');
  if (
    host.includes('localhost:4000') ||
    host.includes('127.0.0.1:4000') ||
    host === 'localhost' ||
    host === '127.0.0.1'
  ) {
    return 'http://localhost:5173';
  }

  const proto = String(req.headers?.['x-forwarded-proto'] || req.protocol || 'http').split(',')[0];
  return `${proto}://${host}`;
}

export function buildEvaluationSnapshot(templates, flatItems, plantillaIds) {
  const targetIds = (Array.isArray(plantillaIds) ? plantillaIds : [])
    .map(Number)
    .filter(Number.isFinite);
  const tpls = (Array.isArray(templates) ? templates : []).filter((t) =>
    targetIds.includes(Number(t.id))
  );
  const sections = [];
  const seen = new Set();
  const flat = Array.isArray(flatItems) ? flatItems : [];

  for (const t of tpls) {
    const secArr = Array.isArray(t.sections) ? t.sections : [];
    for (const s of secArr) {
      if (String(s.type || '').toLowerCase() !== 'evaluacion') continue;
      const key = `${t.id}::${s.id || s.name}`;
      if (seen.has(key)) continue;
      seen.add(key);

      let sectionItems = Array.isArray(s.items) ? s.items : [];
      if (!sectionItems.length && flat.length) {
        const secId = Number(s.id);
        const secName = String(s.name || '');
        sectionItems = flat.filter((it) => {
          const itSecId = Number(it.sectionId ?? it.section_id ?? it.seccionId);
          const itTplId = Number(it.templateId ?? it.plantillaId ?? it.plantilla_id);
          if (secId && itSecId === secId) return true;
          if (itTplId === Number(t.id) && (it.sectionName === secName || it.section === secName)) {
            return true;
          }
          return false;
        });
      }

      sections.push({
        id: Number(s.id) || null,
        name: String(s.name || s.nombre || 'Sección'),
        type: 'evaluacion',
        items: sectionItems
          .slice()
          .sort((a, b) => (Number(a.orden) || 0) - (Number(b.orden) || 0))
          .map((it) => ({
            id: Number(it.id),
            text: String(it.text || it.texto || ''),
            type: it.type || it.tipo || undefined,
            orden: Number(it.orden) || 0,
          })),
      });
    }
  }
  return sections;
}

async function readKv(clave, fallback, conn = pool) {
  const [rows] = await conn.query(
    'SELECT valor_json FROM app_state_kv WHERE clave = ? LIMIT 1',
    [clave]
  );
  if (!Array.isArray(rows) || !rows.length || rows[0].valor_json == null) return fallback;
  return safeJsonParse(rows[0].valor_json, fallback);
}

async function readChecklistTemplates(conn = pool) {
  const [rows] = await conn.query(
    "SELECT clave, valor_json FROM app_state_kv WHERE clave IN ('checklistTemplates', 'checklistTemplateItems')"
  );
  let templates = [];
  let items = [];
  for (const r of rows) {
    if (toStr(r.clave) === 'checklistTemplates') {
      const parsed = safeJsonParse(r.valor_json, []);
      templates = Array.isArray(parsed) ? parsed : [];
    } else if (toStr(r.clave) === 'checklistTemplateItems') {
      const parsed = safeJsonParse(r.valor_json, []);
      items = Array.isArray(parsed) ? parsed : [];
    }
  }
  return { templates, items };
}

async function readSingleEventChecklist(eventoId, conn = pool) {
  try {
    const [rows] = await conn.query(
      'SELECT checklist_json FROM checklists_evento WHERE id_evento = ? LIMIT 1',
      [eventoId]
    );
    if (rows.length && rows[0].checklist_json != null) {
      const parsed = safeJsonParse(rows[0].checklist_json, null);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // Fallback a app_state_kv
  }
  const all = await readKv('eventChecklists', {}, conn);
  const entry = all && typeof all === 'object' ? all[eventoId] : null;
  return entry && typeof entry === 'object' ? entry : null;
}

async function findLinkByToken(token, conn = pool, { forUpdate = false } = {}) {
  const lockSql = forUpdate ? ' FOR UPDATE' : '';
  try {
    const [rows] = await conn.query(
      `SELECT datos_json FROM checklist_links_publicos WHERE token = ? LIMIT 1${lockSql}`,
      [token]
    );
    if (rows.length && rows[0].datos_json != null) {
      return safeJsonParse(rows[0].datos_json, null);
    }
  } catch {
    // Fallback a KV si tabla no disponible
  }
  const kvMap = await readKv('checklistPublicLinks', {}, conn);
  if (kvMap && typeof kvMap === 'object') {
    return Object.values(kvMap).find((l) => l && l.token === token) || null;
  }
  return null;
}

async function savePublicLinkRow(link, conn = pool) {
  if (!link || !link.id) return;
  await conn.query(
    `INSERT INTO checklist_links_publicos (id, token, id_evento, datos_json)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       token = VALUES(token),
       id_evento = VALUES(id_evento),
       datos_json = VALUES(datos_json)`,
    [link.id, link.token, toStr(link.eventoId).trim(), JSON.stringify(link)]
  );
}

export async function createPublicLink(eventoId, { templateIds, expiresInDays = 30 }, authUser, baseUrl) {
  const [[evRows], existingEventChecklist, { templates, items }] = await Promise.all([
    pool.query(
      'SELECT id, nombre, nombre_salon, salon_principal, fecha_evento FROM eventos WHERE id = ? LIMIT 1',
      [eventoId]
    ),
    readSingleEventChecklist(eventoId),
    readChecklistTemplates(),
  ]);

  const eventRow = evRows[0] || null;
  const tabData = existingEventChecklist?.evaluacion || null;

  let plantillaIds = [];
  if (Array.isArray(templateIds) && templateIds.length) {
    plantillaIds = templateIds.map(Number).filter(Number.isFinite);
  } else if (tabData && Array.isArray(tabData.templateIds) && tabData.templateIds.length) {
    plantillaIds = tabData.templateIds.map(Number).filter(Number.isFinite);
  } else if (tabData && tabData.templateId) {
    plantillaIds = [Number(tabData.templateId)].filter(Number.isFinite);
  }

  if (!plantillaIds.length) {
    throw createHttpError(
      400,
      'Este evento aún no tiene una plantilla de Evaluación aplicada. Abre el checklist, selecciona una plantilla en la pestaña Evaluación y guarda antes de generar un link público.'
    );
  }

  const validTpls = templates.filter((t) => plantillaIds.includes(Number(t.id)));
  if (!validTpls.length) {
    throw createHttpError(400, 'Las plantillas asociadas al evento no existen en el catálogo.');
  }

  const sections = buildEvaluationSnapshot(templates, items, plantillaIds);
  if (!sections.length || !sections.some((s) => (s.items || []).length)) {
    throw createHttpError(
      400,
      'Las plantillas seleccionadas no tienen secciones de Evaluación con puntos. Edita la plantilla y agrega al menos una sección tipo Evaluación.'
    );
  }

  const token = crypto.randomBytes(24).toString('hex');
  const id = `cpl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const nowIso = new Date().toISOString();
  const days = Math.max(1, Math.min(365, Number(expiresInDays) || 30));
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

  const eventoNombre = toStr(eventRow?.nombre).trim();
  const eventoFecha = asDate(eventRow?.fecha_evento) || '';
  const eventoSalon = toStr(eventRow?.salon_principal || eventRow?.nombre_salon).trim();

  const linkObj = {
    id,
    token,
    eventoId,
    eventoNombre,
    eventoFecha,
    eventoSalon,
    templateIds: plantillaIds,
    createdAt: nowIso,
    createdByUserId: toStr(authUser?.id),
    createdByUserNombre: toStr(authUser?.nombre || authUser?.fullName),
    expiresAt,
    revokedAt: null,
    submittedAt: null,
    submitterNombre: null,
    submitterContacto: null,
    submitterNotas: null,
  };

  await savePublicLinkRow(linkObj);

  return {
    id,
    token,
    url: `${baseUrl}/checklist-public/${token}`,
    expiresAt,
    createdAt: nowIso,
    eventoNombre,
    eventoFecha,
  };
}

export async function listPublicLinksForEvent(eventoId, baseUrl) {
  let links = [];
  const [rows] = await pool.query(
    'SELECT datos_json FROM checklist_links_publicos WHERE id_evento = ?',
    [eventoId]
  );

  if (rows.length > 0) {
    links = rows
      .map((r) => safeJsonParse(r.datos_json, null))
      .filter((l) => l && typeof l === 'object');
  } else {
    // Fallback solo si no hay filas en la tabla dedicada para este evento
    const kvMap = await readKv('checklistPublicLinks', {});
    if (kvMap && typeof kvMap === 'object') {
      links = Object.values(kvMap).filter((l) => l && String(l.eventoId) === String(eventoId));
    }
  }

  const now = Date.now();
  const list = links
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .map((l) => ({
      id: l.id,
      token: l.token,
      url: `${baseUrl}/checklist-public/${l.token}`,
      createdAt: l.createdAt,
      createdByUserNombre: l.createdByUserNombre || '',
      expiresAt: l.expiresAt,
      revokedAt: l.revokedAt,
      submittedAt: l.submittedAt,
      submitterNombre: l.submitterNombre || null,
      submitterContacto: l.submitterContacto || null,
      status: computeLinkStatus(l, now),
    }));

  return { links: list };
}

export async function revokePublicLink(id, authUser) {
  let link = null;
  const [rows] = await pool.query(
    'SELECT datos_json FROM checklist_links_publicos WHERE id = ? LIMIT 1',
    [id]
  );
  if (rows.length && rows[0].datos_json != null) {
    link = safeJsonParse(rows[0].datos_json, null);
  } else {
    const kvMap = await readKv('checklistPublicLinks', {});
    if (kvMap && typeof kvMap === 'object' && kvMap[id]) {
      link = kvMap[id];
    }
  }

  if (!link) {
    throw createHttpError(404, 'Link no encontrado');
  }

  if (link.revokedAt) {
    return { ok: true, id, revokedAt: link.revokedAt };
  }

  link.revokedAt = new Date().toISOString();
  link.revokedByUserId = toStr(authUser?.id);
  link.revokedByUserNombre = toStr(authUser?.nombre || authUser?.fullName);
  await savePublicLinkRow(link);

  return { ok: true, id, revokedAt: link.revokedAt };
}

export async function getPublicChecklistByToken(token) {
  const link = await findLinkByToken(token);
  if (!link) {
    throw createHttpError(404, 'Link no encontrado o ya no está disponible.');
  }

  const status = computeLinkStatus(link);
  const { templates, items } = await readChecklistTemplates();
  const sections = buildEvaluationSnapshot(templates, items, link.templateIds || []);

  let previousSubmission = null;
  if (status === 'submitted') {
    const eventChecklist = await readSingleEventChecklist(link.eventoId);
    const ev = eventChecklist?.evaluacion || null;
    const evItems = Array.isArray(ev?.items) ? ev.items : [];
    const linkItems = evItems.filter((it) => it?.sourceLinkId === link.id);
    previousSubmission = {
      submitterNombre: link.submitterNombre || null,
      submitterContacto: link.submitterContacto || null,
      notas: link.submitterNotas || null,
      submittedAt: link.submittedAt,
      items: linkItems.map((it) => ({
        itemId: it.itemId ?? it.id,
        rating: it.rating ?? null,
        comentario: it.comentario ?? it.comment ?? null,
      })),
    };
  }

  return {
    ok: true,
    status,
    event: {
      id: link.eventoId,
      nombre: link.eventoNombre || '',
      fecha: link.eventoFecha || '',
      salon: link.eventoSalon || '',
    },
    template: {
      templateIds: link.templateIds || [],
      sections,
    },
    expiresAt: link.expiresAt,
    submittedAt: link.submittedAt,
    previousSubmission,
  };
}

export async function submitPublicChecklist(
  token,
  { submitterNombre, submitterContacto = '', notas = '', items: incoming = [] }
) {
  if (!checkPublicSubmitRateLimit(token, 5, 60_000)) {
    throw createHttpError(429, 'Demasiados intentos. Espera un momento y vuelve a intentar.');
  }

  const { templates, items: flatItems } = await readChecklistTemplates();

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const link = await findLinkByToken(token, conn, { forUpdate: true });
    if (!link) {
      throw createHttpError(404, 'Link no encontrado o ya no está disponible.');
    }
    if (link.revokedAt) {
      throw createHttpError(410, 'Este link fue revocado y ya no acepta respuestas.');
    }
    if (link.expiresAt && Date.parse(link.expiresAt) < Date.now()) {
      throw createHttpError(410, 'Este link ha expirado.');
    }
    if (link.submittedAt) {
      throw createHttpError(409, 'Este link ya fue respondido.', { submittedAt: link.submittedAt });
    }

    const sections = buildEvaluationSnapshot(templates, flatItems, link.templateIds || []);
    const validItemIds = new Set();
    const itemTextMap = new Map();
    const itemSectionMap = new Map();
    for (const s of sections) {
      for (const it of s.items || []) {
        const numId = Number(it.id);
        validItemIds.add(numId);
        itemTextMap.set(numId, it.text || '');
        itemSectionMap.set(numId, s.name || '');
      }
    }

    const finalItems = [];
    for (const raw of incoming) {
      const itemId = Number(raw.itemId ?? raw.id);
      if (!validItemIds.has(itemId)) continue;
      const rating = raw.rating ? String(raw.rating) : null;
      const comment = toStr(raw.comentario ?? raw.comment).trim();
      if (!rating && !comment) continue;
      finalItems.push({
        id: itemId,
        itemId,
        text: '',
        sectionName: '',
        sectionType: 'evaluacion',
        status: null,
        rating: VALID_RATINGS.has(rating) ? rating : rating || null,
        comentario: comment || '',
        sourceLinkId: link.id,
      });
    }

    if (!finalItems.length) {
      throw createHttpError(400, 'Debes completar al menos una pregunta antes de enviar.');
    }

    const eventoId = String(link.eventoId);
    const cur = (await readSingleEventChecklist(eventoId, conn)) || {};
    const evTab = cur.evaluacion && typeof cur.evaluacion === 'object' ? cur.evaluacion : {};
    const templateIds = (Array.isArray(link.templateIds) ? link.templateIds : [])
      .map(Number)
      .filter(Number.isFinite);

    const submittedAt = new Date().toISOString();
    const historyEntry = {
      at: submittedAt,
      userId: null,
      userName: submitterNombre,
      contact: submitterContacto || null,
      source: 'public_link',
      linkId: link.id,
      token: link.token,
      action: 'respuesta_publica',
      changes: { itemsCount: finalItems.length },
    };

    const existingItems = Array.isArray(evTab.items) ? evTab.items : [];
    const itemsById = new Map(existingItems.map((it) => [Number(it.itemId ?? it.id), it]));
    const mergedItems = existingItems.slice();

    for (const newIt of finalItems) {
      const numId = Number(newIt.itemId);
      const prev = itemsById.get(numId);
      const text = prev?.text || itemTextMap.get(numId) || '';
      const sectionName = prev?.sectionName || itemSectionMap.get(numId) || '';
      const idx = mergedItems.findIndex((it) => Number(it.itemId ?? it.id) === numId);
      const next = {
        id: prev?.id || newIt.itemId,
        itemId: numId,
        text,
        sectionName,
        sectionType: 'evaluacion',
        status: null,
        rating: newIt.rating,
        comentario: newIt.comentario,
        comment: newIt.comentario,
        sourceLinkId: link.id,
      };
      if (idx >= 0) mergedItems[idx] = next;
      else mergedItems.push(next);
    }

    const nextEvTab = {
      ...evTab,
      templateIds: templateIds.length ? templateIds : evTab.templateIds || [],
      templateId: templateIds[0] ?? evTab.templateId ?? null,
      notes: notas || evTab.notes || '',
      items: mergedItems,
      history: [...(Array.isArray(evTab.history) ? evTab.history : []), historyEntry],
    };

    const nextEventChecklist = { ...cur, evaluacion: nextEvTab };

    // 1. Upsert atómico solo del evento modificado en checklists_evento
    await conn.query(
      `INSERT INTO checklists_evento (id_evento, checklist_json)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE checklist_json = VALUES(checklist_json)`,
      [eventoId.trim(), JSON.stringify(nextEventChecklist)]
    );

    // 2. Sincronizar respaldo KV eventChecklists para consumidores legados
    const kvChecklists = await readKv('eventChecklists', {}, conn);
    const nextKvMap =
      kvChecklists && typeof kvChecklists === 'object' && !Array.isArray(kvChecklists)
        ? { ...kvChecklists, [eventoId]: nextEventChecklist }
        : { [eventoId]: nextEventChecklist };
    await conn.query(
      `INSERT INTO app_state_kv (clave, valor_json) VALUES ('eventChecklists', ?)
       ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
      [JSON.stringify(nextKvMap)]
    );

    // 3. Marcar link como enviado
    link.submittedAt = submittedAt;
    link.submitterNombre = submitterNombre;
    link.submitterContacto = submitterContacto || null;
    link.submitterNotas = notas || null;
    await savePublicLinkRow(link, conn);

    await conn.commit();

    return {
      ok: true,
      submittedAt,
      eventoId,
      linkId: link.id,
      submitterNombre,
      submitterContacto,
    };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}
