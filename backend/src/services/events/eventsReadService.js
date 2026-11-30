import { EVENTO_USER_JOIN, TIENE_INFORME_DIA_SQL, buildMealCountSubquery, createHttpError, stripSlotSuffix } from './eventsHelpers.js';
import pool from '../../config/db.js';

export async function getWeeklyServices(date) {
  const params = [];
  const dateCol = 'COALESCE(ice.fecha_servicio, e.FechaEvento)';
  let weekCondition;

  if (date) {
    weekCondition = ` AND YEARWEEK(${dateCol}, 1) = YEARWEEK(?, 1)`;
    params.push(date);
  } else {
    weekCondition = ` AND YEARWEEK(${dateCol}, 1) = YEARWEEK(CURDATE(), 1)`;
  }

  const query = `
    SELECT
      DATE_FORMAT(${dateCol}, '%Y-%m-%d') AS FechaServicio,
      SUBSTRING_INDEX(ice.id_evento, '_s', 1) AS Idocupacion,
      e.Institucion,
      e.Salon,
      COALESCE(u.nombre_completo, u.nombre, e.Vendedor) AS Vendedor,
      COALESCE(sc.nombre, ice.nombre) AS Subcategoria,
      CASE
        WHEN LOWER(COALESCE(ice.nombre, '')) LIKE '%desayuno%' THEN 'desayunos'
        WHEN LOWER(COALESCE(ice.nombre, '')) LIKE '%refa%am%' OR LOWER(COALESCE(ice.nombre, '')) LIKE '%refa%a.m.%' OR LOWER(COALESCE(ice.nombre, '')) LIKE '%refacci%am%' OR LOWER(COALESCE(ice.nombre, '')) LIKE '%coffee%break%am%' OR LOWER(COALESCE(ice.nombre, '')) LIKE '%coffee%break%a.m.%' THEN 'refacciones_am'
        WHEN LOWER(COALESCE(ice.nombre, '')) LIKE '%almuerzo%' THEN 'almuerzos'
        WHEN LOWER(COALESCE(ice.nombre, '')) LIKE '%cena%' THEN 'cenas'
        WHEN LOWER(COALESCE(ice.nombre, '')) LIKE '%refa%pm%' OR LOWER(COALESCE(ice.nombre, '')) LIKE '%refa%p.m.%' OR LOWER(COALESCE(ice.nombre, '')) LIKE '%refacci%pm%' OR LOWER(COALESCE(ice.nombre, '')) LIKE '%coffee%break%pm%' OR LOWER(COALESCE(ice.nombre, '')) LIKE '%coffee%break%p.m.%' THEN 'refacciones_pm'
        WHEN LOWER(COALESCE(sc.nombre, '')) LIKE '%desayuno%' THEN 'desayunos'
        WHEN LOWER(COALESCE(sc.nombre, '')) LIKE '%refa%am%' OR LOWER(COALESCE(sc.nombre, '')) LIKE '%refa%a.m.%' OR LOWER(COALESCE(sc.nombre, '')) LIKE '%refacci%am%' THEN 'refacciones_am'
        WHEN LOWER(COALESCE(sc.nombre, '')) LIKE '%almuerzo%' THEN 'almuerzos'
        WHEN LOWER(COALESCE(sc.nombre, '')) LIKE '%cena%' THEN 'cenas'
        WHEN LOWER(COALESCE(sc.nombre, '')) LIKE '%refa%pm%' OR LOWER(COALESCE(sc.nombre, '')) LIKE '%refa%p.m.%' OR LOWER(COALESCE(sc.nombre, '')) LIKE '%refacci%pm%' THEN 'refacciones_pm'
        ELSE 'otros'
      END AS TipoServicio,
      SUM(ice.cantidad) AS cantidad
    FROM items_cotizacion_evento ice
    LEFT JOIN servicios s ON ice.id_servicio = s.id
    LEFT JOIN subcategorias_servicio sc ON s.id_subcategoria = sc.id
    LEFT JOIN (
      SELECT SUBSTRING_INDEX(Idocupacion, '_s', 1) AS base_id, MIN(FechaEvento) AS FechaEvento,
             MAX(Institucion) AS Institucion, MAX(Salon) AS Salon, MAX(Vendedor) AS Vendedor
      FROM tbl_seguimientocotizaciones
      WHERE Estatuscotizacion IN (4, 7, 8)
      GROUP BY SUBSTRING_INDEX(Idocupacion, '_s', 1)
    ) e ON SUBSTRING_INDEX(ice.id_evento, '_s', 1) = e.base_id
    LEFT JOIN eventos ev ON SUBSTRING_INDEX(ice.id_evento, '_s', 1) = ev.id
    LEFT JOIN usuarios u ON ev.id_usuario = u.id
    WHERE 1=1
      ${weekCondition}
    GROUP BY DATE_FORMAT(${dateCol}, '%Y-%m-%d'), SUBSTRING_INDEX(ice.id_evento, '_s', 1), TipoServicio
    ORDER BY DATE_FORMAT(${dateCol}, '%Y-%m-%d') ASC, TipoServicio ASC
  `;

  const [rows] = await pool.query(query, params);
  return rows;
}

export async function listEvents({ date, search } = {}) {
  const desayunosSql = buildMealCountSubquery(
    "LOWER(COALESCE(ice.nombre, '')) LIKE '%desayuno%' OR (LOWER(COALESCE(sc.nombre, '')) LIKE '%desayuno%' AND LOWER(COALESCE(ice.nombre, '')) NOT LIKE '%almuerzo%' AND LOWER(COALESCE(ice.nombre, '')) NOT LIKE '%cena%')",
    'cant_desayunos'
  );
  const refAmSql = buildMealCountSubquery(
    "LOWER(COALESCE(ice.nombre, '')) LIKE '%refa%am%' OR LOWER(COALESCE(ice.nombre, '')) LIKE '%refa%a.m.%' OR LOWER(COALESCE(ice.nombre, '')) LIKE '%refacci%am%' OR LOWER(COALESCE(ice.nombre, '')) LIKE '%coffee%break%am%' OR LOWER(COALESCE(ice.nombre, '')) LIKE '%coffee%break%a.m.%' OR (LOWER(COALESCE(sc.nombre, '')) LIKE '%refa%am%' AND LOWER(COALESCE(ice.nombre, '')) NOT LIKE '%almuerzo%' AND LOWER(COALESCE(ice.nombre, '')) NOT LIKE '%cena%')",
    'cant_refacciones_am'
  );
  const almuerzosSql = buildMealCountSubquery(
    "LOWER(COALESCE(ice.nombre, '')) LIKE '%almuerzo%' OR (LOWER(COALESCE(sc.nombre, '')) LIKE '%almuerzo%' AND LOWER(COALESCE(ice.nombre, '')) NOT LIKE '%cena%' AND LOWER(COALESCE(ice.nombre, '')) NOT LIKE '%desayuno%')",
    'cant_almuerzos'
  );
  const refPmSql = buildMealCountSubquery(
    "LOWER(COALESCE(ice.nombre, '')) LIKE '%refa%pm%' OR LOWER(COALESCE(ice.nombre, '')) LIKE '%refa%p.m.%' OR LOWER(COALESCE(ice.nombre, '')) LIKE '%refacci%pm%' OR LOWER(COALESCE(ice.nombre, '')) LIKE '%coffee%break%pm%' OR LOWER(COALESCE(ice.nombre, '')) LIKE '%coffee%break%p.m.%' OR (LOWER(COALESCE(sc.nombre, '')) LIKE '%refa%pm%' AND LOWER(COALESCE(ice.nombre, '')) NOT LIKE '%almuerzo%' AND LOWER(COALESCE(ice.nombre, '')) NOT LIKE '%cena%')",
    'cant_refacciones_pm'
  );
  const cenasSql = buildMealCountSubquery(
    "LOWER(COALESCE(ice.nombre, '')) LIKE '%cena%' OR (LOWER(COALESCE(sc.nombre, '')) LIKE '%cena%' AND LOWER(COALESCE(ice.nombre, '')) NOT LIKE '%almuerzo%' AND LOWER(COALESCE(ice.nombre, '')) NOT LIKE '%desayuno%')",
    'cant_cenas'
  );

  let query = `SELECT
      e.Idocupacion,
      e.Institucion,
      e.Pax,
      e.PaxCompartido,
      e.Estatuscotizacion,
      COALESCE(u.nombre_completo, u.nombre, e.Vendedor) AS Vendedor,
      e.FechaEvento,
      e.FechaSalida,
      e.HoraI,
      e.HoraF,
      e.TipoEvento,
      e.Telefono,
      e.Salon,
      e.SalonPrincipal,
      (SELECT COUNT(*) FROM event_notas n WHERE n.idocupacion = e.Idocupacion) AS cant_notas,
      CASE
        WHEN COALESCE(m.tiene_alertas, 0) = 1 THEN 1
        WHEN EXISTS (
          SELECT 1 FROM informe_dias_detalle dd
          JOIN informes_eventos ie ON dd.informe_id = ie.id
          WHERE ie.id_ocupacion = e.Idocupacion
          AND dd.descripcion_montaje IS NOT NULL
          AND dd.descripcion_montaje LIKE '%"alertas":%'
          AND dd.descripcion_montaje NOT LIKE '%"alertas":[]%'
          LIMIT 1
        ) THEN 1
        ELSE 0
      END AS tiene_alertas,
      ${TIENE_INFORME_DIA_SQL} AS tiene_informe,
      m.alertas_text,
      ${desayunosSql},
      ${refAmSql},
      ${almuerzosSql},
      ${refPmSql},
      ${cenasSql}
    FROM tbl_seguimientocotizaciones e
    LEFT JOIN evento_metadatos m ON e.Idocupacion = m.id_ocupacion
    ${EVENTO_USER_JOIN}
    WHERE e.Estatuscotizacion IN (4, 7, 8)`;

  const params = [];
  if (search) {
    const searchTerm = `%${search}%`;
    query += ' AND (e.Institucion LIKE ? OR e.Salon LIKE ? OR e.Vendedor LIKE ? OR e.TipoEvento LIKE ?)';
    params.push(searchTerm, searchTerm, searchTerm, searchTerm);
  } else if (date) {
    query += ' AND YEARWEEK(FechaEvento, 1) = YEARWEEK(?, 1)';
    params.push(date);
  } else {
    query += ' AND YEARWEEK(FechaEvento, 1) = YEARWEEK(CURDATE(), 1)';
  }

  query += ' ORDER BY FechaEvento ASC, HoraI ASC;';

  const [rows] = await pool.query(query, params);
  return rows;
}

export async function getEventById(id) {
  const baseId = stripSlotSuffix(id);
  const [rows] = await pool.query(
    `
      SELECT
        e.Idocupacion,
        e.Institucion,
        COALESCE(
          (SELECT p.Pax FROM tbl_seguimientocotizaciones p WHERE (p.Idocupacion = e.Idocupacion OR p.Idocupacion = ? OR p.Idocupacion LIKE CONCAT(?, '_%')) AND p.SalonPrincipal IS NOT NULL AND TRIM(p.Salon) = TRIM(p.SalonPrincipal) LIMIT 1),
          e.Pax
        ) AS Pax,
        e.Estatuscotizacion,
        COALESCE(u.nombre_completo, u.nombre, e.Vendedor) AS Vendedor,
        e.FechaEvento,
        e.FechaSalida,
        e.HoraI,
        e.HoraF,
        e.TipoEvento,
        e.Telefono,
        e.Salon,
        e.SalonPrincipal,
        e.EncargadoEvento,
        e.NoDoc,
        COALESCE(m.tiene_alertas, 0) AS tiene_alertas,
        ${TIENE_INFORME_DIA_SQL} AS tiene_informe,
        m.alertas_text
      FROM tbl_seguimientocotizaciones e
      LEFT JOIN evento_metadatos m ON e.Idocupacion = m.id_ocupacion
      ${EVENTO_USER_JOIN}
      WHERE e.Idocupacion = ?
    `,
    [baseId, baseId, id]
  );

  if (!rows || rows.length === 0) {
    throw createHttpError(404, 'Evento no encontrado');
  }

  return rows[0];
}

export async function getEventStats() {
  const [[resumenRows], [tipoRows], [salonRows], [proximos]] = await Promise.all([
    pool.query(`
      SELECT
        COUNT(*) AS total_eventos,
        SUM(CASE WHEN Estatuscotizacion = 4 THEN 1 ELSE 0 END) AS confirmados,
        SUM(CASE WHEN Estatuscotizacion = 7 THEN 1 ELSE 0 END) AS pre_reservas,
        SUM(CASE WHEN Estatuscotizacion = 8 THEN 1 ELSE 0 END) AS mantenimientos,
        SUM(Pax) AS total_pax,
        ROUND(AVG(Pax)) AS pax_promedio
      FROM tbl_seguimientocotizaciones
      WHERE Estatuscotizacion IN (4, 7, 8)
    `),
    pool.query(`
      SELECT TipoEvento, COUNT(*) AS cantidad
      FROM tbl_seguimientocotizaciones
      WHERE Estatuscotizacion IN (4, 7, 8) AND TipoEvento IS NOT NULL AND TipoEvento != ''
      GROUP BY TipoEvento
      ORDER BY cantidad DESC
      LIMIT 6
    `),
    pool.query(`
      SELECT Salon, COUNT(*) AS cantidad
      FROM tbl_seguimientocotizaciones
      WHERE Estatuscotizacion IN (4, 7, 8) AND Salon IS NOT NULL AND Salon != ''
      GROUP BY Salon
      ORDER BY cantidad DESC
      LIMIT 5
    `),
    pool.query(`
      SELECT Idocupacion, Institucion, FechaEvento, HoraI, Pax, Estatuscotizacion, Salon
      FROM tbl_seguimientocotizaciones
      WHERE Estatuscotizacion IN (4, 7, 8) AND FechaEvento >= CURDATE()
      ORDER BY FechaEvento ASC, HoraI ASC
      LIMIT 5
    `),
  ]);

  return {
    resumen: resumenRows[0],
    por_tipo: tipoRows,
    por_salon: salonRows,
    proximos_eventos: proximos,
  };
}
