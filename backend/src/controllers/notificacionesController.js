import pool from '../config/db.js';

/**
 * Bloque reutilizable para unir `notificaciones` con su `posible_venta`
 * ligada y, si existe, con el `evento` correspondiente.
 *
 * Tolera los ids con sufijo `_s<n>_<ts>` que genera el slot-expander
 * (un grupo de slots comparte el mismo id base y todos los slots de un
 * mismo `evento` tienen el mismo `estado`).
 *
 * Devuelve:
 *   - `evento_id_lookup`  → el id que matchea (puede ser el id base o el
 *                           de un slot concreto), o NULL si no hay evento.
 *   - `evento_estado`     → el estado actual del evento, o NULL.
 *
 * La subquery correlacionada se evalúa de forma lazy: el `IF(... IS NOT NULL, ...)`
 * garantiza que el subquery SOLO corre cuando `pv.evento_id` existe. Esto
 * evita trabajo wasted para notifs que no son `posible_venta` (donde el LEFT
 * JOIN da NULL) y para leads aún no convertidos a reserva.
 */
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

/**
 * Predicado SQL para excluir las notifs `posible_venta`.
 * ÚNICAMENTE se excluyen/ocultan cuando el vendedor asignado crea la reserva
 * en el calendario (pv.evento_id IS NOT NULL o existe el evento ligado).
 */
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

/**
 * Limpia las filas traídas por la query enriquecida antes de devolver al
 * cliente: omite las de posible_venta si ya tienen reserva en el calendario,
 * fueron leídas, o el lead fue soft-deleted (pv_id_lookup IS NULL).
 *
 * `pv_id_lookup` se popula con `pv.id` en POSIBLE_VENTA_ENRICH_COLUMNS, pero
 * el LEFT JOIN filtra `pv.deleted_at IS NULL`, así que cuando el lead fue
 * eliminado, `pv` es NULL y `pv_id_lookup` también.
 */
function annotateAndFilterNotifs(rows) {
  const out = [];
  for (const r of rows) {
    if (r.tipo === 'posible_venta') {
      // Defensa en profundidad: el SQL ya excluye estas via
      // seguimientoExcludeClause, pero si llegasen (por ej. cambios futuros
      // en el predicado), las filtramos acá también.
      if (r.leido === 1) continue;
      if (r.evento_id_lookup) continue;     // ya tiene reserva ligada
      if (!r.pv_id_lookup) continue;         // lead soft-deleted o no existe
    }
    out.push({
      ...r,
      eventoId: r.tipo === 'posible_venta' ? (r.evento_id_lookup || null) : null,
      eventoEstado: r.tipo === 'posible_venta' ? (r.evento_estado || null) : null,
    });
  }
  return out;
}

export async function getNotificaciones(req, res, next) {
  try {
    const usuario_id = req.user?.id;
    const { solo_no_leidas } = req.query;

    const whereLeido = solo_no_leidas === 'true' ? 'AND n.leido = 0' : '';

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
    const [rows] = await pool.query(query, [usuario_id]);
    res.json(annotateAndFilterNotifs(rows));
  } catch (error) { next(error); }
}

export async function getNoLeidasCount(req, res, next) {
  try {
    const usuario_id = req.user?.id;
    const query = `
      SELECT COUNT(*) AS count
        FROM notificaciones n
        ${POSIBLE_VENTA_ENRICH}
       WHERE (n.usuario_id = ? OR n.usuario_id IS NULL)
         AND n.leido = 0
         AND ${seguimientoExcludeClause()}
    `;
    const [rows] = await pool.query(query, [usuario_id]);
    res.json({ count: rows[0].count });
  } catch (error) { next(error); }
}

export async function marcarLeida(req, res, next) {
  try {
    const { id } = req.params;
    const usuario_id = req.user?.id;
    await pool.query(
      'UPDATE notificaciones SET leido = 1 WHERE id = ? AND (usuario_id = ? OR usuario_id IS NULL)',
      [id, usuario_id]
    );
    res.json({ message: 'Notificación marcada como leída' });
  } catch (error) { next(error); }
}

export async function marcarTodasLeidas(req, res, next) {
  try {
    const usuario_id = req.user?.id;
    // Marca como leídas todas las que aún se muestran en el listado (las
    // de posible_venta con reserva en Seguimiento ya están "ocultas" y
    // el cliente las ignora).
    const query = `
      UPDATE notificaciones n
        ${POSIBLE_VENTA_ENRICH}
       SET n.leido = 1
     WHERE (n.usuario_id = ? OR n.usuario_id IS NULL)
       AND n.leido = 0
       AND ${seguimientoExcludeClause()}
    `;
    await pool.query(query, [usuario_id]);
    res.json({ message: 'Todas las notificaciones marcadas como leídas' });
  } catch (error) { next(error); }
}
