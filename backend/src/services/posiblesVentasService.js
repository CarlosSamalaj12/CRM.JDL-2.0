import pool from '../config/db.js';
import { enviarNotificacionWebPush } from '../helpers/webPushHelper.js';

const ESTATUS_CONFIRMADO = 4;
const ESTATUS_PRE_RESERVA = 7;
const ESTATUS_MANTENIMIENTO = 8;

const LINKED_EVENT_SELECT = `
  COALESCE(e_direct.estado, ev.Estatuscotizacion) AS linked_estatus,
  COALESCE(e_direct.fecha_evento, ev.FechaEvento) AS linked_fecha,
  COALESCE(e_direct.id_usuario, u_legacy.id) AS linked_usuario_id,
  COALESCE(u_direct.nombre, ev.Vendedor) AS atendido_por_nombre,
  e_direct.creado_en AS linked_creado_en,
  e_direct.actualizado_en AS linked_actualizado_en,
  (
    SELECT MAX(re.creado_en_fila)
      FROM recordatorios_evento re
     WHERE re.clave_evento = pv.evento_id
        OR re.clave_evento = SUBSTRING_INDEX(pv.evento_id, '_s', 1)
        OR SUBSTRING_INDEX(re.clave_evento, '_s', 1) = pv.evento_id
  ) AS linked_recordatorio_en,
  (
    SELECT MAX(ce.cotizado_en_iso)
      FROM cotizaciones_evento ce
     WHERE ce.id_evento = pv.evento_id
        OR ce.id_evento = SUBSTRING_INDEX(pv.evento_id, '_s', 1)
        OR SUBSTRING_INDEX(ce.id_evento, '_s', 1) = pv.evento_id
  ) AS linked_cotizacion_en
`;

const LINKED_EVENT_JOIN = `
  LEFT JOIN eventos e_direct
    ON e_direct.id = pv.evento_id
    OR (
      e_direct.id = SUBSTRING_INDEX(pv.evento_id, '_s', 1)
      AND NOT EXISTS (SELECT 1 FROM eventos e_sub WHERE e_sub.id = pv.evento_id)
    )
  LEFT JOIN usuarios u_direct
    ON u_direct.id = e_direct.id_usuario
  LEFT JOIN tbl_seguimientocotizaciones ev
    ON ev.Idocupacion = pv.evento_id
    OR (
      ev.Idocupacion = SUBSTRING_INDEX(pv.evento_id, '_s', 1)
      AND NOT EXISTS (SELECT 1 FROM tbl_seguimientocotizaciones ev_sub WHERE ev_sub.Idocupacion = pv.evento_id)
    )
  LEFT JOIN usuarios u_legacy
    ON TRIM(u_legacy.nombre) = TRIM(ev.Vendedor)
`;

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function normalizeRole(role) {
  return String(role || '').trim().toLowerCase();
}

function isCoordinatorRole(rol) {
  return rol.includes('coordinad') || rol === 'eventos';
}

function assertAdmin(user) {
  if (normalizeRole(user?.rol) !== 'admin') {
    throw createHttpError(403, 'Solo administradores pueden realizar esta acción');
  }
}

export function esFechaPasada(fecha) {
  if (!fecha) return false;
  const d = fecha instanceof Date ? fecha : new Date(fecha);
  if (Number.isNaN(d.getTime())) return false;
  const f = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const hoy = new Date();
  const h = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return f.getTime() < h.getTime();
}

export function computeEstado(lead, linkedEvent) {
  const eventoId = String(lead?.evento_id || '').trim();
  if (eventoId) {
    if (
      linkedEvent &&
      linkedEvent.linked_estatus !== null &&
      linkedEvent.linked_estatus !== undefined
    ) {
      const rawStatus = String(linkedEvent.linked_estatus).trim().toLowerCase();
      const numStatus = Number(linkedEvent.linked_estatus);

      if (rawStatus.includes('cancel') || rawStatus.includes('perdid') || rawStatus === '0') {
        return 'perdida';
      }

      if (numStatus === ESTATUS_CONFIRMADO || rawStatus.includes('confirm')) {
        return 'ganada';
      }

      if (
        numStatus === ESTATUS_PRE_RESERVA ||
        numStatus === ESTATUS_MANTENIMIENTO ||
        rawStatus.includes('pre') ||
        rawStatus.includes('manten') ||
        rawStatus.includes('cotiz') ||
        rawStatus.includes('reserva') ||
        rawStatus.includes('seguim') ||
        rawStatus.includes('espera')
      ) {
        return 'en_proceso';
      }

      if (esFechaPasada(lead?.fecha_evento || linkedEvent?.linked_fecha)) {
        return 'perdida';
      }

      return 'en_proceso';
    }
    return 'perdida';
  }
  return esFechaPasada(lead?.fecha_evento) ? 'perdida' : 'pendiente';
}

function parseJsonList(value) {
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function toDateStr(value) {
  if (!value) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const yyyy = value.getFullYear();
    const mm = String(value.getMonth() + 1).padStart(2, '0');
    const dd = String(value.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  const raw = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  return null;
}

export function getLatestDate(...dates) {
  let latest = null;
  let latestTime = -Infinity;
  for (const d of dates) {
    if (!d) continue;
    const t = new Date(d).getTime();
    if (!Number.isNaN(t) && t > latestTime) {
      latestTime = t;
      latest = d;
    }
  }
  return latest;
}

export function buildLead(row) {
  const derived =
    row.linked_estatus !== undefined
      ? computeEstado(
          { fecha_evento: row.fecha_evento, evento_id: row.evento_id },
          row.linked_estatus === null
            ? null
            : { linked_estatus: row.linked_estatus, linked_fecha: row.linked_fecha }
        )
      : row.estado || 'pendiente';

  return {
    id: row.id,
    nombreCliente: row.nombre_cliente,
    telefono: row.telefono,
    correo: row.correo,
    fechaEvento: toDateStr(row.fecha_evento),
    salones: parseJsonList(row.salones_json),
    pax: row.pax === null || row.pax === undefined ? null : Number(row.pax),
    servicios: parseJsonList(row.servicios_json),
    notas: row.notas,
    vendedorId: row.vendedor_id,
    vendedorNombre: row.vendedor_nombre || null,
    creadoPorId: row.creado_por_id,
    creadoPorNombre: row.creado_por_nombre || null,
    estado: derived,
    ultimoSeguimientoEn:
      getLatestDate(
        row.ultimo_seguimiento_en,
        row.evento_id ? row.linked_recordatorio_en : null,
        row.evento_id ? row.linked_cotizacion_en : null,
        row.evento_id ? row.linked_actualizado_en : null,
        row.evento_id ? row.linked_creado_en : null
      ) ||
      row.ultimo_seguimiento_en ||
      (row.evento_id ? row.actualizado_en || row.creado_en : null),
    primerSeguimientoEn:
      row.primer_seguimiento_en ||
      (row.evento_id ? row.linked_creado_en || row.actualizado_en || row.creado_en : null),
    eventoId: row.evento_id || null,
    atendidoPorId: row.linked_usuario_id || null,
    atendidoPorNombre: row.atendido_por_nombre || null,
    tomadoPorOtro: Boolean(
      row.evento_id &&
        row.vendedor_id &&
        row.linked_usuario_id &&
        String(row.vendedor_id).trim() !== String(row.linked_usuario_id).trim()
    ),
    creadoEn: row.creado_en,
    actualizadoEn: row.actualizado_en || null,
    asignadoEn: row.asignado_en || null,
    deletedAt: row.deleted_at || null,
    deletedPorId: row.deleted_por_id || null,
    deletedPorNombre: row.deleted_por_nombre || null,
  };
}

async function logHistorial({ idPosibleVenta, accion, actor, snapshot = null, detalle = null }) {
  try {
    const id = `hpv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    await pool.query(
      `INSERT INTO historial_posibles_ventas
         (id, id_posible_venta, accion, id_usuario_actor, nombre_usuario_actor, snapshot_json, detalle)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        String(idPosibleVenta),
        accion,
        actor?.id ? String(actor.id) : null,
        actor?.nombre || actor?.fullName || actor?.name || null,
        snapshot ? JSON.stringify(snapshot) : null,
        detalle || null,
      ]
    );
  } catch (err) {
    console.error('[PosiblesVentas] No se pudo escribir en historial:', err.message || err);
  }
}

async function notificarVendedor(io, leadId, vendedorId, clienteNombre, detalle) {
  if (!vendedorId) return;

  const esReasignacion = String(detalle || '').trim().toLowerCase() === 'reasignada';
  const titulo = esReasignacion ? 'Evento reasignado' : 'Nuevo evento asignado';
  const mensaje = esReasignacion
    ? `${clienteNombre} — te fue reasignado.`
    : `${clienteNombre}${detalle ? ` · ${detalle}` : ''} — te fue asignado un nuevo evento.`;

  try {
    const [notifResult] = await pool.query(
      'INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, idocupacion) VALUES (?, ?, ?, ?, ?)',
      [String(vendedorId), 'posible_venta', titulo, mensaje, String(leadId)]
    );

    if (io) {
      io.to(`usuario:${vendedorId}`).emit('notificacion:created', {
        id: notifResult.insertId,
        usuario_id: vendedorId,
        tipo: 'posible_venta',
        titulo,
        mensaje,
        informe_id: null,
        idocupacion: String(leadId),
        comentario_id: null,
        posibleVentaId: leadId,
        leido: 0,
        fecha_creacion: new Date(),
      });
    }

    enviarNotificacionWebPush(vendedorId, titulo, mensaje, {
      url: `/posibles-ventas?focus=${leadId}`,
    }).catch((err) => console.error('[WebPush] Error enviando push posible venta:', err));
  } catch (err) {
    console.error('[PosiblesVentas] Error al notificar vendedor:', err.message || err);
  }
}

async function notificarVendedorMensaje(io, leadId, vendedorId, clienteNombre, mensajeCustom) {
  if (!vendedorId) return null;
  const titulo = 'Recordatorio de seguimiento';
  const mensaje = `${clienteNombre} — ${mensajeCustom}`;

  try {
    const [notifResult] = await pool.query(
      'INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, idocupacion) VALUES (?, ?, ?, ?, ?)',
      [String(vendedorId), 'recordatorio_seguimiento', titulo, mensaje, String(leadId)]
    );

    if (io) {
      io.to(`usuario:${vendedorId}`).emit('notificacion:created', {
        id: notifResult.insertId,
        usuario_id: vendedorId,
        tipo: 'recordatorio_seguimiento',
        titulo,
        mensaje,
        informe_id: null,
        idocupacion: String(leadId),
        comentario_id: null,
        posibleVentaId: leadId,
        leido: 0,
        fecha_creacion: new Date(),
      });
    }

    enviarNotificacionWebPush(vendedorId, titulo, mensaje, {
      url: `/posibles-ventas?focus=${leadId}`,
    }).catch((err) =>
      console.error('[WebPush] Error enviando push recordatorio seguimiento:', err)
    );

    return notifResult.insertId;
  } catch (err) {
    console.error(
      '[PosiblesVentas] Error al notificar vendedor (recordatorio):',
      err.message || err
    );
    return null;
  }
}

export async function syncAllEstados({ onlyIds = null } = {}) {
  try {
    const where =
      onlyIds && onlyIds.length
        ? `WHERE pv.deleted_at IS NULL AND pv.id IN (${onlyIds.map(() => '?').join(',')})`
        : 'WHERE pv.deleted_at IS NULL';

    const [rows] = await pool.query(
      `SELECT pv.id, pv.fecha_evento, pv.evento_id, pv.estado,
              COALESCE(e_direct.estado, ev.Estatuscotizacion) AS linked_estatus,
              COALESCE(e_direct.fecha_evento, ev.FechaEvento) AS linked_fecha
         FROM posibles_ventas pv
         LEFT JOIN eventos e_direct
           ON e_direct.id = pv.evento_id
           OR (
             e_direct.id = SUBSTRING_INDEX(pv.evento_id, '_s', 1)
             AND NOT EXISTS (SELECT 1 FROM eventos e_sub WHERE e_sub.id = pv.evento_id)
           )
         LEFT JOIN tbl_seguimientocotizaciones ev
           ON ev.Idocupacion = pv.evento_id
           OR (
             ev.Idocupacion = SUBSTRING_INDEX(pv.evento_id, '_s', 1)
             AND NOT EXISTS (SELECT 1 FROM tbl_seguimientocotizaciones ev_sub WHERE ev_sub.Idocupacion = pv.evento_id)
           )
         ${where}`,
      onlyIds && onlyIds.length ? onlyIds : []
    );

    const updates = [];
    for (const row of rows) {
      const derived = computeEstado(
        { fecha_evento: row.fecha_evento, evento_id: row.evento_id },
        row.linked_estatus === null || row.linked_estatus === undefined
          ? null
          : { linked_estatus: row.linked_estatus, linked_fecha: row.linked_fecha }
      );
      if (derived !== row.estado) {
        updates.push({ id: row.id, estado: derived });
      }
    }

    for (const u of updates) {
      await pool.query('UPDATE posibles_ventas SET estado = ? WHERE id = ?', [u.estado, u.id]);
    }

    await pool
      .query(
        `UPDATE posibles_ventas pv
         JOIN eventos e ON e.id = pv.evento_id OR e.id = SUBSTRING_INDEX(pv.evento_id, '_s', 1)
         SET pv.primer_seguimiento_en = COALESCE(pv.primer_seguimiento_en, e.creado_en),
             pv.ultimo_seguimiento_en = COALESCE(pv.ultimo_seguimiento_en, e.actualizado_en, e.creado_en)
         WHERE pv.evento_id IS NOT NULL AND pv.primer_seguimiento_en IS NULL`
      )
      .catch(() => {});

    await pool
      .query(
        `UPDATE posibles_ventas
         SET asignado_en = creado_en
         WHERE asignado_en IS NULL AND vendedor_id IS NOT NULL`
      )
      .catch(() => {});

    return { changed: updates.length };
  } catch (err) {
    console.error('[PosiblesVentas] syncAllEstados error:', err.message || err);
    return { changed: 0, error: err.message || String(err) };
  }
}

export async function listPosiblesVentas(user) {
  const userId = String(user?.id || '');
  const rol = normalizeRole(user?.rol);

  let where = 'WHERE pv.deleted_at IS NULL';
  const params = [];
  if (isCoordinatorRole(rol)) {
    where += ' AND (pv.vendedor_id = ? OR pv.creado_por_id = ?)';
    params.push(userId, userId);
  }

  const [rows] = await pool.query(
    `SELECT pv.*, ${LINKED_EVENT_SELECT},
            v.nombre AS vendedor_nombre,
            c.nombre AS creado_por_nombre
     FROM posibles_ventas pv
     ${LINKED_EVENT_JOIN}
     LEFT JOIN usuarios v ON v.id = pv.vendedor_id
     LEFT JOIN usuarios c ON c.id = pv.creado_por_id
     ${where}
     ORDER BY pv.creado_en DESC, pv.id DESC`,
    params
  );

  setImmediate(() => {
    const ids = rows.map((r) => r.id);
    if (ids.length) syncAllEstados({ onlyIds: ids }).catch(() => {});
  });

  return rows.map(buildLead);
}

export async function getPosibleVentaById(id, user) {
  const userId = String(user?.id || '');
  const rol = normalizeRole(user?.rol);

  const [rows] = await pool.query(
    `SELECT pv.*, ${LINKED_EVENT_SELECT},
            v.nombre AS vendedor_nombre,
            c.nombre AS creado_por_nombre
     FROM posibles_ventas pv
     ${LINKED_EVENT_JOIN}
     LEFT JOIN usuarios v ON v.id = pv.vendedor_id
     LEFT JOIN usuarios c ON c.id = pv.creado_por_id
     WHERE pv.id = ? AND pv.deleted_at IS NULL`,
    [id]
  );
  if (rows.length === 0) {
    throw createHttpError(404, 'Evento asignado no encontrado');
  }
  const lead = rows[0];

  if (isCoordinatorRole(rol)) {
    if (String(lead.vendedor_id || '') !== userId && String(lead.creado_por_id || '') !== userId) {
      throw createHttpError(403, 'No tienes permiso para ver este evento asignado');
    }
  }

  setImmediate(() => {
    syncAllEstados({ onlyIds: [lead.id] }).catch(() => {});
  });

  return buildLead(lead);
}

export async function createPosibleVenta(body, user, io = null) {
  const rol = normalizeRole(user?.rol);
  if (isCoordinatorRole(rol)) {
    throw createHttpError(
      403,
      'Los coordinadores no tienen permiso para registrar eventos asignados'
    );
  }

  const nombre = String(body.nombreCliente || '').trim();
  const creadoPorId = String(user?.id || '');
  const vendedorTrim = String(body.vendedorId || '').trim() || null;

  const [result] = await pool.query(
    `INSERT INTO posibles_ventas
       (nombre_cliente, telefono, correo, fecha_evento, salones_json, pax, servicios_json, notas, vendedor_id, creado_por_id, estado, asignado_en)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendiente', ${vendedorTrim ? 'NOW()' : 'NULL'})`,
    [
      nombre,
      String(body.telefono || '').trim() || null,
      String(body.correo || '').trim() || null,
      toDateStr(body.fechaEvento),
      JSON.stringify(Array.isArray(body.salones) ? body.salones : []),
      body.pax !== null && body.pax !== undefined && body.pax !== '' ? Number(body.pax) : null,
      JSON.stringify(Array.isArray(body.servicios) ? body.servicios : []),
      String(body.notas || '').trim() || null,
      vendedorTrim,
      creadoPorId,
    ]
  );

  const leadId = result.insertId;

  setImmediate(() => {
    syncAllEstados({ onlyIds: [leadId] }).catch(() => {});
  });

  if (vendedorTrim) {
    const fechaTexto = toDateStr(body.fechaEvento) || '';
    const paxTexto = body.pax ? `${body.pax} pax` : '';
    const detalle = [fechaTexto, paxTexto].filter(Boolean).join(' · ');
    await notificarVendedor(io, leadId, vendedorTrim, nombre, detalle);
  }

  return { id: leadId, ok: true };
}

export async function updatePosibleVenta(id, body, user, io = null) {
  const rol = normalizeRole(user?.rol);

  const [rows] = await pool.query(
    'SELECT * FROM posibles_ventas WHERE id = ? AND deleted_at IS NULL',
    [id]
  );
  if (rows.length === 0) {
    throw createHttpError(404, 'Evento asignado no encontrado');
  }
  const lead = rows[0];

  if (isCoordinatorRole(rol)) {
    throw createHttpError(
      403,
      'Los coordinadores no tienen permiso para modificar eventos asignados'
    );
  }

  const isAdmin = rol === 'admin';
  const isReception = rol === 'frontoffice' || rol === 'recepcionista';
  const isVendedor = rol === 'vendedor';
  if (!isAdmin && !isReception && !isVendedor) {
    throw createHttpError(403, 'No tienes permiso para modificar este evento asignado');
  }

  if (lead.estado === 'ganada' && body.eventoId === undefined) {
    throw createHttpError(400, 'No se puede editar un evento que ya está confirmado (ganada).');
  }

  const updates = [];
  const params = [];
  const vendedorIdAnterior = String(lead.vendedor_id || '');
  let shouldMarkNotifRead = false;

  if (body.nombreCliente !== undefined) {
    const nombre = String(body.nombreCliente || '').trim();
    updates.push('nombre_cliente = ?');
    params.push(nombre);
  }
  if (body.telefono !== undefined) {
    updates.push('telefono = ?');
    params.push(String(body.telefono || '').trim() || null);
  }
  if (body.correo !== undefined) {
    updates.push('correo = ?');
    params.push(String(body.correo || '').trim() || null);
  }
  if (body.fechaEvento !== undefined) {
    updates.push('fecha_evento = ?');
    params.push(toDateStr(body.fechaEvento));
  }
  if (body.salones !== undefined) {
    updates.push('salones_json = ?');
    params.push(JSON.stringify(Array.isArray(body.salones) ? body.salones : []));
  }
  if (body.pax !== undefined) {
    updates.push('pax = ?');
    params.push(body.pax !== null && body.pax !== '' ? Number(body.pax) : null);
  }
  if (body.servicios !== undefined) {
    updates.push('servicios_json = ?');
    params.push(JSON.stringify(Array.isArray(body.servicios) ? body.servicios : []));
    updates.push('ultimo_seguimiento_en = CURRENT_TIMESTAMP');
    updates.push('primer_seguimiento_en = COALESCE(primer_seguimiento_en, CURRENT_TIMESTAMP)');
  }
  if (body.notas !== undefined) {
    updates.push('notas = ?');
    params.push(String(body.notas || '').trim() || null);
    updates.push('ultimo_seguimiento_en = CURRENT_TIMESTAMP');
    updates.push('primer_seguimiento_en = COALESCE(primer_seguimiento_en, CURRENT_TIMESTAMP)');
  }
  if (body.ultimoSeguimientoEn !== undefined) {
    updates.push('ultimo_seguimiento_en = ?');
    params.push(body.ultimoSeguimientoEn ? new Date(body.ultimoSeguimientoEn) : null);
  }
  if (body.vendedorId !== undefined) {
    const nuevoVendedor = String(body.vendedorId || '').trim() || null;
    updates.push('vendedor_id = ?');
    params.push(nuevoVendedor);
    if (nuevoVendedor && nuevoVendedor !== vendedorIdAnterior) {
      updates.push('asignado_en = CURRENT_TIMESTAMP');
    }
  }
  if (body.eventoId !== undefined) {
    const evId = String(body.eventoId || '').trim() || null;
    updates.push('evento_id = ?');
    params.push(evId);
    if (evId) {
      updates.push('ultimo_seguimiento_en = CURRENT_TIMESTAMP');
      updates.push('primer_seguimiento_en = COALESCE(primer_seguimiento_en, CURRENT_TIMESTAMP)');
      shouldMarkNotifRead = true;
    }
  }

  if (updates.length === 0) {
    return { ok: true, mutated: false };
  }

  params.push(id);
  await pool.query(`UPDATE posibles_ventas SET ${updates.join(', ')} WHERE id = ?`, params);

  if (shouldMarkNotifRead) {
    await pool.query(
      "UPDATE notificaciones SET leido = 1 WHERE tipo = 'posible_venta' AND idocupacion = ?",
      [id]
    );
  }

  setImmediate(() => {
    syncAllEstados({ onlyIds: [Number(id)] }).catch(() => {});
  });

  if (body.vendedorId !== undefined) {
    const nuevoVendedor = String(body.vendedorId || '').trim() || null;
    if (nuevoVendedor && nuevoVendedor !== vendedorIdAnterior) {
      await notificarVendedor(io, id, nuevoVendedor, lead.nombre_cliente, 'reasignada');
    }
  }

  return { ok: true, mutated: true };
}

export async function deletePosibleVenta(id, user) {
  const userId = String(user?.id || '');
  const rol = normalizeRole(user?.rol);

  const [rows] = await pool.query(
    'SELECT * FROM posibles_ventas WHERE id = ? AND deleted_at IS NULL',
    [id]
  );
  if (rows.length === 0) {
    throw createHttpError(404, 'Evento asignado no encontrado');
  }
  const lead = rows[0];

  const isAdmin = rol === 'admin';
  const isOwner = String(lead.creado_por_id || '') === userId;
  if (!isAdmin && !isOwner) {
    throw createHttpError(403, 'No tienes permiso para eliminar este evento asignado');
  }

  if (lead.estado !== 'pendiente') {
    throw createHttpError(
      400,
      'No se puede eliminar un evento al que ya se le está dando seguimiento o ya está confirmado. Solo se permite eliminar eventos en estado pendiente.'
    );
  }

  const actorNombre = user?.nombre || user?.fullName || user?.name || null;
  const actorId = String(user?.id || userId || '');

  await pool.query(
    `UPDATE posibles_ventas
        SET deleted_at = CURRENT_TIMESTAMP,
            deleted_por_id = ?,
            deleted_por_nombre = ?
      WHERE id = ?`,
    [actorId, actorNombre, id]
  );

  try {
    const [notifResult] = await pool.query(
      `DELETE FROM notificaciones
        WHERE idocupacion = ?
          AND tipo IN ('posible_venta', 'recordatorio_seguimiento')`,
      [String(id)]
    );
    const notifsDeleted = notifResult?.affectedRows || 0;
    if (notifsDeleted > 0) {
      console.log(
        `[PosiblesVentas] ${notifsDeleted} notificación(es) eliminada(s) por soft-delete del lead ${id}.`
      );
    }
  } catch (notifErr) {
    console.error(
      `[PosiblesVentas] No se pudieron limpiar notificaciones del lead ${id}:`,
      notifErr?.message || notifErr
    );
  }

  await logHistorial({
    idPosibleVenta: id,
    accion: 'deleted',
    actor: { id: actorId, nombre: actorNombre },
    snapshot: lead,
    detalle: `Eliminado por ${actorNombre || actorId}`,
  });

  return { ok: true };
}

export async function listEliminadas(user) {
  assertAdmin(user);

  const [rows] = await pool.query(
    `SELECT pv.*, ${LINKED_EVENT_SELECT},
            v.nombre AS vendedor_nombre,
            c.nombre AS creado_por_nombre
     FROM posibles_ventas pv
     ${LINKED_EVENT_JOIN}
     LEFT JOIN usuarios v ON v.id = pv.vendedor_id
     LEFT JOIN usuarios c ON c.id = pv.creado_por_id
     WHERE pv.deleted_at IS NOT NULL
     ORDER BY pv.deleted_at DESC, pv.id DESC`
  );
  return rows.map(buildLead);
}

export async function restorePosibleVenta(id, user) {
  assertAdmin(user);

  const [rows] = await pool.query(
    'SELECT * FROM posibles_ventas WHERE id = ? AND deleted_at IS NOT NULL',
    [id]
  );
  if (rows.length === 0) {
    throw createHttpError(404, 'Evento asignado eliminado no encontrado');
  }

  await pool.query(
    `UPDATE posibles_ventas
        SET deleted_at = NULL,
            deleted_por_id = NULL,
            deleted_por_nombre = NULL
      WHERE id = ?`,
    [id]
  );

  const actor = {
    id: user?.id,
    nombre: user?.nombre || user?.fullName || user?.name,
  };
  await logHistorial({
    idPosibleVenta: id,
    accion: 'restored',
    actor,
    snapshot: rows[0],
    detalle: `Restaurado por ${actor.nombre || actor.id}`,
  });

  setImmediate(() => {
    syncAllEstados({ onlyIds: [Number(id)] }).catch(() => {});
  });

  return { ok: true };
}

export async function enviarMensajeVendedor(id, mensajeTrim, user, io = null) {
  const userId = String(user?.id || '');
  const userName = String(user?.nombre || user?.fullName || user?.name || '');
  const rol = normalizeRole(user?.rol);

  if (isCoordinatorRole(rol)) {
    throw createHttpError(
      403,
      'Los coordinadores no tienen permiso para enviar mensajes al vendedor'
    );
  }

  const isAdmin = rol === 'admin';
  const isReception = rol === 'frontoffice' || rol === 'recepcionista';
  if (!isAdmin && !isReception) {
    throw createHttpError(
      403,
      'Solo administradores o recepcionistas pueden enviar mensajes al vendedor'
    );
  }

  const [rows] = await pool.query(
    'SELECT * FROM posibles_ventas WHERE id = ? AND deleted_at IS NULL',
    [id]
  );
  if (rows.length === 0) {
    throw createHttpError(404, 'Evento asignado no encontrado');
  }
  const lead = rows[0];

  if (!isAdmin && String(lead.creado_por_id || '') !== userId) {
    throw createHttpError(403, 'Solo puedes enviar mensajes a leads que tú creaste');
  }

  const vendedorId = String(lead.vendedor_id || '').trim();
  if (!vendedorId) {
    throw createHttpError(400, 'El lead no tiene vendedor asignado, no se puede enviar mensaje');
  }

  const notifId = await notificarVendedorMensaje(
    io,
    lead.id,
    vendedorId,
    lead.nombre_cliente,
    mensajeTrim
  );

  await logHistorial({
    idPosibleVenta: lead.id,
    accion: 'mensaje_vendedor',
    actor: { id: userId, nombre: userName },
    detalle: `Mensaje enviado al vendedor: ${String(mensajeTrim).slice(0, 240)}`,
  });

  await pool
    .query(
      `UPDATE posibles_ventas
          SET primer_seguimiento_en = COALESCE(primer_seguimiento_en, CURRENT_TIMESTAMP),
              ultimo_seguimiento_en = CURRENT_TIMESTAMP
        WHERE id = ?`,
      [lead.id]
    )
    .catch(() => {});

  if (!notifId) {
    throw createHttpError(500, 'No se pudo registrar la notificación');
  }

  return { id: notifId, ok: true };
}
