import pool from '../config/db.js';
import {
  asDate,
  normalizeQuoteFinancials,
  resolveBaseEventId,
} from '../helpers/quoteFinancials.js';

function toStr(v) {
  return v == null ? '' : String(v);
}

function formatDateCol(val) {
  if (!val) return '';
  if (typeof val === 'string') return val.slice(0, 10);
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function sanitizeFilename(name) {
  return String(name || 'evidencia.bin').replace(/[\r\n"]/g, '_');
}

function touchLeadFollowUp(eventId, baseId) {
  return pool
    .query(
      `UPDATE posibles_ventas
          SET primer_seguimiento_en = COALESCE(primer_seguimiento_en, CURRENT_TIMESTAMP),
              ultimo_seguimiento_en = CURRENT_TIMESTAMP
        WHERE evento_id IS NOT NULL
          AND (
            evento_id = ?
            OR evento_id = ?
            OR evento_id = SUBSTRING_INDEX(?, '_s', 1)
            OR SUBSTRING_INDEX(evento_id, '_s', 1) = ?
          )`,
      [eventId, baseId, eventId, baseId]
    )
    .catch(() => {});
}

export async function getAdvanceEvidence(id) {
  const [rows] = await pool.query(
    'SELECT datos_evidencia, tipo_evidencia, nombre_evidencia FROM anticipos_evento WHERE id = ?',
    [id]
  );

  if (!rows.length || !rows[0].datos_evidencia) {
    return null;
  }

  const base64Data = String(rows[0].datos_evidencia);
  const match = base64Data.match(/^data:([^;]+);base64,(.*)$/);
  if (match) {
    return {
      isBase64: true,
      contentType: match[1],
      buffer: Buffer.from(match[2], 'base64'),
      fileName: sanitizeFilename(rows[0].nombre_evidencia || 'evidencia.bin'),
    };
  }

  return {
    isBase64: false,
    raw: base64Data,
  };
}

export async function getAdvanceHistory(eventId) {
  const [rows] = await pool.query(
    `SELECT id, id_anticipo, id_evento, accion, id_usuario_actor, nombre_usuario_actor, detalle, creado_en_iso
     FROM historial_anticipos
     WHERE id_evento = ?
     ORDER BY creado_en_iso DESC, creado_en DESC`,
    [eventId]
  );

  return rows.map((r) => ({
    id: toStr(r.id),
    advanceId: toStr(r.id_anticipo),
    action: toStr(r.accion),
    actorId: toStr(r.id_usuario_actor),
    actorName: toStr(r.nombre_usuario_actor),
    detail: toStr(r.detalle),
    createdAt: toStr(r.creado_en_iso),
  }));
}

export async function listEventAdvances(eventId) {
  const baseId = resolveBaseEventId(eventId);

  const [[rows], [historyRows], [evRows]] = await Promise.all([
    pool.query(
      `SELECT id, id_evento, fecha_anticipo, monto, tipo_pago, descripcion, numero_boleta,
              id_usuario_creador, nombre_usuario_creador, nombre_evidencia, tipo_evidencia,
              (datos_evidencia IS NOT NULL AND datos_evidencia != '') AS has_evidencia,
              creado_en_iso, editado_por_id, editado_por_nombre, editado_en_iso
       FROM anticipos_evento
       WHERE id_evento = ? OR id_evento = ?
       ORDER BY fecha_anticipo DESC, creado_en_iso DESC, id DESC`,
      [eventId, baseId]
    ),
    pool.query(
      `SELECT id, id_anticipo, id_evento, accion, id_usuario_actor, nombre_usuario_actor, detalle, creado_en_iso
       FROM historial_anticipos
       WHERE id_evento = ? OR id_evento = ?
       ORDER BY creado_en_iso DESC, id DESC`,
      [eventId, baseId]
    ),
    pool.query('SELECT cotizacion_json FROM eventos WHERE id = ? OR id = ? LIMIT 1', [
      baseId,
      eventId,
    ]),
  ]);

  const advances = rows.map((r) => ({
    id: toStr(r.id),
    date: formatDateCol(r.fecha_anticipo),
    amount: Number(r.monto || 0),
    paymentType: toStr(r.tipo_pago || 'Efectivo'),
    voucherNumber: toStr(r.numero_boleta),
    description: toStr(r.descripcion),
    createdByUserId: toStr(r.id_usuario_creador),
    createdByName: toStr(r.nombre_usuario_creador),
    createdAt: toStr(r.creado_en_iso),
    editedByUserId: toStr(r.editado_por_id),
    editedByName: toStr(r.editado_por_nombre),
    editedAt: toStr(r.editado_en_iso),
    evidenceDataUrl: Number(r.has_evidencia) ? `/api/anticipos/${r.id}/evidencia` : '',
    evidenceName: toStr(r.nombre_evidencia),
    evidenceType: toStr(r.tipo_evidencia),
  }));

  const advanceLogs = historyRows.map((h) => ({
    id: toStr(h.id),
    advanceId: toStr(h.id_anticipo),
    tone: toStr(h.accion),
    actorId: toStr(h.id_usuario_actor),
    actorName: toStr(h.nombre_usuario_actor || 'Sistema'),
    change: toStr(h.detalle),
    at: toStr(h.creado_en_iso),
  }));

  let totalContratado = 0;
  if (evRows.length && evRows[0].cotizacion_json) {
    try {
      const q =
        typeof evRows[0].cotizacion_json === 'string'
          ? JSON.parse(evRows[0].cotizacion_json)
          : evRows[0].cotizacion_json;
      normalizeQuoteFinancials(q);
      totalContratado = Number(q.totalGtq || q.total || 0);
    } catch {
      totalContratado = 0;
    }
  }

  const totalAbonado = advances.reduce((sum, a) => sum + (Number(a.amount) || 0), 0);
  const saldoPendiente = Math.max(0, totalContratado - totalAbonado);
  const saldoAFavor = Math.max(0, totalAbonado - totalContratado);

  return {
    advances,
    advanceLogs,
    summary: {
      totalContratado,
      totalAbonado,
      saldoPendiente,
      saldoAFavor,
    },
  };
}

export async function createEventAdvance(eventId, body, authUser = null) {
  const baseId = resolveBaseEventId(eventId);
  const amount = Math.max(0, Number(body.amount || 0));

  const advId = body.id || `adv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const dateVal = asDate(body.date || new Date().toISOString().slice(0, 10));
  const paymentType = body.paymentType || 'Efectivo';
  const voucherNumber = body.voucherNumber || '';
  const description = body.description || '';
  const createdByUserId =
    body.createdByUserId || (authUser?.id != null ? String(authUser.id) : null);
  const createdByName =
    body.createdByName || toStr(authUser?.nombre || authUser?.name).trim() || 'Sistema';
  const nowIso = body.createdAt || new Date().toISOString();

  const incomingEvidence = body.evidenceDataUrl || '';
  const datosEvidencia = incomingEvidence.startsWith('data:') ? incomingEvidence : null;
  const evidenceName = body.evidenceName || null;
  const evidenceType = body.evidenceType || null;
  const resolvedEvidenceUrl = datosEvidencia
    ? `/api/anticipos/${advId}/evidencia`
    : incomingEvidence;

  const advanceObj = {
    id: advId,
    date: dateVal,
    amount,
    paymentType,
    voucherNumber,
    description,
    createdByUserId,
    createdByName,
    createdAt: nowIso,
    evidenceDataUrl: resolvedEvidenceUrl,
    evidenceName,
    evidenceType,
  };

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.query(
      `INSERT INTO anticipos_evento
        (id, id_evento, fecha_anticipo, monto, tipo_pago, descripcion, numero_boleta, id_usuario_creador, nombre_usuario_creador, nombre_evidencia, tipo_evidencia, datos_evidencia, creado_en_iso)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        fecha_anticipo = VALUES(fecha_anticipo),
        monto = VALUES(monto),
        tipo_pago = VALUES(tipo_pago),
        descripcion = VALUES(descripcion),
        numero_boleta = VALUES(numero_boleta),
        nombre_evidencia = VALUES(nombre_evidencia),
        tipo_evidencia = VALUES(tipo_evidencia),
        datos_evidencia = COALESCE(VALUES(datos_evidencia), anticipos_evento.datos_evidencia)`,
      [
        advId,
        baseId,
        dateVal,
        amount,
        paymentType,
        description || null,
        voucherNumber || null,
        createdByUserId,
        createdByName,
        evidenceName,
        evidenceType,
        datosEvidencia,
        nowIso,
      ]
    );

    const logId = `ha_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const logDetail = `Registrado abono de Q ${amount.toFixed(2)} (${paymentType}${
      voucherNumber ? ` #${voucherNumber}` : ''
    }) - Aplicado por: ${createdByName}${description ? ` - ${description}` : ''}`;

    await conn.query(
      `INSERT INTO historial_anticipos
        (id, id_anticipo, id_evento, accion, id_usuario_actor, nombre_usuario_actor, detalle, creado_en_iso)
       VALUES (?, ?, ?, 'added', ?, ?, ?, ?)`,
      [logId, advId, baseId, createdByUserId, createdByName, logDetail, nowIso]
    );

    const [evRows] = await conn.query(
      'SELECT id, cotizacion_json FROM eventos WHERE id = ? OR id = ?',
      [baseId, eventId]
    );
    for (const evRow of evRows) {
      if (!evRow.cotizacion_json) continue;
      try {
        const q =
          typeof evRow.cotizacion_json === 'string'
            ? JSON.parse(evRow.cotizacion_json)
            : evRow.cotizacion_json;
        normalizeQuoteFinancials(q);
        if (!Array.isArray(q.advances)) q.advances = [];
        const existingIdx = q.advances.findIndex((a) => toStr(a.id) === advId);
        if (existingIdx >= 0) {
          q.advances[existingIdx] = advanceObj;
        } else {
          q.advances.unshift(advanceObj);
        }
        if (!Array.isArray(q.advanceLogs)) q.advanceLogs = [];
        q.advanceLogs.unshift({
          at: nowIso,
          tone: 'added',
          actorId: createdByUserId,
          actorName: createdByName,
          change: logDetail,
        });
        await conn.query('UPDATE eventos SET cotizacion_json = ? WHERE id = ?', [
          JSON.stringify(q),
          evRow.id,
        ]);
      } catch {
        // Ignorar JSON corrupto en cotizacion_json para no abortar el abono
      }
    }

    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }

  await touchLeadFollowUp(eventId, baseId);

  return { baseId, advance: advanceObj };
}

export async function updateEventAdvance(eventId, advanceId, body, authUser = null) {
  const baseId = resolveBaseEventId(eventId);
  const amount = Math.max(0, Number(body.amount || 0));
  const dateVal = asDate(body.date || new Date().toISOString().slice(0, 10));
  const paymentType = body.paymentType || 'Efectivo';
  const voucherNumber = body.voucherNumber || '';
  const description = body.description || '';
  const actorId =
    body.actorId ||
    body.editedByUserId ||
    (authUser?.id != null ? String(authUser.id) : null);
  const actorName =
    body.actorName ||
    body.editedByName ||
    toStr(authUser?.nombre || authUser?.name).trim() ||
    'Sistema';
  const nowIso = new Date().toISOString();
  const incomingEvidence = body.evidenceDataUrl || '';

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    let evidenceUpdateSql = '';
    const params = [
      dateVal,
      amount,
      paymentType,
      description || null,
      voucherNumber || null,
      actorId,
      actorName,
      nowIso,
    ];

    if (incomingEvidence.startsWith('data:')) {
      evidenceUpdateSql = ', datos_evidencia = ?, nombre_evidencia = ?, tipo_evidencia = ?';
      params.push(incomingEvidence, body.evidenceName || null, body.evidenceType || null);
    } else if (body.removeEvidence === true) {
      evidenceUpdateSql =
        ', datos_evidencia = NULL, nombre_evidencia = NULL, tipo_evidencia = NULL';
    }

    params.push(advanceId, baseId, eventId);

    await conn.query(
      `UPDATE anticipos_evento
       SET fecha_anticipo = ?,
           monto = ?,
           tipo_pago = ?,
           descripcion = ?,
           numero_boleta = ?,
           editado_por_id = ?,
           editado_por_nombre = ?,
           editado_en_iso = ?
           ${evidenceUpdateSql}
       WHERE id = ? AND (id_evento = ? OR id_evento = ?)`,
      params
    );

    const logId = `ha_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const logDetail = `Actualizado abono: Q ${amount.toFixed(2)} (${paymentType}${
      voucherNumber ? ` #${voucherNumber}` : ''
    }) - Modificado por: ${actorName}${description ? ` - ${description}` : ''}`;

    await conn.query(
      `INSERT INTO historial_anticipos
        (id, id_anticipo, id_evento, accion, id_usuario_actor, nombre_usuario_actor, detalle, creado_en_iso)
       VALUES (?, ?, ?, 'edited', ?, ?, ?, ?)`,
      [logId, advanceId, baseId, actorId, actorName, logDetail, nowIso]
    );

    const [evRows] = await conn.query(
      'SELECT id, cotizacion_json FROM eventos WHERE id = ? OR id = ?',
      [baseId, eventId]
    );
    for (const evRow of evRows) {
      if (!evRow.cotizacion_json) continue;
      try {
        const q =
          typeof evRow.cotizacion_json === 'string'
            ? JSON.parse(evRow.cotizacion_json)
            : evRow.cotizacion_json;
        normalizeQuoteFinancials(q);
        if (Array.isArray(q.advances)) {
          const idx = q.advances.findIndex((a) => toStr(a.id) === advanceId);
          if (idx >= 0) {
            q.advances[idx] = {
              ...q.advances[idx],
              date: dateVal,
              amount,
              paymentType,
              voucherNumber,
              description,
              editedByUserId: actorId,
              editedByName: actorName,
              editedAt: nowIso,
            };
            if (incomingEvidence.startsWith('data:')) {
              q.advances[idx].evidenceDataUrl = `/api/anticipos/${advanceId}/evidencia`;
              q.advances[idx].evidenceName = body.evidenceName || '';
              q.advances[idx].evidenceType = body.evidenceType || '';
            } else if (body.removeEvidence === true) {
              q.advances[idx].evidenceDataUrl = '';
              q.advances[idx].evidenceName = '';
              q.advances[idx].evidenceType = '';
            }
          }
        }
        if (!Array.isArray(q.advanceLogs)) q.advanceLogs = [];
        q.advanceLogs.unshift({
          at: nowIso,
          tone: 'edited',
          actorId,
          actorName,
          change: logDetail,
        });
        await conn.query('UPDATE eventos SET cotizacion_json = ? WHERE id = ?', [
          JSON.stringify(q),
          evRow.id,
        ]);
      } catch {
        // Ignorar JSON corrupto en cotizacion_json
      }
    }

    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }

  await touchLeadFollowUp(eventId, baseId);

  return { baseId, advanceId };
}

export async function deleteEventAdvance(eventId, advanceId, options = {}, authUser = null) {
  const baseId = resolveBaseEventId(eventId);
  const actorId =
    toStr(options.actorId).trim() || (authUser?.id != null ? String(authUser.id) : null);
  const actorName =
    toStr(options.actorName).trim() ||
    toStr(authUser?.nombre || authUser?.name).trim() ||
    'Sistema';
  const reason = toStr(options.reason).trim() || 'Eliminado por usuario';
  const nowIso = new Date().toISOString();

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [prevRows] = await conn.query(
      'SELECT id, monto, tipo_pago, numero_boleta FROM anticipos_evento WHERE id = ? AND (id_evento = ? OR id_evento = ?)',
      [advanceId, baseId, eventId]
    );
    const prevAmount = prevRows.length ? Number(prevRows[0].monto || 0) : 0;
    const prevType = prevRows.length ? toStr(prevRows[0].tipo_pago) : '';

    await conn.query(
      'DELETE FROM anticipos_evento WHERE id = ? AND (id_evento = ? OR id_evento = ?)',
      [advanceId, baseId, eventId]
    );

    const logId = `ha_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const logDetail = `Eliminado abono de Q ${prevAmount.toFixed(2)}${
      prevType ? ` (${prevType})` : ''
    }: ${reason} - Por: ${actorName}`;

    await conn.query(
      `INSERT INTO historial_anticipos
        (id, id_anticipo, id_evento, accion, id_usuario_actor, nombre_usuario_actor, detalle, creado_en_iso)
       VALUES (?, ?, ?, 'deleted', ?, ?, ?, ?)`,
      [logId, advanceId, baseId, actorId, actorName, logDetail, nowIso]
    );

    const [evRows] = await conn.query(
      'SELECT id, cotizacion_json FROM eventos WHERE id = ? OR id = ?',
      [baseId, eventId]
    );
    for (const evRow of evRows) {
      if (!evRow.cotizacion_json) continue;
      try {
        const q =
          typeof evRow.cotizacion_json === 'string'
            ? JSON.parse(evRow.cotizacion_json)
            : evRow.cotizacion_json;
        normalizeQuoteFinancials(q);
        if (Array.isArray(q.advances)) {
          q.advances = q.advances.filter((a) => toStr(a.id) !== advanceId);
        }
        if (!Array.isArray(q.advanceLogs)) q.advanceLogs = [];
        q.advanceLogs.unshift({
          at: nowIso,
          tone: 'deleted',
          actorId,
          actorName,
          change: logDetail,
        });
        await conn.query('UPDATE eventos SET cotizacion_json = ? WHERE id = ?', [
          JSON.stringify(q),
          evRow.id,
        ]);
      } catch {
        // Ignorar JSON corrupto en cotizacion_json
      }
    }

    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }

  await touchLeadFollowUp(eventId, baseId);

  return { baseId, deletedId: advanceId };
}
