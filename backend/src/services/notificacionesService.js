import pool from '../config/db.js';

const POSIBLE_VENTA_ENRICH = `
  LEFT JOIN posibles_ventas pv
    ON pv.id = n.idocupacion
   AND pv.deleted_at IS NULL
   AND n.tipo = 'posible_venta'
`;

const POSIBLE_VENTA_ENRICH_COLUMNS = `
  , pv.id AS pv_id_lookup
  , IF(pv.evento_id IS NOT NULL, pv.evento_id, NULL) AS evento_id_lookup
  , IF(pv.evento_id IS NOT NULL, (
      SELECT e.estado
        FROM eventos e
       WHERE e.id = pv.evento_id
          OR e.id = SUBSTRING_INDEX(pv.evento_id, '_s', 1)
       LIMIT 1
    ), NULL) AS evento_estado
`;

function seguimientoExcludeClause() {
  return `
    NOT (
      n.tipo = 'posible_venta'
      AND (
        pv.id IS NULL
        OR pv.evento_id IS NOT NULL
        OR n.leido = 1
        OR (
          SELECT e.id
            FROM eventos e
           WHERE e.id = pv.evento_id
              OR e.id = SUBSTRING_INDEX(pv.evento_id, '_s', 1)
              OR (
                n.usuario_id IS NOT NULL
                AND e.id_usuario = n.usuario_id
                AND pv.nombre_cliente IS NOT NULL
                AND CHAR_LENGTH(TRIM(pv.nombre_cliente)) >= 3
                AND LOWER(TRIM(e.nombre)) = LOWER(TRIM(pv.nombre_cliente))
              )
           LIMIT 1
        ) IS NOT NULL
      )
    )
  `;
}

function annotateAndFilterNotifs(rows) {
  const out = [];
  for (const r of rows) {
    if (r.tipo === 'posible_venta') {
      if (r.leido === 1) continue;
      if (r.evento_id_lookup) continue;
      if (!r.pv_id_lookup) continue;
    }
    out.push({
      ...r,
      eventoId: r.tipo === 'posible_venta' ? (r.evento_id_lookup || null) : null,
      eventoEstado: r.tipo === 'posible_venta' ? (r.evento_estado || null) : null,
    });
  }
  return out;
}

export async function listNotificaciones(usuarioId, { soloNoLeidas = false } = {}) {
  const whereLeido = soloNoLeidas ? 'AND n.leido = 0' : '';
  const query = `
    SELECT n.*
      , DATE_FORMAT(ts.fecha_tarea, '%Y-%m-%d') AS tarea_fecha
      , ts.prioridad AS tarea_prioridad
      ${POSIBLE_VENTA_ENRICH_COLUMNS}
      FROM notificaciones n
      ${POSIBLE_VENTA_ENRICH}
      LEFT JOIN tareas_semanales ts
        ON ts.id = n.comentario_id
       AND n.tipo IN ('tarea_asignada', 'tarea_completada')
     WHERE (n.usuario_id = ? OR n.usuario_id IS NULL)
       ${whereLeido}
       AND ${seguimientoExcludeClause()}
     ORDER BY n.fecha_creacion DESC
     LIMIT 20
  `;
  const [rows] = await pool.query(query, [usuarioId]);
  return annotateAndFilterNotifs(rows);
}

export async function countNoLeidas(usuarioId) {
  const query = `
    SELECT COUNT(*) AS count
      FROM notificaciones n
      ${POSIBLE_VENTA_ENRICH}
     WHERE (n.usuario_id = ? OR n.usuario_id IS NULL)
       AND n.leido = 0
       AND ${seguimientoExcludeClause()}
  `;
  const [rows] = await pool.query(query, [usuarioId]);
  return rows[0].count;
}

export async function marcarNotificacionLeida(id, usuarioId) {
  await pool.query(
    'UPDATE notificaciones SET leido = 1 WHERE id = ? AND (usuario_id = ? OR usuario_id IS NULL)',
    [id, usuarioId]
  );
  return { message: 'Notificación marcada como leída' };
}

export async function marcarTodasNotificacionesLeidas(usuarioId) {
  const query = `
    UPDATE notificaciones n
      ${POSIBLE_VENTA_ENRICH}
     SET n.leido = 1
   WHERE (n.usuario_id = ? OR n.usuario_id IS NULL)
     AND n.leido = 0
     AND ${seguimientoExcludeClause()}
  `;
  await pool.query(query, [usuarioId]);
  return { message: 'Todas las notificaciones marcadas como leídas' };
}
