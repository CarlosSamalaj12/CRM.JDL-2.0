import { createHttpError, stripSlotSuffix, toStr, touchPosiblesVentasSeguimiento } from './eventsHelpers.js';
import pool from '../../config/db.js';

export async function getEventHistory(id) {
  const rawId = toStr(id);
  const baseId = stripSlotSuffix(rawId);
  const [rows] = await pool.query(
    `SELECT id, clave_evento, cambiado_en_iso, id_usuario_actor, nombre_actor, cambio_texto
     FROM historial_evento
     WHERE clave_evento = ? OR clave_evento = ? OR clave_evento LIKE CONCAT(?, '_%')
     ORDER BY id ASC`,
    [rawId, baseId, baseId]
  );
  return rows.map((r) => ({
    id: String(r.id),
    at: r.cambiado_en_iso,
    actorUserId: r.id_usuario_actor ? String(r.id_usuario_actor) : 'unknown',
    actorName: r.nombre_actor || 'Usuario',
    change: r.cambio_texto,
  }));
}

export async function createEventHistory(
  id,
  { change, changeDescription, actorUserId, actorName } = {}
) {
  const rawId = toStr(id);
  const baseId = stripSlotSuffix(rawId);
  const text = toStr(change || changeDescription);
  if (!text) {
    throw createHttpError(400, 'Descripción del cambio requerida');
  }
  const iso = new Date().toISOString();
  const [resInsert] = await pool.query(
    `INSERT INTO historial_evento (clave_evento, cambiado_en_iso, cambiado_en, id_usuario_actor, nombre_actor, cambio_texto)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      baseId || rawId,
      iso,
      iso.slice(0, 19).replace('T', ' '),
      actorUserId ? String(actorUserId) : null,
      actorName ? String(actorName) : null,
      text,
    ]
  );
  const entry = {
    id: String(resInsert?.insertId || `hist_${Date.now()}`),
    at: iso,
    actorUserId: actorUserId || 'unknown',
    actorName: actorName || 'Usuario',
    change: text,
  };
  return { entry, baseId };
}

export async function getEventReminders(id) {
  const rawId = toStr(id);
  const baseId = stripSlotSuffix(rawId);
  const [rows] = await pool.query(
    `SELECT r.id, r.clave_evento, r.fecha_recordatorio, r.hora_recordatorio, r.medio, r.notas, r.creado_en_iso, r.id_usuario_creador, r.finalizado,
            COALESCE(u.nombre_completo, u.nombre, 'Usuario') AS nombre_creador
     FROM recordatorios_evento r
     LEFT JOIN usuarios u ON r.id_usuario_creador = u.id
     WHERE r.clave_evento = ? OR r.clave_evento = ? OR r.clave_evento LIKE CONCAT(?, '_%')
     ORDER BY r.fecha_recordatorio ASC, r.hora_recordatorio ASC`,
    [rawId, baseId, baseId]
  );
  return rows.map((r) => ({
    id: String(r.id),
    eventId: r.clave_evento,
    date: r.fecha_recordatorio ? String(r.fecha_recordatorio).slice(0, 10) : '',
    time: r.hora_recordatorio ? String(r.hora_recordatorio).slice(0, 5) : '',
    channel: r.medio || 'whatsapp',
    notes: r.notas || '',
    createdAt: r.creado_en_iso,
    createdBy: r.id_usuario_creador ? String(r.id_usuario_creador) : 'unknown',
    creatorName: r.nombre_creador || 'Usuario',
    finalizado: Number(r.finalizado) === 1,
  }));
}

export async function createEventReminder(id, body = {}) {
  const rawId = toStr(id);
  const baseId = stripSlotSuffix(rawId);
  const { date, time, channel, notes, createdBy } = body;
  const remId = String(body.id || `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const iso = new Date().toISOString();

  await pool.query(
    `INSERT INTO recordatorios_evento
      (id, clave_evento, fecha_recordatorio, hora_recordatorio, medio, notas, creado_en_iso, creado_en, id_usuario_creador, finalizado)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
      fecha_recordatorio = VALUES(fecha_recordatorio),
      hora_recordatorio = VALUES(hora_recordatorio),
      medio = VALUES(medio),
      notas = VALUES(notas),
      finalizado = VALUES(finalizado)`,
    [
      remId,
      baseId || rawId,
      date ? String(date).slice(0, 10) : null,
      time ? String(time).slice(0, 8) : null,
      channel || 'whatsapp',
      notes || '',
      iso,
      iso.slice(0, 19).replace('T', ' '),
      createdBy ? String(createdBy) : null,
      0,
    ]
  );

  const reminder = {
    id: remId,
    eventId: baseId || rawId,
    date,
    time,
    channel: channel || 'whatsapp',
    notes: notes || '',
    createdAt: iso,
    createdBy: createdBy || 'unknown',
    finalizado: false,
  };

  await touchPosiblesVentasSeguimiento(rawId, baseId, { blocking: true });

  return { reminder, baseId };
}

export async function updateEventReminder(reminderId, { date, time, channel, notes } = {}) {
  await pool.query(
    `UPDATE recordatorios_evento
        SET fecha_recordatorio = ?,
            hora_recordatorio = ?,
            medio = ?,
            notas = ?
      WHERE id = ?`,
    [
      date ? String(date).slice(0, 10) : null,
      time ? String(time).slice(0, 8) : null,
      channel || 'whatsapp',
      notes || '',
      reminderId,
    ]
  );
  return { id: reminderId };
}

export async function deleteEventReminder(reminderId) {
  await pool.query('DELETE FROM recordatorios_evento WHERE id = ?', [reminderId]);
  return { id: reminderId };
}

export async function toggleEventReminder(id, reminderId, finalizado) {
  const rawId = toStr(id);
  const baseId = stripSlotSuffix(rawId);

  await pool.query('UPDATE recordatorios_evento SET finalizado = ? WHERE id = ?', [
    finalizado ? 1 : 0,
    reminderId,
  ]);

  if (rawId || baseId) {
    await touchPosiblesVentasSeguimiento(rawId, baseId, { blocking: true });
  }

  return { id: reminderId, finalizado: Boolean(finalizado) };
}

export async function getEventChecklist(id) {
  const rawId = toStr(id);
  const baseId = stripSlotSuffix(rawId);

  // 1. Consulta directa y rápida por clave primaria a la tabla dedicada checklists_evento
  const [rows] = await pool.query(
    'SELECT checklist_json FROM checklists_evento WHERE id_evento = ? OR id_evento = ? LIMIT 1',
    [rawId, baseId]
  );

  if (rows.length > 0 && rows[0].checklist_json) {
    const parsed =
      typeof rows[0].checklist_json === 'string'
        ? JSON.parse(rows[0].checklist_json)
        : rows[0].checklist_json;
    return parsed;
  }

  // 2. Fallback de compatibilidad a app_state_kv
  const [kvRows] = await pool.query(
    "SELECT valor_json FROM app_state_kv WHERE clave = 'eventChecklists' LIMIT 1"
  );
  const map = kvRows.length > 0 && kvRows[0].valor_json ? JSON.parse(kvRows[0].valor_json) : {};
  return map[baseId] || map[rawId] || null;
}

export async function saveEventChecklist(id, checklist) {
  const rawId = toStr(id);
  const baseId = stripSlotSuffix(rawId);
  if (!checklist || typeof checklist !== 'object') {
    throw createHttpError(400, 'Objeto checklist requerido');
  }

  const jsonStr = JSON.stringify(checklist);
  const targetId = baseId || rawId;
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    // 1. Guardado individual y atómico en checklists_evento por id_evento
    await conn.query(
      `INSERT INTO checklists_evento (id_evento, checklist_json)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE checklist_json = VALUES(checklist_json)`,
      [targetId, jsonStr]
    );
    if (rawId && rawId !== targetId) {
      await conn.query(
        `INSERT INTO checklists_evento (id_evento, checklist_json)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE checklist_json = VALUES(checklist_json)`,
        [rawId, jsonStr]
      );
    }

    // 2. Sincronización secundaria en app_state_kv para mantener compatibilidad con reportes globales
    try {
      const [kvRows] = await conn.query(
        "SELECT valor_json FROM app_state_kv WHERE clave = 'eventChecklists' FOR UPDATE"
      );
      const map =
        kvRows.length > 0 && kvRows[0].valor_json ? JSON.parse(kvRows[0].valor_json) : {};
      map[targetId] = checklist;
      if (rawId !== targetId) {
        map[rawId] = checklist;
      }
      await conn.query(
        `INSERT INTO app_state_kv (clave, valor_json)
         VALUES ('eventChecklists', ?)
         ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
        [JSON.stringify(map)]
      );
    } catch {
      // non-fatal kv sync
    }

    await conn.commit();
    return { checklist, targetId };
  } catch (err) {
    if (conn) {
      try {
        await conn.rollback();
      } catch {
        // ignore rollback error
      }
    }
    throw err;
  } finally {
    if (conn) conn.release();
  }
}
