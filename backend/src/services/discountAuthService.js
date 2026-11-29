import pool from '../config/db.js';
import { enviarNotificacionWebPush } from '../helpers/webPushHelper.js';

function str(value) {
  if (value === null || value === undefined) return '';
  return String(value);
}

function formatDiscountAmountLabel(tipoDescuento, valorDescuento, montoDescuento) {
  const monto = Number(montoDescuento || 0).toLocaleString('es-GT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (String(tipoDescuento || '').toUpperCase() === 'PERCENT') {
    return `${Number(valorDescuento || 0)}% (Q ${monto})`;
  }
  return `Q ${monto}`;
}

async function insertNotificationSafe(executor, { usuarioId, tipo, titulo, mensaje, idocupacion, comentarioId }) {
  const params = [
    str(usuarioId),
    str(tipo).slice(0, 60),
    str(titulo).slice(0, 180),
    str(mensaje),
    str(idocupacion).slice(0, 255) || null,
    Number.isFinite(Number(comentarioId)) && Number(comentarioId) > 0 ? Number(comentarioId) : null,
  ];
  const sql =
    'INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, idocupacion, comentario_id) VALUES (?, ?, ?, ?, ?, ?)';

  try {
    const [res] = await executor.query(sql, params);
    return Number(res.insertId);
  } catch (err) {
    const msg = String(err?.sqlMessage || err?.message || '');
    // Si la BD destino todavía tenía `tipo` como ENUM o sin `comentario_id`, intentar auto-alinear y reintentar una vez
    if (/truncated|enum|tipo/i.test(msg)) {
      try {
        await executor.query("ALTER TABLE notificaciones MODIFY COLUMN tipo VARCHAR(60) NOT NULL DEFAULT 'informe'");
        const [retryRes] = await executor.query(sql, params);
        return Number(retryRes.insertId);
      } catch (retryErr) {
        console.warn('[DISCOUNT-AUTH] No se pudo insertar notificación en campana (tipo):', retryErr.message);
        return null;
      }
    }
    if (/comentario_id|Unknown column/i.test(msg)) {
      try {
        const [fallbackRes] = await executor.query(
          'INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, idocupacion) VALUES (?, ?, ?, ?, ?)',
          params.slice(0, 5)
        );
        return Number(fallbackRes.insertId);
      } catch (fallbackErr) {
        console.warn('[DISCOUNT-AUTH] No se pudo insertar notificación en campana (fallback):', fallbackErr.message);
        return null;
      }
    }
    console.warn('[DISCOUNT-AUTH] No se pudo insertar notificación en campana:', msg);
    return null;
  }
}

async function clearPendingAuthNotificationsSafe(executor, solicitudId, eventoId) {
  try {
    const cleanId = Number.isFinite(Number(solicitudId)) ? Number(solicitudId) : -1;
    const cleanEvento = str(eventoId).slice(0, 255);
    const [rows] = await executor.query(
      `SELECT DISTINCT usuario_id
       FROM notificaciones
       WHERE tipo = 'autorizacion_descuento'
         AND leido = 0
         AND (comentario_id = ? OR idocupacion = ?)`,
      [cleanId, cleanEvento]
    );
    await executor.query(
      `UPDATE notificaciones
       SET leido = 1
       WHERE tipo = 'autorizacion_descuento'
         AND leido = 0
         AND (comentario_id = ? OR idocupacion = ?)`,
      [cleanId, cleanEvento]
    );
    return (rows || []).map((r) => str(r.usuario_id)).filter(Boolean);
  } catch (err) {
    console.warn('[DISCOUNT-AUTH] Advertencia limpiando notificaciones previas:', err.message);
    return [];
  }
}

async function ensureEditadoColumnsSafe(conn) {
  try {
    await conn.query(
      'ALTER TABLE solicitudes_autorizacion ADD COLUMN editado TINYINT(1) NOT NULL DEFAULT 0 AFTER estado'
    );
  } catch { /* ya existe o sin permisos */ }
  try {
    await conn.query(
      'ALTER TABLE solicitudes_autorizacion ADD COLUMN monto_anterior DECIMAL(12,2) NULL AFTER monto_descuento'
    );
  } catch { /* ya existe o sin permisos */ }
}

function isMissingEditColumnError(err) {
  return (
    err?.code === 'ER_BAD_FIELD_ERROR' &&
    /editado|monto_anterior/i.test(String(err?.sqlMessage || err?.message || ''))
  );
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

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const cleanEventoId = str(eventoId).slice(0, 120);
    const cleanSolicitanteId = str(solicitanteId).slice(0, 120);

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

      const updateWithEditSql = `UPDATE solicitudes_autorizacion SET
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
         WHERE id = ?`;
      const updateWithEditParams = [
        str(cotizacionId).slice(0, 120) || null,
        cleanSolicitanteId,
        tipoDescuento,
        Number(valorDescuento || 0),
        Number(montoDescuento || 0),
        prevMonto,
        str(eventoNombre).slice(0, 200),
        str(eventoCliente).slice(0, 200),
        str(eventoFecha).slice(0, 20),
        str(eventoSalon).slice(0, 100),
        Number(eventoTotal || 0),
        solicitudId,
      ];

      try {
        await conn.query(updateWithEditSql, updateWithEditParams);
      } catch (updateErr) {
        if (!isMissingEditColumnError(updateErr)) throw updateErr;
        console.warn('[DISCOUNT-AUTH] Columnas editado/monto_anterior faltantes, ejecutando auto-migración...');
        await ensureEditadoColumnsSafe(conn);
        try {
          await conn.query(updateWithEditSql, updateWithEditParams);
        } catch {
          await conn.query(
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
              str(cotizacionId).slice(0, 120) || null,
              cleanSolicitanteId,
              tipoDescuento,
              Number(valorDescuento || 0),
              Number(montoDescuento || 0),
              str(eventoNombre).slice(0, 200),
              str(eventoCliente).slice(0, 200),
              str(eventoFecha).slice(0, 20),
              str(eventoSalon).slice(0, 100),
              Number(eventoTotal || 0),
              solicitudId,
            ]
          );
        }
      }
    } else {
      const insertWithEditSql = `INSERT INTO solicitudes_autorizacion
          (evento_id, cotizacion_id, solicitante_id, tipo_descuento, valor_descuento, monto_descuento, estado, editado, evento_nombre, evento_cliente, evento_fecha, evento_salon, evento_total)
         VALUES (?, ?, ?, ?, ?, ?, 'pendiente', 0, ?, ?, ?, ?, ?)`;
      const insertBaseParams = [
        cleanEventoId,
        str(cotizacionId).slice(0, 120) || null,
        cleanSolicitanteId,
        tipoDescuento,
        Number(valorDescuento || 0),
        Number(montoDescuento || 0),
        str(eventoNombre).slice(0, 200),
        str(eventoCliente).slice(0, 200),
        str(eventoFecha).slice(0, 20),
        str(eventoSalon).slice(0, 100),
        Number(eventoTotal || 0),
      ];

      let result;
      try {
        [result] = await conn.query(insertWithEditSql, insertBaseParams);
      } catch (insertErr) {
        if (!isMissingEditColumnError(insertErr)) throw insertErr;
        console.warn('[DISCOUNT-AUTH] Columna editado faltante en solicitudes_autorizacion, ejecutando auto-migración...');
        await ensureEditadoColumnsSafe(conn);
        try {
          [result] = await conn.query(insertWithEditSql, insertBaseParams);
        } catch {
          [result] = await conn.query(
            `INSERT INTO solicitudes_autorizacion
              (evento_id, cotizacion_id, solicitante_id, tipo_descuento, valor_descuento, monto_descuento, estado, evento_nombre, evento_cliente, evento_fecha, evento_salon, evento_total)
             VALUES (?, ?, ?, ?, ?, ?, 'pendiente', ?, ?, ?, ?, ?)`,
            insertBaseParams
          );
        }
      }
      solicitudId = Number(result.insertId);
    }

    const [[solicitanteRows], [autorizadores]] = await Promise.all([
      conn.query('SELECT nombre_completo, nombre FROM usuarios WHERE id = ? LIMIT 1', [cleanSolicitanteId]),
      conn.query(
        `SELECT id, nombre_completo
         FROM usuarios
         WHERE activo = 1
           AND id != ?
           AND (puede_autorizar_descuento = 1 OR LOWER(TRIM(COALESCE(rol, ''))) = 'admin')`,
        [cleanSolicitanteId]
      ),
    ]);

    await conn.commit();

    const solicitanteNombre = str(
      solicitanteRows?.[0]?.nombre_completo || solicitanteRows?.[0]?.nombre || cleanSolicitanteId
    );
    const discountLabel = formatDiscountAmountLabel(tipoDescuento, valorDescuento, montoDescuento);
    const evLabel = str(eventoNombre || cleanEventoId || 'Evento');
    const notifTitulo = isUpdated ? 'Solicitud de descuento actualizada' : 'Nueva solicitud de descuento';
    const notifMensaje = `${solicitanteNombre} solicita descuento de ${discountLabel} para "${evLabel}"${eventoCliente ? ` (${eventoCliente})` : ''}.`;

    // Notificaciones en campana (no bloqueante después del commit)
    if (isUpdated) {
      await clearPendingAuthNotificationsSafe(pool, solicitudId, cleanEventoId);
    }

    const notifications = [];
    for (const auth of autorizadores || []) {
      const authId = str(auth.id);
      if (!authId) continue;
      const notifId = await insertNotificationSafe(pool, {
        usuarioId: authId,
        tipo: 'autorizacion_descuento',
        titulo: notifTitulo,
        mensaje: notifMensaje,
        idocupacion: cleanEventoId,
        comentarioId: solicitudId,
      });
      if (notifId) {
        notifications.push({
          targetUserId: authId,
          payload: {
            id: notifId,
            usuario_id: authId,
            tipo: 'autorizacion_descuento',
            titulo: notifTitulo,
            mensaje: notifMensaje,
            informe_id: null,
            idocupacion: cleanEventoId,
            comentario_id: solicitudId,
            leido: 0,
            fecha_creacion: new Date(),
          },
        });
      }
    }

    // Web Push no bloqueante a todos los autorizadores (admins + usuarios con permiso)
    for (const auth of autorizadores || []) {
      const authId = str(auth.id);
      if (!authId) continue;
      enviarNotificacionWebPush(authId, notifTitulo, notifMensaje, {
        url: '/autorizaciones',
        solicitudId,
        eventoId: cleanEventoId,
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
      notifications,
      autorizadores: (autorizadores || []).map((a) => ({
        id: str(a.id),
        nombreCompleto: str(a.nombre_completo),
      })),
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
      return { ok: true, found: false, message: 'No había solicitudes pendientes' };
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
    let clearedUserIds = [];
    let requesterNotification = null;

    if (solicitud) {
      const cleanEventoId = str(solicitud.evento_id);
      const [[solicitanteRows], [autorizadorRows]] = await Promise.all([
        conn.query('SELECT id, correo, nombre_completo FROM usuarios WHERE id = ?', [solicitud.solicitante_id]),
        conn.query('SELECT id, correo, nombre_completo FROM usuarios WHERE id = ?', [autorizadorId]),
      ]);
      const solicitanteUser = solicitanteRows?.[0] || null;
      const autorizadorUser = autorizadorRows?.[0] || null;

      responsePayload = {
        solicitudId: Number(solicitud.id),
        eventoId: cleanEventoId,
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

    if (responsePayload) {
      clearedUserIds = await clearPendingAuthNotificationsSafe(
        pool,
        responsePayload.solicitudId,
        responsePayload.eventoId
      );

      if (responsePayload.hasSolicitanteUser && responsePayload.solicitanteId) {
        const pushTitle = estado === 'aprobado' ? 'Descuento Autorizado' : 'Descuento No Autorizado';
        const pushBody = estado === 'aprobado'
          ? `El descuento para "${responsePayload.eventoNombre || 'Evento'}" ha sido autorizado.`
          : `El descuento para "${responsePayload.eventoNombre || 'Evento'}" fue rechazado${responsePayload.motivo ? `: ${responsePayload.motivo}` : ''}.`;

        const notifId = await insertNotificationSafe(pool, {
          usuarioId: responsePayload.solicitanteId,
          tipo: 'autorizacion_respuesta',
          titulo: pushTitle,
          mensaje: pushBody,
          idocupacion: responsePayload.eventoId,
          comentarioId: responsePayload.solicitudId,
        });

        if (notifId) {
          requesterNotification = {
            targetUserId: responsePayload.solicitanteId,
            payload: {
              id: notifId,
              usuario_id: responsePayload.solicitanteId,
              tipo: 'autorizacion_respuesta',
              titulo: pushTitle,
              mensaje: pushBody,
              informe_id: null,
              idocupacion: responsePayload.eventoId,
              comentario_id: responsePayload.solicitudId,
              leido: 0,
              fecha_creacion: new Date(),
            },
          };
        }

        enviarNotificacionWebPush(responsePayload.solicitanteId, pushTitle, pushBody, {
          url: `/reserva/${encodeURIComponent(responsePayload.eventoId)}`,
          solicitudId: responsePayload.solicitudId,
          eventoId: responsePayload.eventoId,
        }).catch((pushErr) => {
          console.warn('[DISCOUNT-AUTH] Advertencia enviando web push:', pushErr.message);
        });
      }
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
