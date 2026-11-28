import pool from '../config/db.js';
import { enviarNotificacionWebPush } from '../helpers/webPushHelper.js';

const VALID_PRIORIDADES = new Set(['normal', 'importante', 'urgente']);

let ensureTablesPromise = null;

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export function normalizePrioridad(prioridad) {
  const normalized = String(prioridad || '').toLowerCase();
  return VALID_PRIORIDADES.has(normalized) ? normalized : 'normal';
}

export function mergeTareasList(tareasSemanales, tareasEvento) {
  const marked = new Set();
  const merged = [];

  for (const t of tareasSemanales) {
    const key = `${t.fecha_tarea}-${t.contenido}-${t.id_ocupacion || ''}`;
    marked.add(key);
    merged.push({ ...t, _source: 'semanal' });
  }
  for (const t of tareasEvento) {
    const key = `${String(t.fecha_tarea || '').slice(0, 10)}-${t.contenido}-${t.id_ocupacion || ''}`;
    if (!marked.has(key)) {
      merged.push(t);
    }
  }

  merged.sort((a, b) => {
    const da = String(a.fecha_tarea || '').slice(0, 10);
    const db = String(b.fecha_tarea || '').slice(0, 10);
    if (da !== db) return da < db ? -1 : 1;
    return (a.id || 0) - (b.id || 0);
  });

  return merged;
}

async function runEnsureTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tareas_semanales (
      id INT AUTO_INCREMENT PRIMARY KEY,
      semana_lunes DATE NOT NULL,
      fecha_tarea DATE NOT NULL,
      contenido TEXT NOT NULL,
      completada TINYINT(1) NOT NULL DEFAULT 0,
      no_realizado TINYINT(1) NOT NULL DEFAULT 0,
      id_ocupacion VARCHAR(30) NULL,
      completada_en DATETIME NULL,
      usuario_id VARCHAR(100) NOT NULL,
      usuario_nombre VARCHAR(255) DEFAULT NULL,
      creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
      actualizado_en DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_tareas_semanales_semana (semana_lunes),
      KEY idx_tareas_semanales_fecha (fecha_tarea),
      KEY idx_tareas_semanales_ocupacion (id_ocupacion)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tareas_semanales_historial (
      id INT AUTO_INCREMENT PRIMARY KEY,
      tarea_id INT NOT NULL,
      accion VARCHAR(20) NOT NULL,
      contenido_previo TEXT NULL,
      contenido_nuevo TEXT NULL,
      usuario_id VARCHAR(100) NOT NULL,
      usuario_nombre VARCHAR(255) DEFAULT NULL,
      creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
      KEY idx_tareas_semanales_historial_tarea (tarea_id),
      KEY idx_tareas_semanales_historial_semana (creado_en)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  try {
    const [colResult] = await pool.query(
      "SHOW COLUMNS FROM tareas_semanales WHERE Field = 'id_ocupacion'"
    );
    if (colResult.length === 0) {
      await pool.query(
        'ALTER TABLE tareas_semanales ADD COLUMN id_ocupacion VARCHAR(30) NULL AFTER no_realizado, ADD KEY idx_tareas_semanales_ocupacion (id_ocupacion)'
      );
    }
    const [colEquipo] = await pool.query(
      "SHOW COLUMNS FROM tareas_semanales WHERE Field = 'equipo_id'"
    );
    if (colEquipo.length === 0) {
      await pool.query(
        'ALTER TABLE tareas_semanales ADD COLUMN equipo_id INT NULL AFTER id_ocupacion, ADD KEY idx_tareas_semanales_equipo (equipo_id)'
      );
    }
    const [colPrioridad] = await pool.query(
      "SHOW COLUMNS FROM tareas_semanales WHERE Field = 'prioridad'"
    );
    if (colPrioridad.length === 0) {
      await pool.query(
        "ALTER TABLE tareas_semanales ADD COLUMN prioridad VARCHAR(20) NOT NULL DEFAULT 'normal' AFTER contenido"
      );
    }
  } catch {
    // Column may already exist or table just created
  }
}

async function ensureTablesOnce() {
  if (!ensureTablesPromise) {
    ensureTablesPromise = runEnsureTables().catch((err) => {
      ensureTablesPromise = null;
      throw err;
    });
  }
  return ensureTablesPromise;
}

async function resolveUserTeamFilters(query = {}, user = null) {
  const uid = query.usuario_id || user?.id || null;
  let teamId = query.equipo_id ? Number(query.equipo_id) : null;
  if (!teamId && uid) {
    try {
      const [rows] = await pool.query('SELECT equipo_id FROM usuarios WHERE id = ? LIMIT 1', [uid]);
      if (rows.length > 0 && rows[0].equipo_id) {
        teamId = Number(rows[0].equipo_id);
      }
    } catch {
      // non-critical
    }
  }
  return { uid, teamId };
}

async function insertHistory(
  connOrPool,
  tareaId,
  accion,
  contenidoPrevio,
  contenidoNuevo,
  usuarioId,
  usuarioNombre
) {
  await connOrPool.query(
    'INSERT INTO tareas_semanales_historial (tarea_id, accion, contenido_previo, contenido_nuevo, usuario_id, usuario_nombre) VALUES (?, ?, ?, ?, ?, ?)',
    [tareaId, accion, contenidoPrevio, contenidoNuevo, usuarioId, usuarioNombre]
  );
}

function appendUserTeamWhere(sql, params, uid, teamId) {
  if (!uid && !teamId) return sql;
  const filters = [];
  if (uid) {
    filters.push('t.usuario_id = ?');
    params.push(uid);
  }
  if (teamId) {
    filters.push('t.equipo_id = ?');
    params.push(teamId);
  }
  return filters.length > 0 ? `${sql} AND (${filters.join(' OR ')})` : sql;
}

export async function listTareasSemana(semanaLunes, query, user) {
  await ensureTablesOnce();
  const { uid, teamId } = await resolveUserTeamFilters(query, user);
  const params = [semanaLunes];
  let sql = `SELECT t.*, e.nombre AS evento_institucion, e.nombre_salon AS evento_salon
     FROM tareas_semanales t
     LEFT JOIN eventos e ON t.id_ocupacion = e.id
     WHERE t.semana_lunes = ?`;
  sql = appendUserTeamWhere(sql, params, uid, teamId);
  sql += ' ORDER BY t.fecha_tarea ASC, t.id ASC';
  const [rows] = await pool.query(sql, params);
  return rows;
}

export async function listTareasByOcupacion(idOcupacion, query, user) {
  await ensureTablesOnce();
  const { uid, teamId } = await resolveUserTeamFilters(query, user);
  const params = [idOcupacion];
  let sql = `SELECT t.*, e.nombre AS evento_institucion, e.nombre_salon AS evento_salon
     FROM tareas_semanales t
     LEFT JOIN eventos e ON t.id_ocupacion = e.id
     WHERE t.id_ocupacion = ?`;
  sql = appendUserTeamWhere(sql, params, uid, teamId);
  sql += ' ORDER BY t.fecha_tarea ASC, t.id ASC';
  const [rows] = await pool.query(sql, params);
  return rows;
}

export async function createTarea(body, user) {
  await ensureTablesOnce();
  let {
    semana_lunes,
    fecha_tarea,
    contenido,
    id_ocupacion,
    usuario_id,
    usuario_nombre,
    equipo_id,
    prioridad,
    solo_personal,
  } = body;

  if (!usuario_id || !contenido?.trim()) {
    throw createHttpError(400, 'usuario_id y contenido son requeridos');
  }

  const contenidoTrim = contenido.trim();
  const normPrioridad = normalizePrioridad(prioridad);

  if (solo_personal) {
    equipo_id = null;
  } else if (!equipo_id) {
    const [userRows] = await pool.query('SELECT equipo_id FROM usuarios WHERE id = ?', [usuario_id]);
    if (userRows.length > 0 && userRows[0].equipo_id) {
      equipo_id = userRows[0].equipo_id;
    }
  }

  const [result] = await pool.query(
    'INSERT INTO tareas_semanales (semana_lunes, fecha_tarea, contenido, prioridad, id_ocupacion, equipo_id, usuario_id, usuario_nombre) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [
      semana_lunes,
      fecha_tarea,
      contenidoTrim,
      normPrioridad,
      id_ocupacion || null,
      equipo_id || null,
      usuario_id,
      usuario_nombre || null,
    ]
  );
  const [newTareaRows] = await pool.query('SELECT * FROM tareas_semanales WHERE id = ?', [
    result.insertId,
  ]);
  await insertHistory(pool, result.insertId, 'created', null, contenidoTrim, usuario_id, usuario_nombre);

  // Notificaciones: a quién avisar
  const creadorId = user?.id;
  const assignerName = usuario_nombre || user?.nombre || 'Un administrador';
  const targetFechaStr = String(fecha_tarea || '').slice(0, 10);
  const redirectUrl = `/kanban?viewMode=tareas${targetFechaStr ? `&fecha=${targetFechaStr}` : ''}&highlightTarea=${result.insertId}${id_ocupacion ? `&highlightEvento=${id_ocupacion}` : ''}`;

  let equipoNombre = '';
  if (equipo_id) {
    try {
      const [eqRows] = await pool.query('SELECT nombre FROM equipos_trabajo WHERE id = ?', [
        equipo_id,
      ]);
      equipoNombre = eqRows.length > 0 ? eqRows[0].nombre : '';
    } catch {
      // silencioso
    }
  }

  const socketNotifications = [];
  const crearNotificacionParaUsuario = async (targetUserId) => {
    if (!targetUserId || String(targetUserId) === String(creadorId)) return;

    const contenidoCorto = contenidoTrim.slice(0, 120);
    const mensajeNotif = equipoNombre
      ? `${assignerName} asignó al equipo "${equipoNombre}": "${contenidoCorto}"`
      : `${assignerName} te asignó: "${contenidoCorto}"`;

    const [notifResult] = await pool.query(
      'INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, idocupacion, comentario_id) VALUES (?, ?, ?, ?, ?, ?)',
      [
        targetUserId,
        'tarea_asignada',
        'Nueva tarea asignada',
        mensajeNotif,
        id_ocupacion || null,
        result.insertId,
      ]
    );

    socketNotifications.push({
      targetUserId,
      payload: {
        id: notifResult.insertId,
        usuario_id: targetUserId,
        tipo: 'tarea_asignada',
        titulo: 'Nueva tarea asignada',
        mensaje: mensajeNotif,
        informe_id: null,
        idocupacion: id_ocupacion || null,
        comentario_id: result.insertId,
        fecha_tarea: targetFechaStr || null,
        prioridad: normPrioridad,
        equipo_id: equipo_id || null,
        equipo_nombre: equipoNombre || null,
        leido: 0,
        fecha_creacion: new Date(),
      },
    });

    enviarNotificacionWebPush(
      targetUserId,
      equipoNombre ? `Equipo "${equipoNombre}" — Nueva tarea asignada` : 'Nueva tarea asignada',
      `${assignerName} asignó${equipoNombre ? ` al equipo "${equipoNombre}"` : ''}: "${contenidoCorto}"`,
      { url: redirectUrl, autorId: creadorId }
    ).catch((err) => console.error('[WebPush] Error enviando push asignacion tarea semanal:', err));
  };

  if (equipo_id) {
    try {
      const [miembros] = await pool.query(
        'SELECT id, nombre FROM usuarios WHERE equipo_id = ? AND activo = 1',
        [equipo_id]
      );
      for (const miembro of miembros) {
        await crearNotificacionParaUsuario(miembro.id);
      }
    } catch (e) {
      console.error('[Tareas] Error notificando a miembros del equipo:', e);
    }
  } else if (usuario_id && String(usuario_id) !== String(creadorId)) {
    await crearNotificacionParaUsuario(usuario_id);
  }

  return {
    tarea: newTareaRows[0],
    changePayload: {
      id: result.insertId,
      semana_lunes,
      fecha_tarea,
      id_ocupacion,
      equipo_id,
      prioridad: normPrioridad,
      usuario_id,
    },
    socketNotifications,
  };
}

export async function updateTarea(id, body, user) {
  await ensureTablesOnce();
  const {
    contenido,
    completada,
    no_realizado,
    id_ocupacion,
    prioridad,
    fecha_tarea,
    semana_lunes,
    equipo_id,
    solo_personal,
    usuario_id,
    usuario_nombre,
  } = body;

  const [existing] = await pool.query('SELECT * FROM tareas_semanales WHERE id = ?', [id]);
  if (existing.length === 0) throw createHttpError(404, 'Tarea no encontrada');
  const prev = existing[0];

  // Blindaje de idempotencia
  if (
    completada !== undefined &&
    Number(prev.completada) === (completada ? 1 : 0) &&
    contenido === undefined &&
    no_realizado === undefined &&
    id_ocupacion === undefined &&
    prioridad === undefined &&
    fecha_tarea === undefined &&
    equipo_id === undefined &&
    solo_personal === undefined
  ) {
    return { tarea: prev, unchanged: true, socketNotifications: [] };
  }

  const fields = [];
  const params = [];
  if (contenido !== undefined) {
    if (!contenido.trim()) throw createHttpError(400, 'contenido no puede estar vacío');
    fields.push('contenido = ?');
    params.push(contenido.trim());
  }
  if (prioridad !== undefined) {
    fields.push('prioridad = ?');
    params.push(normalizePrioridad(prioridad));
  }
  if (fecha_tarea !== undefined && fecha_tarea) {
    fields.push('fecha_tarea = ?');
    params.push(String(fecha_tarea).slice(0, 10));
    if (semana_lunes) {
      fields.push('semana_lunes = ?');
      params.push(String(semana_lunes).slice(0, 10));
    }
  }
  if (solo_personal !== undefined || equipo_id !== undefined) {
    const nextEq = solo_personal ? null : equipo_id ? Number(equipo_id) : null;
    fields.push('equipo_id = ?');
    params.push(nextEq);
  }
  if (completada !== undefined) {
    fields.push('completada = ?');
    params.push(completada ? 1 : 0);
    fields.push('no_realizado = ?');
    params.push(0);
    fields.push(completada ? 'completada_en = NOW()' : 'completada_en = NULL');
  }
  if (no_realizado !== undefined) {
    fields.push('no_realizado = ?');
    params.push(no_realizado ? 1 : 0);
    fields.push('completada = ?');
    params.push(0);
    fields.push('completada_en = NULL');
  }
  if (id_ocupacion !== undefined) {
    fields.push('id_ocupacion = ?');
    params.push(id_ocupacion || null);
  }
  if (fields.length === 0) throw createHttpError(400, 'Sin campos para actualizar');

  params.push(id);
  await pool.query(`UPDATE tareas_semanales SET ${fields.join(', ')} WHERE id = ?`, params);
  const [updated] = await pool.query('SELECT * FROM tareas_semanales WHERE id = ?', [id]);

  let accion = 'updated';
  if (completada !== undefined) accion = completada ? 'completed' : 'uncompleted';
  if (no_realizado !== undefined) accion = 'no_realizado';
  if (contenido !== undefined && contenido.trim() !== prev.contenido) accion = 'edited';
  if (id_ocupacion !== undefined && String(id_ocupacion || '') !== String(prev.id_ocupacion || '')) {
    accion = 'edited';
  }
  if (prioridad !== undefined && String(prioridad) !== String(prev.prioridad || 'normal')) {
    accion = 'edited';
  }
  await insertHistory(pool, id, accion, prev.contenido, updated[0].contenido, usuario_id, usuario_nombre);

  const socketNotifications = [];
  if (completada && prev.equipo_id && String(prev.usuario_id) !== String(usuario_id)) {
    try {
      const [teamRows] = await pool.query('SELECT nombre FROM equipos_trabajo WHERE id = ?', [
        prev.equipo_id,
      ]);
      const teamName = teamRows.length > 0 ? teamRows[0].nombre : 'Otro equipo';
      const titulo = 'Tarea completada';
      const mensaje = `El equipo "${teamName}" completó: ${prev.contenido}`;
      const notifIdOcupacion = String(prev.id_ocupacion || '');
      const fechaTareaStr = String(prev.fecha_tarea || '').slice(0, 10);
      const [notifResult] = await pool.query(
        'INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, idocupacion, comentario_id) VALUES (?, ?, ?, ?, ?, ?)',
        [prev.usuario_id, 'tarea_completada', titulo, mensaje, notifIdOcupacion || null, Number(id)]
      );

      socketNotifications.push({
        targetUserId: prev.usuario_id,
        payload: {
          id: notifResult.insertId,
          usuario_id: prev.usuario_id,
          tipo: 'tarea_completada',
          titulo,
          mensaje,
          informe_id: null,
          idocupacion: notifIdOcupacion || null,
          comentario_id: Number(id),
          fecha_tarea: fechaTareaStr || null,
          equipo_nombre: teamName,
          leido: 0,
          fecha_creacion: new Date(),
        },
      });

      enviarNotificacionWebPush(prev.usuario_id, titulo, mensaje, {
        url: `/kanban?viewMode=tareas${fechaTareaStr ? `&fecha=${fechaTareaStr}` : ''}&highlightTarea=${id}${prev.id_ocupacion ? `&highlightEvento=${prev.id_ocupacion}` : ''}`,
        autorId: user?.id || usuario_id,
      }).catch((err) => console.error('[WebPush] Error enviando push completada tarea:', err));
    } catch {
      // notification is non-critical
    }
  }

  return {
    tarea: updated[0],
    unchanged: false,
    changePayload: { id: Number(id), usuario_id, completada, no_realizado },
    socketNotifications,
  };
}

export async function deleteTarea(id, { usuario_id, usuario_nombre } = {}) {
  await ensureTablesOnce();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [existing] = await conn.query('SELECT * FROM tareas_semanales WHERE id = ?', [id]);
    if (existing.length === 0) {
      await conn.rollback();
      throw createHttpError(404, 'Tarea no encontrada');
    }
    await insertHistory(conn, id, 'deleted', existing[0].contenido, null, usuario_id, usuario_nombre);
    await conn.query('DELETE FROM tareas_semanales WHERE id = ?', [id]);
    await conn.commit();
    return { id: Number(id) };
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      // ignore rollback error
    }
    throw err;
  } finally {
    conn.release();
  }
}

export async function listHistorial(semanaLunes) {
  await ensureTablesOnce();
  const [rows] = await pool.query(
    `SELECT h.*, t.contenido AS contenido_actual
     FROM tareas_semanales_historial h
     LEFT JOIN tareas_semanales t ON h.tarea_id = t.id
     WHERE h.creado_en >= ? AND h.creado_en < DATE_ADD(?, INTERVAL 7 DAY)
     ORDER BY h.creado_en DESC
     LIMIT 200`,
    [semanaLunes, semanaLunes]
  );
  return rows;
}

export async function listTareasMerged(semanaLunes, query, user) {
  await ensureTablesOnce();
  const { uid, teamId } = await resolveUserTeamFilters(query, user);

  const params = [semanaLunes];
  let sql = `SELECT t.*, e.nombre AS evento_institucion, e.nombre_salon AS evento_salon
     FROM tareas_semanales t
     LEFT JOIN eventos e ON t.id_ocupacion = e.id
     WHERE t.semana_lunes = ?`;
  sql = appendUserTeamWhere(sql, params, uid, teamId);
  sql += ' ORDER BY t.fecha_tarea ASC, t.id ASC';
  const [tareasSemanales] = await pool.query(sql, params);

  const [tareasEvento] = await pool.query(
    `SELECT te.id, te.id_ocupacion, te.contenido, 'normal' AS prioridad, te.completada,
            0 AS no_realizado, NULL AS completada_en,
            te.usuario_id, te.usuario_nombre, te.fecha_creacion AS creado_en,
            te.fecha_creacion AS actualizado_en,
            ev.FechaEvento AS fecha_tarea,
            e.nombre AS evento_institucion, e.nombre_salon AS evento_salon,
            'evento' AS _source
     FROM tareas_evento te
     JOIN tbl_seguimientocotizaciones ev ON te.id_ocupacion = ev.Idocupacion
     LEFT JOIN eventos e ON te.id_ocupacion = e.id
     WHERE YEARWEEK(ev.FechaEvento, 1) = YEARWEEK(?, 1)
       ${uid ? 'AND te.usuario_id = ?' : ''}
     ORDER BY ev.FechaEvento ASC, te.id ASC`,
    uid ? [semanaLunes, uid] : [semanaLunes]
  );

  return mergeTareasList(tareasSemanales, tareasEvento);
}

export async function logHistorialEntry({
  tarea_id,
  accion,
  contenido_previo,
  contenido_nuevo,
  usuario_id,
  usuario_nombre,
}) {
  await ensureTablesOnce();
  if (!tarea_id || !accion || !usuario_id) {
    throw createHttpError(400, 'tarea_id, accion y usuario_id son requeridos');
  }
  await insertHistory(
    pool,
    tarea_id,
    accion,
    contenido_previo || null,
    contenido_nuevo || null,
    usuario_id,
    usuario_nombre || null
  );
  return { message: 'ok' };
}

export async function autoMarcarNoRealizado() {
  await ensureTablesOnce();
  const hoy = new Date().toISOString().slice(0, 10);
  const [result] = await pool.query(
    'UPDATE tareas_semanales SET no_realizado = 1, completada = 0 WHERE fecha_tarea < ? AND completada = 0 AND no_realizado = 0',
    [hoy]
  );
  return { actualizados: result.affectedRows };
}

export async function getTareaById(id) {
  await ensureTablesOnce();
  const [rows] = await pool.query('SELECT * FROM tareas_semanales WHERE id = ?', [id]);
  if (rows.length === 0) throw createHttpError(404, 'Tarea no encontrada');
  return rows[0];
}
