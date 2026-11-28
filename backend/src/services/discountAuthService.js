import pool from '../config/db.js';
import { enviarNotificacionWebPush } from '../helpers/webPushHelper.js';

function str(value) {
  if (value === null || value === undefined) return '';
  return String(value);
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

    const [existingRows] = await conn.query(
      "SELECT id, monto_descuento, valor_descuento, tipo_descuento FROM solicitudes_autorizacion WHERE evento_id = ? AND estado = 'pendiente' ORDER BY fecha_solicitud DESC LIMIT 1",
      [str(eventoId).slice(0, 120)]
    );

    let solicitudId;
    let isUpdated = false;
    let prevMonto = null;

    if (existingRows && existingRows.length > 0) {
      solicitudId = Number(existingRows[0].id);
      prevMonto = Number(existingRows[0].monto_descuento || 0);
      isUpdated = true;

      await conn.query(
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
          str(cotizacionId).slice(0, 120) || null,
          str(solicitanteId).slice(0, 120),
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
        ]
      );
    } else {
      const [result] = await conn.query(
        `INSERT INTO solicitudes_autorizacion
          (evento_id, cotizacion_id, solicitante_id, tipo_descuento, valor_descuento, monto_descuento, estado, editado, evento_nombre, evento_cliente, evento_fecha, evento_salon, evento_total)
         VALUES (?, ?, ?, ?, ?, ?, 'pendiente', 0, ?, ?, ?, ?, ?)`,
        [
          str(eventoId).slice(0, 120),
          str(cotizacionId).slice(0, 120) || null,
          str(solicitanteId).slice(0, 120),
          tipoDescuento,
          Number(valorDescuento || 0),
          Number(montoDescuento || 0),
          str(eventoNombre).slice(0, 200),
          str(eventoCliente).slice(0, 200),
          str(eventoFecha).slice(0, 20),
          str(eventoSalon).slice(0, 100),
          Number(eventoTotal || 0),
        ]
      );
      solicitudId = Number(result.insertId);
    }

    const [autorizadores] = await conn.query(
      'SELECT id, nombre_completo FROM usuarios WHERE puede_autorizar_descuento = 1 AND activo = 1 AND id != ?',
      [str(solicitanteId)]
    );

    await conn.commit();

    return {
      ok: true,
      solicitudId,
      isUpdated,
      prevMonto,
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
    const [rows] = await conn.query(
      "SELECT id, evento_nombre, monto_descuento FROM solicitudes_autorizacion WHERE evento_id = ? AND estado = 'pendiente'",
      [str(eventoId)]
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

    return {
      ok: true,
      found: true,
      solicitudId,
      eventoId: str(eventoId),
      solicitanteId: str(solicitanteId),
      eventoNombre: str(rows[0].evento_nombre || ''),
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

    // Web Push no bloqueante después del commit
    if (responsePayload?.hasSolicitanteUser) {
      const pushTitle = estado === 'aprobado' ? 'Descuento Autorizado' : 'Descuento No Autorizado';
      const pushBody = estado === 'aprobado'
        ? `El descuento para "${responsePayload.eventoNombre || 'Evento'}" ha sido autorizado.`
        : `El descuento para "${responsePayload.eventoNombre || 'Evento'}" fue rechazado${responsePayload.motivo ? `: ${responsePayload.motivo}` : ''}.`;

      enviarNotificacionWebPush(responsePayload.solicitanteId, pushTitle, pushBody, {
        url: `/calendar?search=${encodeURIComponent(responsePayload.eventoNombre || '')}`,
        solicitudId: responsePayload.solicitudId,
      }).catch((pushErr) => {
        console.warn('[DISCOUNT-AUTH] Advertencia enviando web push:', pushErr.message);
      });
    }

    return { ok: true, responsePayload };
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
