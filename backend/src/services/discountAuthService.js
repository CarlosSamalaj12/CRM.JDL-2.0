import pool from '../config/db.js';
import { enviarNotificacionWebPush } from '../helpers/webPushHelper.js';

function str(value) {
  if (value === null || value === undefined) return '';
  return String(value);
}

export function formatDiscountAmountLabel(tipoDescuento, valorDescuento, montoDescuento) {
  const isPercent = str(tipoDescuento).trim().toUpperCase() === 'PERCENT';
  const monto = Number(montoDescuento ?? valorDescuento ?? 0);
  const formattedMonto = monto.toLocaleString('es-GT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (isPercent) {
    return `${Number(valorDescuento || 0)}% (Q ${formattedMonto})`;
  }
  return `Q ${formattedMonto}`;
}

export function isMissingEditColumnError(err) {
  return (
    err?.code === 'ER_BAD_FIELD_ERROR' ||
    /Unknown column '(editado|monto_anterior)'/i.test(str(err?.message))
  );
}

export async function ensureEditadoColumnsSafe(executor) {
  const columns = [
    'ALTER TABLE solicitudes_autorizacion ADD COLUMN editado TINYINT(1) NOT NULL DEFAULT 0',
    'ALTER TABLE solicitudes_autorizacion ADD COLUMN monto_anterior DECIMAL(12,2) NULL',
  ];
  let ok = true;
  for (const sql of columns) {
    try {
      await executor.query(sql);
    } catch (err) {
      if (err?.code !== 'ER_DUP_FIELDNAME' && !/Duplicate column name/i.test(str(err?.message))) {
        ok = false;
      }
    }
  }
  return ok;
}

export async function insertNotificationSafe(
  executor,
  { usuarioId, tipo, titulo, mensaje, idocupacion = null, comentarioId = null }
) {
  const targetUserId = str(usuarioId).trim();
  if (!targetUserId) return null;

  const parsedComentario = Number(comentarioId);
  const numericComentarioId =
    Number.isFinite(parsedComentario) && parsedComentario > 0 ? Math.trunc(parsedComentario) : null;
  const cleanOcupacion = str(idocupacion).trim() || null;

  const tryInsertSix = () =>
    executor.query(
      'INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, idocupacion, comentario_id) VALUES (?, ?, ?, ?, ?, ?)',
      [targetUserId, tipo, titulo, mensaje, cleanOcupacion, numericComentarioId]
    );

  const tryInsertFive = () =>
    executor.query(
      'INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, idocupacion) VALUES (?, ?, ?, ?, ?)',
      [targetUserId, tipo, titulo, mensaje, cleanOcupacion]
    );

  try {
    let result;
    try {
      [result] = await tryInsertSix();
    } catch (err) {
      const msg = str(err?.message);
      if (err?.code === 'WARN_DATA_TRUNCATED' || /truncated|enum|1265/i.test(msg)) {
        await executor.query(
          "ALTER TABLE notificaciones MODIFY COLUMN tipo VARCHAR(60) NOT NULL DEFAULT 'informe'"
        );
        try {
          [result] = await tryInsertSix();
        } catch (retryErr) {
          if (retryErr?.code === 'ER_BAD_FIELD_ERROR' || /Unknown column 'comentario_id'/i.test(str(retryErr?.message))) {
            [result] = await tryInsertFive();
          } else {
            throw retryErr;
          }
        }
      } else if (err?.code === 'ER_BAD_FIELD_ERROR' || /Unknown column 'comentario_id'/i.test(msg)) {
        [result] = await tryInsertFive();
      } else {
        throw err;
      }
    }

    const insertId = Number(result?.insertId || 0);
    return {
      targetUserId,
      payload: {
        id: insertId,
        usuario_id: targetUserId,
        tipo,
        titulo,
        mensaje,
        informe_id: null,
        idocupacion: cleanOcupacion,
        comentario_id: numericComentarioId,
        leido: 0,
        fecha_creacion: new Date(),
      },
    };
  } catch (err) {
    console.warn('[DISCOUNT-AUTH] Advertencia insertando notificación segura:', err.message);
    return null;
  }
}

export async function clearPendingAuthNotificationsSafe(executor, solicitudId, eventoId = '') {
  try {
    const parsedId = Number(solicitudId);
    const hasSolicId = Number.isFinite(parsedId) && parsedId > 0;
    const cleanEventoId = str(eventoId).trim();

    const conditions = [];
    const params = [];
    if (hasSolicId) {
      conditions.push('comentario_id = ?');
      params.push(Math.trunc(parsedId));
    }
    if (cleanEventoId) {
      conditions.push('idocupacion = ?');
      params.push(cleanEventoId);
    }
    if (conditions.length === 0) return [];

    const whereClause = `tipo = 'autorizacion_descuento' AND leido = 0 AND (${conditions.join(' OR ')})`;

    let rows;
    try {
      [rows] = await executor.query(
        `SELECT DISTINCT usuario_id FROM notificaciones WHERE ${whereClause}`,
        params
      );
      if (rows && rows.length > 0) {
        await executor.query(`UPDATE notificaciones SET leido = 1 WHERE ${whereClause}`, params);
      }
    } catch (err) {
      if (
        (err?.code === 'ER_BAD_FIELD_ERROR' || /Unknown column 'comentario_id'/i.test(str(err?.message))) &&
        cleanEventoId
      ) {
        const fallbackWhere = "tipo = 'autorizacion_descuento' AND leido = 0 AND idocupacion = ?";
        [rows] = await executor.query(
          `SELECT DISTINCT usuario_id FROM notificaciones WHERE ${fallbackWhere}`,
          [cleanEventoId]
        );
        if (rows && rows.length > 0) {
          await executor.query(`UPDATE notificaciones SET leido = 1 WHERE ${fallbackWhere}`, [
            cleanEventoId,
          ]);
        }
      } else {
        throw err;
      }
    }

    return (rows || []).map((r) => str(r.usuario_id).trim()).filter(Boolean);
  } catch (err) {
    console.warn('[DISCOUNT-AUTH] Advertencia limpiando notificaciones pendientes:', err.message);
    return [];
  }
}

export async function solicitarAutorizacion(payload) {
  const {
    eventoId,
    cotizacionId,
    tipoDescuento,
    valorDescuento,
    montoDescuento,
    solicitanteId,
    eventoNombre,
    eventoCliente,
    eventoFecha,
    eventoSalon,
    eventoTotal,
  } = payload;

  const cleanEventoId = str(eventoId).slice(0, 120);
  const cleanCotId = str(cotizacionId).slice(0, 120) || null;
  const cleanSolicitanteId = str(solicitanteId).slice(0, 120);
  const cleanEvNombre = str(eventoNombre).slice(0, 200);
  const cleanEvCliente = str(eventoCliente).slice(0, 200);
  const cleanEvFecha = str(eventoFecha).slice(0, 20);
  const cleanEvSalon = str(eventoSalon).slice(0, 100);
  const numValor = Number(valorDescuento || 0);
  const numMonto = Number(montoDescuento || 0);
  const numTotal = Number(eventoTotal || 0);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query(
      "SELECT id, monto_descuento, valor_descuento, tipo_descuento FROM solicitudes_autorizacion WHERE evento_id = ? AND estado = 'pendiente' ORDER BY fecha_solicitud DESC LIMIT 1",
      [cleanEventoId]
    );

    let solicitudId;
    let isUpdated = false;
    let prevMonto = null;

    if (existingRows && existingRows.length > 0) {
      solicitudId = Number(existingRows[0].id);
      prevMonto = Number(existingRows[0].monto_descuento || 0);
      isUpdated = true;

      const updateWithEditado = () =>
        conn.query(
          `UPDATE solicitudes_autorizacion SET
            cotizacion_id = ?,
            solicitante_id = ?,
            tipo_descuento = ?,
            valor_descuento = ?,
            monto_descuento = ?,
            monto_anterior = ?,
            editado = 1,
            evento_nombre = ?,
            evento_cliente = ?,
            evento_fecha = ?,
            evento_salon = ?,
            evento_total = ?,
            fecha_solicitud = NOW()
           WHERE id = ?`,
          [
            cleanCotId,
            cleanSolicitanteId,
            tipoDescuento,
            numValor,
            numMonto,
            prevMonto,
            cleanEvNombre,
            cleanEvCliente,
            cleanEvFecha,
            cleanEvSalon,
            numTotal,
            solicitudId,
          ]
        );

      const updateWithoutEditado = () =>
        conn.query(
          `UPDATE solicitudes_autorizacion SET
            cotizacion_id = ?,
            solicitante_id = ?,
            tipo_descuento = ?,
            valor_descuento = ?,
            monto_descuento = ?,
            evento_nombre = ?,
            evento_cliente = ?,
            evento_fecha = ?,
            evento_salon = ?,
            evento_total = ?,
            fecha_solicitud = NOW()
           WHERE id = ?`,
          [
            cleanCotId,
            cleanSolicitanteId,
            tipoDescuento,
            numValor,
            numMonto,
            cleanEvNombre,
            cleanEvCliente,
            cleanEvFecha,
            cleanEvSalon,
            numTotal,
            solicitudId,
          ]
        );

      try {
        await updateWithEditado();
      } catch (err) {
        if (!isMissingEditColumnError(err)) throw err;
        const altered = await ensureEditadoColumnsSafe(conn);
        if (altered) {
          try {
            await updateWithEditado();
          } catch (retryErr) {
            if (!isMissingEditColumnError(retryErr)) throw retryErr;
            await updateWithoutEditado();
          }
        } else {
          await updateWithoutEditado();
        }
      }
    } else {
      const insertWithEditado = () =>
        conn.query(
          `INSERT INTO solicitudes_autorizacion
            (evento_id, cotizacion_id, solicitante_id, tipo_descuento, valor_descuento, monto_descuento, estado, editado, evento_nombre, evento_cliente, evento_fecha, evento_salon, evento_total)
           VALUES (?, ?, ?, ?, ?, ?, 'pendiente', 0, ?, ?, ?, ?, ?)`,
          [
            cleanEventoId,
            cleanCotId,
            cleanSolicitanteId,
            tipoDescuento,
            numValor,
            numMonto,
            cleanEvNombre,
            cleanEvCliente,
            cleanEvFecha,
            cleanEvSalon,
            numTotal,
          ]
        );

      const insertWithoutEditado = () =>
        conn.query(
          `INSERT INTO solicitudes_autorizacion
            (evento_id, cotizacion_id, solicitante_id, tipo_descuento, valor_descuento, monto_descuento, estado, evento_nombre, evento_cliente, evento_fecha, evento_salon, evento_total)
           VALUES (?, ?, ?, ?, ?, ?, 'pendiente', ?, ?, ?, ?, ?)`,
          [
            cleanEventoId,
            cleanCotId,
            cleanSolicitanteId,
            tipoDescuento,
            numValor,
            numMonto,
            cleanEvNombre,
            cleanEvCliente,
            cleanEvFecha,
            cleanEvSalon,
            numTotal,
          ]
        );

      let insertResult;
      try {
        [insertResult] = await insertWithEditado();
      } catch (err) {
        if (!isMissingEditColumnError(err)) throw err;
        const altered = await ensureEditadoColumnsSafe(conn);
        if (altered) {
          try {
            [insertResult] = await insertWithEditado();
          } catch (retryErr) {
            if (!isMissingEditColumnError(retryErr)) throw retryErr;
            [insertResult] = await insertWithoutEditado();
          }
        } else {
          [insertResult] = await insertWithoutEditado();
        }
      }
      solicitudId = Number(insertResult.insertId);
    }

    const [[solicitanteRows], [autorizadores]] = await Promise.all([
      conn.query('SELECT nombre_completo FROM usuarios WHERE id = ? LIMIT 1', [cleanSolicitanteId]),
      conn.query(
        `SELECT id, nombre_completo
         FROM usuarios
         WHERE activo = 1
           AND id != ?
           AND (puede_autorizar_descuento = 1 OR LOWER(TRIM(COALESCE(rol, ''))) = 'admin')`,
        [cleanSolicitanteId]
      ),
    ]);

    const solicitanteNombre = str(solicitanteRows?.[0]?.nombre_completo || 'Vendedor');
    const autorizadoresList = (autorizadores || []).map((a) => ({
      id: str(a.id),
      nombreCompleto: str(a.nombre_completo),
    }));
    const autorizadorIds = autorizadoresList.map((a) => a.id).filter(Boolean);

    await conn.commit();

    // Post-commit: limpiar notificaciones previas si fue edición, guardar en campana y enviar Web Push
    const clearedUserIds = isUpdated
      ? await clearPendingAuthNotificationsSafe(pool, solicitudId, cleanEventoId)
      : [];

    const amountLabel = formatDiscountAmountLabel(tipoDescuento, numValor, numMonto);
    const evLabel = cleanEvNombre || cleanEventoId || 'Evento';
    const notifTitle = isUpdated
      ? 'Solicitud de Descuento Actualizada'
      : 'Nueva Solicitud de Descuento';
    const notifMsg = `${solicitanteNombre} solicitó ${amountLabel} para "${evLabel}"${cleanEvCliente ? ` (${cleanEvCliente})` : ''}`;

    const notifications = [];
    for (const auth of autorizadoresList) {
      const created = await insertNotificationSafe(pool, {
        usuarioId: auth.id,
        tipo: 'autorizacion_descuento',
        titulo: notifTitle,
        mensaje: notifMsg,
        idocupacion: cleanEventoId,
        comentarioId: solicitudId,
      });
      if (created) notifications.push(created);

      enviarNotificacionWebPush(auth.id, notifTitle, notifMsg, {
        url: '/autorizaciones',
        solicitudId,
      }).catch((pushErr) => {
        console.warn('[DISCOUNT-AUTH] Advertencia enviando web push al autorizador:', pushErr.message);
      });
    }

    return {
      ok: true,
      solicitudId,
      isUpdated,
      prevMonto,
      solicitanteNombre,
      autorizadores: autorizadoresList,
      autorizadorIds,
      notifications,
      clearedUserIds,
    };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

export async function cancelarAutorizacion({ eventoId, solicitanteId = '' }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const cleanEventoId = str(eventoId);
    const [rows] = await conn.query(
      "SELECT id, evento_nombre, monto_descuento FROM solicitudes_autorizacion WHERE evento_id = ? AND estado = 'pendiente'",
      [cleanEventoId]
    );

    if (!rows || rows.length === 0) {
      await conn.commit();
      return { ok: true, found: false, message: 'No había solicitudes pendientes', clearedUserIds: [] };
    }

    const solicitudId = Number(rows[0].id);
    await conn.query(
      "UPDATE solicitudes_autorizacion SET estado = 'cancelado', respuesta_motivo = 'Cancelado por el vendedor', fecha_respuesta = NOW() WHERE id = ?",
      [solicitudId]
    );
    await conn.commit();

    const clearedUserIds = await clearPendingAuthNotificationsSafe(pool, solicitudId, cleanEventoId);

    return {
      ok: true,
      found: true,
      solicitudId,
      eventoId: cleanEventoId,
      solicitanteId: str(solicitanteId),
      eventoNombre: str(rows[0].evento_nombre || ''),
      clearedUserIds,
    };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

export async function responderAutorizacion({ solicitudId, autorizadorId, estado, motivo }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.query(
      `UPDATE solicitudes_autorizacion
       SET estado = ?, autorizador_id = ?, respuesta_motivo = ?, fecha_respuesta = NOW()
       WHERE id = ? AND estado = 'pendiente'`,
      [estado, autorizadorId, motivo || null, solicitudId]
    );

    const [rows] = await conn.query('SELECT * FROM solicitudes_autorizacion WHERE id = ?', [solicitudId]);
    const solicitud = rows?.[0] || null;

    let responsePayload = null;
    if (solicitud) {
      const [[solicitanteRows], [autorizadorRows]] = await Promise.all([
        conn.query('SELECT id, correo, nombre_completo FROM usuarios WHERE id = ?', [solicitud.solicitante_id]),
        conn.query('SELECT id, correo, nombre_completo FROM usuarios WHERE id = ?', [autorizadorId]),
      ]);
      const solicitanteUser = solicitanteRows?.[0] || null;
      const autorizadorUser = autorizadorRows?.[0] || null;

      responsePayload = {
        solicitudId: Number(solicitud.id),
        eventoId: str(solicitud.evento_id),
        solicitanteId: str(solicitud.solicitante_id),
        solicitanteCorreo: str(solicitanteUser?.correo || ''),
        solicitanteNombre: str(solicitanteUser?.nombre_completo || 'Vendedor'),
        autorizadorId: str(autorizadorId),
        autorizadorNombre: str(autorizadorUser?.nombre_completo || 'Administración'),
        estado: str(solicitud.estado),
        motivo: solicitud.respuesta_motivo || null,
        tipoDescuento: str(solicitud.tipo_descuento),
        valorDescuento: Number(solicitud.valor_descuento),
        montoDescuento: Number(solicitud.monto_descuento),
        eventoNombre: str(solicitud.evento_nombre || ''),
        eventoCliente: str(solicitud.evento_cliente || ''),
        hasSolicitanteUser: Boolean(solicitanteUser),
      };
    }

    await conn.commit();

    const clearedUserIds = await clearPendingAuthNotificationsSafe(
      pool,
      Number(solicitudId),
      responsePayload?.eventoId || ''
    );

    let requesterNotification = null;
    // Notificación en campana + Web Push no bloqueante después del commit
    if (responsePayload?.hasSolicitanteUser) {
      const isApproved = estado === 'aprobado';
      const pushTitle = isApproved ? 'Descuento Autorizado' : 'Descuento No Autorizado';
      const pushBody = isApproved
        ? `El descuento para "${responsePayload.eventoNombre || 'Evento'}" ha sido autorizado.`
        : `El descuento para "${responsePayload.eventoNombre || 'Evento'}" fue rechazado${responsePayload.motivo ? `: ${responsePayload.motivo}` : ''}.`;

      requesterNotification = await insertNotificationSafe(pool, {
        usuarioId: responsePayload.solicitanteId,
        tipo: 'autorizacion_respuesta',
        titulo: pushTitle,
        mensaje: pushBody,
        idocupacion: responsePayload.eventoId,
        comentarioId: responsePayload.solicitudId,
      });

      enviarNotificacionWebPush(responsePayload.solicitanteId, pushTitle, pushBody, {
        url: '/reserva/' + encodeURIComponent(responsePayload.eventoId),
        solicitudId: responsePayload.solicitudId,
      }).catch((pushErr) => {
        console.warn('[DISCOUNT-AUTH] Advertencia enviando web push:', pushErr.message);
      });
    }

    return { ok: true, responsePayload, clearedUserIds, requesterNotification };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

export async function contarPendientes(userId = '') {
  const conn = await pool.getConnection();
  try {
    const cleanUid = str(userId).trim();
    const [rows] = await conn.query(
      `SELECT COUNT(*) AS total FROM solicitudes_autorizacion WHERE estado = 'pendiente' ${cleanUid ? 'AND solicitante_id != ?' : ''}`,
      cleanUid ? [cleanUid] : []
    );
    return { count: Number(rows?.[0]?.total || 0) };
  } finally {
    conn.release();
  }
}

export async function listarPendientes(userId = '') {
  const conn = await pool.getConnection();
  try {
    const cleanUid = str(userId).trim();
    const [rows] = await conn.query(
      `SELECT sa.*,
              COALESCE(u.nombre_completo, sa.solicitante_id) AS solicitante_nombre
       FROM solicitudes_autorizacion sa
       LEFT JOIN usuarios u ON u.id = sa.solicitante_id
       WHERE sa.estado = 'pendiente'
         ${cleanUid ? 'AND sa.solicitante_id != ?' : ''}
       ORDER BY sa.fecha_solicitud DESC`,
      cleanUid ? [cleanUid] : []
    );
    return (rows || []).map((r) => ({
      id: Number(r.id),
      eventoId: str(r.evento_id),
      cotizacionId: str(r.cotizacion_id),
      solicitanteId: str(r.solicitante_id),
      solicitanteNombre: str(r.solicitante_nombre),
      tipoDescuento: str(r.tipo_descuento),
      valorDescuento: Number(r.valor_descuento),
      montoDescuento: Number(r.monto_descuento),
      montoAnterior: Number(r.monto_anterior || 0),
      editado: Boolean(r.editado),
      estado: str(r.estado),
      eventoNombre: str(r.evento_nombre),
      eventoCliente: str(r.evento_cliente),
      eventoFecha: str(r.evento_fecha),
      eventoSalon: str(r.evento_salon),
      eventoTotal: Number(r.evento_total),
      fechaSolicitud: r.fecha_solicitud,
    }));
  } finally {
    conn.release();
  }
}

export async function listarHistorial() {
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query(`
      SELECT sa.*,
             COALESCE(u_sol.nombre_completo, sa.solicitante_id) AS solicitante_nombre,
             COALESCE(u_aut.nombre_completo, sa.autorizador_id) AS autorizador_nombre
      FROM solicitudes_autorizacion sa
      LEFT JOIN usuarios u_sol ON u_sol.id = sa.solicitante_id
      LEFT JOIN usuarios u_aut ON u_aut.id = sa.autorizador_id
      WHERE sa.estado IN ('aprobado', 'rechazado')
      ORDER BY sa.fecha_respuesta DESC, sa.fecha_solicitud DESC
      LIMIT 100
    `);
    return (rows || []).map((r) => ({
      id: Number(r.id),
      eventoId: str(r.evento_id),
      cotizacionId: str(r.cotizacion_id),
      solicitanteId: str(r.solicitante_id),
      solicitanteNombre: str(r.solicitante_nombre),
      autorizadorId: str(r.autorizador_id),
      autorizadorNombre: str(r.autorizador_nombre),
      tipoDescuento: str(r.tipo_descuento),
      valorDescuento: Number(r.valor_descuento),
      montoDescuento: Number(r.monto_descuento),
      estado: str(r.estado),
      eventoNombre: str(r.evento_nombre),
      eventoCliente: str(r.evento_cliente),
      eventoFecha: str(r.evento_fecha),
      eventoSalon: str(r.evento_salon),
      eventoTotal: Number(r.evento_total),
      respuestaMotivo: r.respuesta_motivo || null,
      fechaSolicitud: r.fecha_solicitud,
      fechaRespuesta: r.fecha_respuesta,
    }));
  } finally {
    conn.release();
  }
}

export async function obtenerEstadoEvento(eventoId) {
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query(
      'SELECT * FROM solicitudes_autorizacion WHERE evento_id = ? ORDER BY fecha_solicitud DESC LIMIT 1',
      [str(eventoId)]
    );
    if (!rows || rows.length === 0) return null;
    const r = rows[0];
    return {
      id: Number(r.id),
      estado: str(r.estado),
      tipoDescuento: str(r.tipo_descuento),
      valorDescuento: Number(r.valor_descuento),
      montoDescuento: Number(r.monto_descuento),
      montoAnterior: Number(r.monto_anterior || 0),
      editado: Boolean(r.editado),
      solicitanteId: str(r.solicitante_id),
      autorizadorId: str(r.autorizador_id),
      respuestaMotivo: r.respuesta_motivo || null,
      fechaSolicitud: r.fecha_solicitud,
      fechaRespuesta: r.fecha_respuesta,
    };
  } finally {
    conn.release();
  }
}
