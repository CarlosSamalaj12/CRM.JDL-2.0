import pool from '../config/db.js';
import { applyInformeResolutionsInternal } from './informeService.js';
import { ALLOWED_CRM_STATUSES, NUMERIC_STATUS_MAP } from '../validators/eventsValidators.js';
import { saveEventQuote, computeQuoteFinancialTotals } from './eventsQuoteService.js';

export { saveEventQuote, computeQuoteFinancialTotals };

const HARD_BLOCK_STATUSES = ['Confirmado', 'Pre reserva'];
const NON_CONFLICTING_DRAFT_STATUSES = new Set([
  'Cancelado',
  'Perdido',
  'Mantenimiento Realizado',
]);

const TIENE_INFORME_DIA_SQL = `
  CASE
    WHEN EXISTS (
      SELECT 1
      FROM informe_dias_detalle dd
      WHERE dd.informe_id = (
        SELECT MAX(ie.id)
        FROM informes_eventos ie
        WHERE ie.id_ocupacion = e.Idocupacion
           OR SUBSTRING_INDEX(ie.id_ocupacion, '_s', 1) = SUBSTRING_INDEX(e.Idocupacion, '_s', 1)
           OR ie.id_ocupacion LIKE CONCAT(SUBSTRING_INDEX(e.Idocupacion, '_s', 1), '_%')
      )
      AND (
        DATE(dd.fecha_evento) = DATE(e.FechaEvento)
        OR NOT EXISTS (
          SELECT 1 FROM tbl_seguimientocotizaciones t2
          WHERE SUBSTRING_INDEX(t2.Idocupacion, '_s', 1) = SUBSTRING_INDEX(e.Idocupacion, '_s', 1)
            AND DATE(t2.FechaEvento) != DATE(e.FechaEvento)
        )
      )
      AND (
        dd.menu_id IS NOT NULL
        OR (dd.comentario_menu IS NOT NULL AND TRIM(dd.comentario_menu) != '')
        OR EXISTS (SELECT 1 FROM informe_dia_menu_detalle m WHERE m.dia_id = dd.id)
        OR (
          dd.descripcion_montaje IS NOT NULL
          AND TRIM(dd.descripcion_montaje) != ''
          AND (
            LEFT(TRIM(dd.descripcion_montaje), 1) != '{'
            OR dd.descripcion_montaje REGEXP 'tipo_montaje|equipo_necesario|manteleria|mesas|sillas|cristaleria|observaciones|num_personas'
          )
        )
      )
    ) THEN 1
    ELSE 0
  END
`;

const EVENTO_USER_JOIN = `
  LEFT JOIN eventos ev ON e.Idocupacion = ev.id
  LEFT JOIN usuarios u ON ev.id_usuario = u.id
`;

function buildMealCountSubquery(conditionSql, alias) {
  return `
        CASE
          WHEN e.Idocupacion = (
            SELECT t.Idocupacion
            FROM tbl_seguimientocotizaciones t
            WHERE SUBSTRING_INDEX(t.Idocupacion, '_s', 1) = SUBSTRING_INDEX(e.Idocupacion, '_s', 1)
              AND DATE(t.FechaEvento) = DATE(e.FechaEvento)
            ORDER BY t.Pax DESC, t.Idocupacion ASC
            LIMIT 1
          ) THEN
            (SELECT COALESCE(SUM(ice.cantidad), 0)
             FROM items_cotizacion_evento ice
             LEFT JOIN servicios s ON ice.id_servicio = s.id
             LEFT JOIN subcategorias_servicio sc ON s.id_subcategoria = sc.id
             WHERE SUBSTRING_INDEX(ice.id_evento, '_s', 1) = SUBSTRING_INDEX(e.Idocupacion, '_s', 1)
               AND DATE(COALESCE(ice.fecha_servicio, e.FechaEvento)) = DATE(e.FechaEvento)
               AND (${conditionSql})
            )
          ELSE 0
        END AS ${alias}`;
}

function createHttpError(status, message, extra = null) {
  const err = new Error(message);
  err.status = status;
  if (extra) err.extra = extra;
  return err;
}

export const toStr = (val) => String(val || '').trim();

export const stripSlotSuffix = (val) => toStr(val).replace(/_(s|slot)\d+.*$/, '');

export const asSafeDate = (val) => {
  if (!val) return '1970-01-01';
  const s = String(val).trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '1970-01-01';
};

export const asSafeTime = (val) => {
  if (!val) return '00:00:00';
  const s = String(val).trim();
  if (/^\d{2}:\d{2}:\d{2}$/.test(s)) return s;
  if (/^\d{2}:\d{2}$/.test(s)) return `${s}:00`;
  return '00:00:00';
};

export const toIsoDate = (val) => {
  if (!val) return '';
  if (typeof val === 'string') {
    const clean = val.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(clean)) return clean.slice(0, 10);
  }
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export function toHHmmStr(val) {
  if (!val) return '';
  const s = String(val).trim();
  const match = s.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return '';
  return `${String(match[1]).padStart(2, '0')}:${match[2]}`;
}

export function clockToMinutes(hhmm) {
  const m = String(hhmm || '').match(/^(\d{2}):(\d{2})$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm >= 60) return null;
  return hh * 60 + mm;
}

export function clockRangesOverlap(aStart, aEnd, bStart, bEnd) {
  const aS = clockToMinutes(aStart);
  const aE = clockToMinutes(aEnd);
  const bS = clockToMinutes(bStart);
  const bE = clockToMinutes(bEnd);
  if (aS === null || aE === null || bS === null || bE === null) return false;
  return aS < bE && aE > bS;
}

export function isoDatesOverlap(aStart, aEnd, bStart, bEnd) {
  const aS = String(aStart || '');
  const aE = String(aEnd || aS);
  const bS = String(bStart || '');
  const bE = String(bEnd || bS);
  if (!aS || !bS) return true;
  return aS <= bE && bS <= aE;
}

export function isSalonConflictDisabled(salonName, disabledList) {
  if (!Array.isArray(disabledList) || disabledList.length === 0) return false;
  const target = String(salonName || '').trim().toLowerCase();
  if (!target) return false;
  return disabledList.some((s) => String(s || '').trim().toLowerCase() === target);
}

// SINCRONIZAR ÚLTIMO CONTACTO EN POSIBLES VENTAS VINCULADAS
async function touchPosiblesVentasSeguimiento(rawId, baseId, { groupId = null, blocking = false } = {}) {
  const hasGroup = Boolean(groupId);
  const sql = `
    UPDATE posibles_ventas
        SET primer_seguimiento_en = COALESCE(primer_seguimiento_en, CURRENT_TIMESTAMP),
            ultimo_seguimiento_en = CURRENT_TIMESTAMP
      WHERE evento_id IS NOT NULL
        AND (
          evento_id = ?
          OR evento_id = ?
          OR evento_id = SUBSTRING_INDEX(?, '_s', 1)
          OR SUBSTRING_INDEX(evento_id, '_s', 1) = ?
          ${hasGroup ? "OR SUBSTRING_INDEX(evento_id, '_s', 1) = ?" : ''}
        )
  `;
  const params = hasGroup
    ? [rawId, baseId, rawId, baseId, groupId]
    : [rawId, baseId, rawId, baseId];

  if (blocking) {
    try {
      await pool.query(sql, params);
    } catch {
      // non-fatal sync
    }
    return;
  }

  pool.query(sql, params).catch(() => {});
}

async function readNoConflictSalons(connOrPool) {
  try {
    const [rows] = await connOrPool.query(
      "SELECT valor_json FROM app_state_kv WHERE clave = 'salonConflictDisabled' LIMIT 1"
    );
    if (rows && rows.length > 0 && rows[0].valor_json) {
      const parsed = JSON.parse(rows[0].valor_json);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore invalid json
  }
  return [];
}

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

export async function evaluateSlotsConflictsAgainstDb(
  connOrPool,
  rawSlots,
  { excludeEventId = null, excludeGroupId = null } = {}
) {
  const slots = Array.isArray(rawSlots) ? rawSlots.filter((s) => s && typeof s === 'object') : [];
  if (slots.length === 0) {
    return { ok: true, results: [], hardConflicts: [], warnings: [] };
  }

  const noConflictSalons = await readNoConflictSalons(connOrPool);

  // 1. Verificar traslapes internos entre slots del mismo evento
  const results = [];
  const overlapIndexes = new Set();
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      const aStatus = String(a.status || '').trim();
      const bStatus = String(b.status || '').trim();
      if (NON_CONFLICTING_DRAFT_STATUSES.has(aStatus) || NON_CONFLICTING_DRAFT_STATUSES.has(bStatus)) {
        continue;
      }
      if (String(a.salon || '').trim().toLowerCase() !== String(b.salon || '').trim().toLowerCase()) {
        continue;
      }
      if (isSalonConflictDisabled(a.salon, noConflictSalons)) continue;

      const aStartD = toIsoDate(a.dateStart || a.date || a.eventDateStart);
      const aEndD = toIsoDate(a.dateEnd || a.endDate || a.eventDateEnd || aStartD);
      const bStartD = toIsoDate(b.dateStart || b.date || b.eventDateStart);
      const bEndD = toIsoDate(b.dateEnd || b.endDate || b.eventDateEnd || bStartD);
      if (!isoDatesOverlap(aStartD, aEndD, bStartD, bEndD)) continue;

      const aStartT = toHHmmStr(a.startTime || a.hora_inicio);
      const aEndT = toHHmmStr(a.endTime || a.hora_fin);
      const bStartT = toHHmmStr(b.startTime || b.hora_inicio);
      const bEndT = toHHmmStr(b.endTime || b.hora_fin);
      if (!clockRangesOverlap(aStartT, aEndT, bStartT, bEndT)) continue;

      const msg = `El salón "${a.salon}" tiene horarios traslapados (${aStartT}-${aEndT} y ${bStartT}-${bEndT})`;
      overlapIndexes.add(i);
      overlapIndexes.add(j);
      results.push({ index: i, ok: false, message: msg, hint: msg, type: 'conflict', slot: a });
      results.push({ index: j, ok: false, message: msg, hint: msg, type: 'conflict', slot: b });
    }
  }

  // 2. Consultar en MariaDB únicamente eventos activos en el rango mínimo-máximo de fechas de los slots
  const allDates = [];
  for (const s of slots) {
    const sStart = toIsoDate(s.dateStart || s.date || s.eventDateStart);
    const sEnd = toIsoDate(s.dateEnd || s.endDate || s.eventDateEnd || sStart);
    if (sStart) allDates.push(sStart);
    if (sEnd) allDates.push(sEnd);
  }
  allDates.sort();
  const minDate = allDates[0] || '';
  const maxDate = allDates[allDates.length - 1] || '';

  let dbEvents = [];
  if (minDate && maxDate) {
    const exId = toStr(excludeEventId);
    const exBase = exId ? stripSlotSuffix(exId) : '';
    const exGroup = toStr(excludeGroupId) || exBase;

    let sql = `
      SELECT id, id_grupo, nombre, nombre_salon,
             DATE_FORMAT(fecha_evento, '%Y-%m-%d') AS fecha_evento,
             hora_inicio, hora_fin, estado
      FROM eventos
      WHERE fecha_evento BETWEEN ? AND ?
        AND estado IN ('Confirmado', 'Pre reserva', 'Mantenimiento')
    `;
    const params = [minDate, maxDate];

    if (exId || exGroup) {
      sql += " AND id != ? AND id != ? AND COALESCE(id_grupo, '') != ? AND id NOT LIKE CONCAT(?, '_%')";
      params.push(exId || '__none__', exBase || '__none__', exGroup || '__none__', exBase || '__none__');
    }

    const [rows] = await connOrPool.query(sql, params);
    dbEvents = (rows || []).map((r) => ({
      id: toStr(r.id),
      groupId: toStr(r.id_grupo),
      name: toStr(r.nombre),
      salon: toStr(r.nombre_salon),
      date: toIsoDate(r.fecha_evento),
      startTime: toHHmmStr(r.hora_inicio),
      endTime: toHHmmStr(r.hora_fin),
      status: toStr(r.estado),
    }));
  }

  for (let i = 0; i < slots.length; i++) {
    if (overlapIndexes.has(i)) continue;
    const slot = slots[i];
    const slotStatus = toStr(slot.status);
    const slotSalon = toStr(slot.salon);
    const slotStartD = toIsoDate(slot.dateStart || slot.date || slot.eventDateStart);
    const slotEndD = toIsoDate(slot.dateEnd || slot.endDate || slot.eventDateEnd || slotStartD);
    const slotStartT = toHHmmStr(slot.startTime || slot.hora_inicio);
    const slotEndT = toHHmmStr(slot.endTime || slot.hora_fin);

    if (
      !slotStartD ||
      !slotStartT ||
      !slotEndT ||
      NON_CONFLICTING_DRAFT_STATUSES.has(slotStatus) ||
      isSalonConflictDisabled(slotSalon, noConflictSalons)
    ) {
      results.push({ index: i, ok: true, message: '', hint: '', slot });
      continue;
    }

    const matchingDb = dbEvents.filter((e) => {
      if (isSalonConflictDisabled(e.salon, noConflictSalons)) return false;
      if (e.salon !== slotSalon) return false;
      if (!e.date || e.date < slotStartD || e.date > slotEndD) return false;
      return clockRangesOverlap(e.startTime, e.endTime, slotStartT, slotEndT);
    });

    const maintenanceBlocks = matchingDb.filter((e) => e.status === 'Mantenimiento');
    const hardBlocks = matchingDb.filter((e) => HARD_BLOCK_STATUSES.includes(e.status));

    if (
      maintenanceBlocks.length > 0 &&
      slotStatus !== 'Lista de Espera' &&
      slotStatus !== 'Mantenimiento'
    ) {
      results.push({
        index: i,
        ok: false,
        message: 'Salón en Mantenimiento este día. Solo se permite Lista de Espera.',
        hint: 'Mantenimiento activo: no se permite Confirmado ni Pre reserva.',
        type: 'maintenance',
        slot,
      });
      continue;
    }

    if (hardBlocks.length > 0) {
      if (slotStatus === 'Mantenimiento') {
        results.push({
          index: i,
          ok: false,
          message:
            'No puedes poner en Mantenimiento: ya hay una reserva Confirmada o Pre reserva en ese horario.',
          hint: 'Mantenimiento solo se permite si no hay Confirmado ni Pre reserva cruzados.',
          type: 'conflict',
          slot,
        });
        continue;
      }
      if (slotStatus === 'Confirmado' || slotStatus === 'Pre reserva') {
        results.push({
          index: i,
          ok: false,
          message: `Ya hay un evento ${hardBlocks[0]?.name || 'Confirmado/Pre reserva'} en ese horario en el salón ${slotSalon}.`,
          hint: 'Solo puede existir un Confirmado o Pre reserva por horario. Usa Lista de Espera.',
          type: 'conflict',
          conflictingEvents: hardBlocks,
          slot,
        });
        continue;
      }
      results.push({
        index: i,
        ok: true,
        hint: `Hay cruce con ${hardBlocks.length} evento(s) Confirmado/Pre reserva. Recomendado: Lista de Espera.`,
        type: 'warning',
        conflictingEvents: hardBlocks,
        slot,
      });
      continue;
    }

    results.push({ index: i, ok: true, message: '', hint: '', slot });
  }

  const hardConflicts = results.filter((r) => !r.ok);
  const warnings = results.filter((r) => r.ok && r.type === 'warning');
  return {
    ok: hardConflicts.length === 0,
    results,
    hardConflicts,
    warnings,
  };
}

export async function checkEventConflicts({ slots, excludeEventId, excludeGroupId } = {}) {
  return evaluateSlotsConflictsAgainstDb(pool, slots, {
    excludeEventId,
    excludeGroupId,
  });
}

export async function getEventReservation(id) {
  const rawId = toStr(id);
  if (!rawId) throw createHttpError(400, 'ID de evento requerido');
  const baseId = stripSlotSuffix(rawId);

  const [eventRows] = await pool.query(
    `SELECT id, id_grupo, nombre, nombre_salon, salon_principal,
            DATE_FORMAT(fecha_evento, '%Y-%m-%d') AS fecha_evento,
            DATE_FORMAT(fecha_inicio_reserva, '%Y-%m-%d') AS fecha_inicio_reserva,
            DATE_FORMAT(fecha_fin_reserva, '%Y-%m-%d') AS fecha_fin_reserva,
            hora_inicio, hora_fin, estado, id_usuario,
            pax, pax_compartido, slot_pax, notas, cotizacion_json
     FROM eventos
     WHERE id = ? OR id = ? OR id_grupo = ? OR id LIKE CONCAT(?, '_%')
     ORDER BY (id = ?) DESC, fecha_evento ASC, id ASC`,
    [rawId, baseId, baseId, baseId, baseId]
  );

  if (!eventRows || eventRows.length === 0) {
    throw createHttpError(404, 'Reservación no encontrada', { ok: false });
  }

  const groupIds = Array.from(new Set(eventRows.map((r) => toStr(r.id_grupo)).filter(Boolean)));
  let allRows = eventRows;
  if (groupIds.length > 0 && !groupIds.includes(baseId)) {
    const gid = groupIds[0];
    const [moreRows] = await pool.query(
      `SELECT id, id_grupo, nombre, nombre_salon, salon_principal,
              DATE_FORMAT(fecha_evento, '%Y-%m-%d') AS fecha_evento,
              DATE_FORMAT(fecha_inicio_reserva, '%Y-%m-%d') AS fecha_inicio_reserva,
              DATE_FORMAT(fecha_fin_reserva, '%Y-%m-%d') AS fecha_fin_reserva,
              hora_inicio, hora_fin, estado, id_usuario,
              pax, pax_compartido, slot_pax, notas, cotizacion_json
       FROM eventos
       WHERE id_grupo = ? OR id = ?
       ORDER BY (id = ?) DESC, fecha_evento ASC, id ASC`,
      [gid, gid, gid]
    );
    if (moreRows && moreRows.length > allRows.length) {
      allRows = moreRows;
    }
  }

  const [advanceRows] = await pool.query(
    `SELECT id, id_evento, DATE_FORMAT(fecha_anticipo, '%Y-%m-%d') AS fecha_anticipo,
            monto, tipo_pago, descripcion, numero_boleta,
            id_usuario_creador, nombre_usuario_creador,
            nombre_evidencia, tipo_evidencia, creado_en_iso,
            (evidencia_datos IS NOT NULL AND LENGTH(evidencia_datos) > 0) AS tiene_evidencia
     FROM anticipos_evento
     WHERE id_evento = ? OR id_evento = ? OR id_evento LIKE CONCAT(?, '_%')
     ORDER BY fecha_anticipo ASC, creado_en_iso ASC`,
    [rawId, baseId, baseId]
  );

  const tableAdvances = (advanceRows || []).map((a) => ({
    id: toStr(a.id),
    amount: Number(a.monto || 0),
    paymentType: toStr(a.tipo_pago),
    date: toIsoDate(a.fecha_anticipo),
    voucherNumber: toStr(a.numero_boleta),
    description: toStr(a.descripcion),
    evidenceDataUrl: Number(a.tiene_evidencia) !== 0 ? `/api/anticipos/${a.id}/evidencia` : '',
    evidenceName: toStr(a.nombre_evidencia),
    evidenceType: toStr(a.tipo_evidencia),
    createdAt: toStr(a.creado_en_iso),
    createdByUserId: toStr(a.id_usuario_creador),
    createdByName: toStr(a.nombre_usuario_creador),
  }));

  let inheritedQuote = null;
  for (const ev of allRows) {
    if (ev.cotizacion_json) {
      try {
        const parsed =
          typeof ev.cotizacion_json === 'string'
            ? JSON.parse(ev.cotizacion_json)
            : ev.cotizacion_json;
        if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
          inheritedQuote = parsed;
          break;
        }
        if (!inheritedQuote && parsed && typeof parsed === 'object') {
          inheritedQuote = parsed;
        }
      } catch {
        // ignore invalid json
      }
    }
  }

  const salonesSet = Array.from(new Set(allRows.map((r) => toStr(r.nombre_salon)).filter(Boolean)));
  const normalizedEvents = allRows.map((e) => {
    let quote = null;
    if (e.cotizacion_json) {
      try {
        quote =
          typeof e.cotizacion_json === 'string'
            ? JSON.parse(e.cotizacion_json)
            : e.cotizacion_json;
      } catch {
        quote = null;
      }
    }
    const hasOwnItems = quote && Array.isArray(quote.items) && quote.items.length > 0;
    if (!hasOwnItems && inheritedQuote) {
      quote = JSON.parse(JSON.stringify(inheritedQuote));
    }
    if (!quote || typeof quote !== 'object') quote = {};

    const advMap = new Map();
    if (Array.isArray(quote.advances)) {
      for (const adv of quote.advances) {
        if (adv && adv.id) advMap.set(toStr(adv.id), adv);
      }
    }
    for (const adv of tableAdvances) {
      if (adv && adv.id) advMap.set(toStr(adv.id), adv);
    }
    quote.advances = Array.from(advMap.values());

    return {
      id: toStr(e.id),
      groupId: e.id_grupo ? toStr(e.id_grupo) : null,
      name: toStr(e.nombre),
      salon: toStr(e.nombre_salon),
      mainSalon: toStr(e.salon_principal || e.nombre_salon || ''),
      salones: salonesSet,
      date: toIsoDate(e.fecha_evento),
      eventDateStart: toIsoDate(e.fecha_inicio_reserva) || toIsoDate(e.fecha_evento),
      eventDateEnd:
        toIsoDate(e.fecha_fin_reserva) ||
        toIsoDate(e.fecha_inicio_reserva) ||
        toIsoDate(e.fecha_evento),
      endDate:
        toIsoDate(e.fecha_fin_reserva) ||
        toIsoDate(e.fecha_inicio_reserva) ||
        toIsoDate(e.fecha_evento),
      status: toStr(e.estado),
      startTime: toHHmmStr(e.hora_inicio),
      endTime: toHHmmStr(e.hora_fin),
      userId: toStr(e.id_usuario),
      pax: e.pax === null || e.pax === undefined ? null : Number(e.pax),
      paxCompartido:
        Number(e.pax_compartido) === 2 ? 'principal' : Number(e.pax_compartido) === 1,
      paxTipo:
        Number(e.pax_compartido) === 2
          ? 'principal'
          : Number(e.pax_compartido) === 1
            ? 'compartido'
            : 'no_compartido',
      pax_compartido: Number(e.pax_compartido || 0),
      slotPax: e.slot_pax === null || e.slot_pax === undefined ? null : Number(e.slot_pax),
      notes: toStr(e.notas),
      quote,
    };
  });

  const primary =
    normalizedEvents.find((ev) => ev.id === rawId) ||
    normalizedEvents.find((ev) => ev.id === baseId) ||
    normalizedEvents[0];

  return {
    ok: true,
    id: primary.id,
    baseId,
    groupId: primary.groupId || baseId,
    event: { ...primary, _allExpanded: normalizedEvents },
    expandedEvents: normalizedEvents,
  };
}

export async function updateEventStatus(id, { estatus, status, applyToGroup } = {}) {
  const rawId = toStr(id);
  if (!rawId) {
    throw createHttpError(400, 'ID de evento requerido');
  }
  const baseId = stripSlotSuffix(rawId);

  let mappedStatus;
  if (estatus !== undefined && estatus !== null && estatus !== '') {
    if (![4, 7, 8].includes(Number(estatus))) {
      throw createHttpError(
        400,
        'Estatus inválido. Debe ser 4 (Confirmado), 7 (Pre-reserva) u 8 (Mantenimiento)'
      );
    }
    mappedStatus = NUMERIC_STATUS_MAP[Number(estatus)];
  } else if (status !== undefined && status !== null && String(status).trim()) {
    const cleanStatus = String(status).trim();
    if (!ALLOWED_CRM_STATUSES.has(cleanStatus)) {
      throw createHttpError(400, `Estatus inválido: "${cleanStatus}"`);
    }
    mappedStatus = cleanStatus;
  } else {
    throw createHttpError(400, 'Debe indicar estatus o status.');
  }

  const updateAllSlots = applyToGroup !== false && status !== undefined && estatus === undefined;
  if (updateAllSlots) {
    await pool.query(
      `UPDATE eventos SET estado = ? WHERE id = ? OR id = ? OR id_grupo = ? OR id LIKE CONCAT(?, '_%')`,
      [mappedStatus, rawId, baseId, baseId, baseId]
    );
  } else {
    await pool.query('UPDATE eventos SET estado = ? WHERE id = ?', [mappedStatus, rawId]);
  }

  touchPosiblesVentasSeguimiento(rawId, baseId);

  return { id: rawId, baseId, status: mappedStatus, applyToGroup: updateAllSlots };
}

export async function upsertEventSlot(conn, e) {
  const id = toStr(e?.id);
  if (!id) return;

  const groupId = toStr(e?.groupId) || id;
  const baseId = stripSlotSuffix(id);

  let quoteJson = null;
  const hasIncomingItems = e?.quote && Array.isArray(e.quote.items) && e.quote.items.length > 0;
  if (e?.quote && typeof e.quote === 'object') {
    quoteJson = JSON.stringify(Object.assign({}, e.quote, { advances: undefined }));
  } else if (e?.quote) {
    quoteJson = JSON.stringify(e.quote);
  }

  // Herencia automática: si el slot no trae cotización con items, intentar heredar del padre o grupo existente
  if (!hasIncomingItems) {
    try {
      const [parentQuotes] = await conn.query(
        `SELECT cotizacion_json FROM eventos
         WHERE (id = ? OR id = ? OR id_grupo = ?)
           AND cotizacion_json IS NOT NULL
           AND cotizacion_json != ''
           AND JSON_VALID(cotizacion_json)
           AND JSON_LENGTH(JSON_EXTRACT(cotizacion_json, '$.items')) > 0
         ORDER BY (id = ?) DESC LIMIT 1`,
        [baseId, groupId, groupId, baseId]
      );
      if (parentQuotes && parentQuotes.length > 0 && parentQuotes[0].cotizacion_json) {
        quoteJson = parentQuotes[0].cotizacion_json;
      }
    } catch {
      // ignore inheritance fallback errors
    }
  }

  await conn.query(
    `INSERT INTO eventos
      (id, id_grupo, nombre, nombre_salon, salon_principal, fecha_evento, fecha_inicio_reserva, fecha_fin_reserva, hora_inicio, hora_fin, estado, id_usuario, pax, pax_compartido, slot_pax, notas, cotizacion_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
      id_grupo = VALUES(id_grupo),
      nombre = VALUES(nombre),
      nombre_salon = VALUES(nombre_salon),
      salon_principal = VALUES(salon_principal),
      fecha_evento = VALUES(fecha_evento),
      fecha_inicio_reserva = VALUES(fecha_inicio_reserva),
      fecha_fin_reserva = VALUES(fecha_fin_reserva),
      hora_inicio = VALUES(hora_inicio),
      hora_fin = VALUES(hora_fin),
      estado = VALUES(estado),
      id_usuario = VALUES(id_usuario),
      pax = VALUES(pax),
      pax_compartido = VALUES(pax_compartido),
      slot_pax = VALUES(slot_pax),
      notas = VALUES(notas),
      cotizacion_json = CASE
        WHEN VALUES(cotizacion_json) IS NOT NULL AND JSON_VALID(VALUES(cotizacion_json)) AND JSON_LENGTH(JSON_EXTRACT(VALUES(cotizacion_json), '$.items')) > 0
          THEN VALUES(cotizacion_json)
        WHEN eventos.cotizacion_json IS NOT NULL AND JSON_VALID(eventos.cotizacion_json) AND JSON_LENGTH(JSON_EXTRACT(eventos.cotizacion_json, '$.items')) > 0
          THEN eventos.cotizacion_json
        ELSE COALESCE(VALUES(cotizacion_json), eventos.cotizacion_json)
      END`,
    [
      id,
      groupId,
      toStr(e?.name) || '(sin nombre)',
      toStr(e?.salon) || '(sin salon)',
      toStr(e?.mainSalon) || toStr(e?.salon) || null,
      asSafeDate(e?.date),
      asSafeDate(e?.eventDateStart || e?.date),
      asSafeDate(e?.eventDateEnd || e?.endDate || e?.eventDateStart || e?.date),
      asSafeTime(e?.startTime),
      asSafeTime(e?.endTime),
      toStr(e?.status) || 'Reserva sin Cotizacion',
      toStr(e?.userId) || null,
      e?.pax === null || e?.pax === undefined || e?.pax === ''
        ? null
        : Math.max(0, Number(e.pax)),
      e?.paxCompartido === 'principal' ||
      e?.paxCompartido === 2 ||
      e?.paxTipo === 'principal' ||
      Number(e?.pax_compartido) === 2
        ? 2
        : e?.paxCompartido === true ||
            Number(e?.paxCompartido) === 1 ||
            Number(e?.pax_compartido) === 1
          ? 1
          : 0,
      e?.slotPax === null || e?.slotPax === undefined || e?.slotPax === ''
        ? null
        : Math.max(0, Number(e.slotPax)),
      toStr(e?.notes) || null,
      quoteJson,
    ]
  );
}

export async function createEvent(body = {}) {
  const eventData = body?.event || body;
  const expanded =
    Array.isArray(body?.expandedEvents) && body.expandedEvents.length > 0
      ? body.expandedEvents
      : Array.isArray(eventData?._allExpanded) && eventData._allExpanded.length > 0
        ? eventData._allExpanded
        : [eventData];

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const firstId = toStr(expanded[0]?.id || eventData?.id);
    const firstBaseId = firstId ? stripSlotSuffix(firstId) : '';
    const firstGroupId = toStr(expanded[0]?.groupId || eventData?.groupId || firstBaseId);

    // Validación atómica contra doble-reserva simultánea en MariaDB
    const conflictEval = await evaluateSlotsConflictsAgainstDb(conn, expanded, {
      excludeEventId: firstId,
      excludeGroupId: firstGroupId,
    });
    if (!conflictEval.ok) {
      await conn.rollback();
      throw createHttpError(
        409,
        conflictEval.hardConflicts[0]?.message || 'Conflicto de horario en el salón seleccionado.',
        {
          conflict: true,
          code: 'SALON_CONFLICT',
          conflicts: conflictEval.hardConflicts,
        }
      );
    }

    for (const slot of expanded) {
      await upsertEventSlot(conn, slot);
    }

    await conn.commit();

    if (firstId || firstBaseId) {
      touchPosiblesVentasSeguimiento(firstId, firstBaseId);
    }

    const savedEvent = expanded[0] || eventData;
    return {
      savedEvent,
      expandedEvents: expanded,
      baseId: firstBaseId,
      groupId: firstGroupId,
    };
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

export async function updateEvent(id, body = {}, user = null) {
  const eventData = body?.event || body;
  const rawId = toStr(id);
  const baseId = stripSlotSuffix(rawId);
  const groupId = toStr(eventData?.groupId || baseId);

  const hasExplicitMultiSlots =
    (Array.isArray(body?.expandedEvents) && body.expandedEvents.length > 0) ||
    (Array.isArray(eventData?._allExpanded) && eventData._allExpanded.length > 0) ||
    (Array.isArray(eventData?.slots) && eventData.slots.length > 0);

  const expanded =
    Array.isArray(body?.expandedEvents) && body.expandedEvents.length > 0
      ? body.expandedEvents
      : Array.isArray(eventData?._allExpanded) && eventData._allExpanded.length > 0
        ? eventData._allExpanded
        : [eventData];

  const informeResolutions = Array.isArray(body?.informeResolutions)
    ? body.informeResolutions
    : Array.isArray(eventData?.informeResolutions)
      ? eventData.informeResolutions
      : [];

  const hasScheduleOrSalonFields = expanded.some(
    (s) =>
      s &&
      typeof s === 'object' &&
      (Boolean(toStr(s.salon)) ||
        Boolean(
          toStr(
            s.date || s.dateStart || s.eventDateStart || s.endDate || s.dateEnd || s.eventDateEnd
          )
        ))
  );
  const quotePayload = eventData?.quote || body?.quote;
  if (!hasScheduleOrSalonFields) {
    if (!eventData || Object.keys(eventData).length === 0) {
      throw createHttpError(400, 'Datos de evento requeridos para actualizar.');
    }
    if (quotePayload && typeof quotePayload === 'object') {
      const quoteResult = await saveEventQuote(rawId, {
        quote: quotePayload,
        status: eventData?.status || body?.status || undefined,
      });
      return { delegatedToQuote: true, ...quoteResult };
    }
  }

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    // BLINDAJE ANTIDESFASE DE INFORMES (Validación & Intercepción 409)
    const isQuoteOnly = !!(body?.isQuoteOnly || eventData?.isQuoteOnly || body?.quoteOnly);
    const skipDesyncCheck =
      isQuoteOnly || !hasScheduleOrSalonFields || expanded.every((s) => Boolean(s?.isQuoteOnly));

    if (hasScheduleOrSalonFields && !skipDesyncCheck) {
      const conflictEval = await evaluateSlotsConflictsAgainstDb(conn, expanded, {
        excludeEventId: rawId,
        excludeGroupId: groupId,
      });
      if (!conflictEval.ok) {
        await conn.rollback();
        throw createHttpError(
          409,
          conflictEval.hardConflicts[0]?.message || 'Conflicto de horario en el salón seleccionado.',
          {
            conflict: true,
            code: 'SALON_CONFLICT',
            conflicts: conflictEval.hardConflicts,
          }
        );
      }
    }

    const [informesActivos] = !skipDesyncCheck
      ? await conn.query(
          `
            SELECT i.id, i.id_ocupacion, i.version, i.estado
            FROM informes_eventos i
            WHERE (i.id_ocupacion = ? OR i.id_ocupacion = ? OR i.id_ocupacion LIKE CONCAT(?, '_%'))
              AND (i.estado IS NULL OR i.estado = 'activo')
              AND i.deleted_at IS NULL
              AND i.id = (
                SELECT i2.id FROM informes_eventos i2
                WHERE (i2.id_ocupacion = ? OR i2.id_ocupacion = ? OR i2.id_ocupacion LIKE CONCAT(?, '_%'))
                  AND (i2.estado IS NULL OR i2.estado = 'activo')
                  AND i2.deleted_at IS NULL
                ORDER BY i2.version DESC, i2.id DESC
                LIMIT 1
              )
          `,
          [rawId, baseId, baseId, rawId, baseId, baseId]
        )
      : [[]];

    let dias = [];
    if (!skipDesyncCheck && (!isQuoteOnly && informesActivos.length > 0)) {
      const infIds = informesActivos.map((inf) => inf.id);
      const [diasResult] = await conn.query(
        `
          SELECT idd.id AS dia_id, idd.informe_id,
                 DATE_FORMAT(idd.fecha_evento, '%Y-%m-%d') AS fecha_evento,
                 idd.descripcion_montaje,
                 cm.nombre_menu
          FROM informe_dias_detalle idd
          LEFT JOIN cat_menus cm ON idd.menu_id = cm.id
          WHERE idd.informe_id IN (?)
          ORDER BY idd.fecha_evento ASC, idd.id ASC
        `,
        [infIds]
      );
      dias = Array.isArray(diasResult) ? diasResult : [];

      let slotsForCoverageCheck = expanded;
      if (!hasExplicitMultiSlots) {
        const [existingDbSlots] = await conn.query(
          `SELECT id, nombre_salon AS salon, fecha_inicio_reserva AS dateStart, fecha_fin_reserva AS dateEnd, fecha_evento AS date, hora_inicio AS startTime, hora_fin AS endTime
           FROM eventos
           WHERE (id_grupo = ? OR id = ?)`,
          [groupId, groupId]
        );
        if (existingDbSlots && existingDbSlots.length > 0) {
          slotsForCoverageCheck = existingDbSlots.map((es) => {
            if (String(es.id) === String(eventData.id || rawId)) {
              return {
                ...es,
                ...eventData,
                salon: eventData.salon || es.salon,
                dateStart: eventData.dateStart || eventData.date || es.dateStart,
                dateEnd: eventData.dateEnd || eventData.endDate || es.dateEnd,
              };
            }
            return es;
          });
        }
      }

      const uncoveredConflicts = [];
      const emptyDiasToPrune = [];

      for (const d of dias) {
        let parsed = {};
        try {
          parsed =
            typeof d.descripcion_montaje === 'string'
              ? JSON.parse(d.descripcion_montaje)
              : d.descripcion_montaje || {};
        } catch {
          parsed = {};
        }

        const diaFecha = toIsoDate(d.fecha_evento);
        const diaSalon = (parsed.salon || parsed.montajes?.[0]?.salon || '').trim().toLowerCase();

        const matchingSlot = slotsForCoverageCheck.find((s) => {
          const sStart = toIsoDate(s.dateStart || s.eventDateStart || s.date || '');
          const sEnd = toIsoDate(s.dateEnd || s.eventDateEnd || s.endDate || sStart);
          const sSalon = String(s.salon || '').trim().toLowerCase();
          const coversDate = diaFecha ? diaFecha >= sStart && diaFecha <= sEnd : true;
          const sameSalon = diaSalon ? diaSalon === sSalon : true;
          return coversDate && sameSalon;
        });

        if (!matchingSlot) {
          const hasMenu = !!(d.nombre_menu && String(d.nombre_menu).trim().length > 0);
          const montajes = Array.isArray(parsed?.montajes) ? parsed.montajes : [];
          const hasMontaje = montajes.some(
            (m) =>
              (m.tipo_montaje && String(m.tipo_montaje).trim().length > 0) ||
              (m.observaciones && String(m.observaciones).trim().length > 0) ||
              (m.equipo_necesario && String(m.equipo_necesario).trim().length > 0)
          );
          const tiemposComida = Array.isArray(parsed?.items_tiempo_comida)
            ? parsed.items_tiempo_comida.filter(Boolean)
            : [];
          const hasComida = tiemposComida.length > 0 || !!parsed?.tiempo_comida;
          const isDayEmpty = !hasMenu && !hasMontaje && !hasComida;

          if (isDayEmpty) {
            emptyDiasToPrune.push({ informeId: d.informe_id, diaId: d.dia_id });
            continue;
          }

          const hasRes = informeResolutions.some(
            (r) =>
              Number(r.informeId) === Number(d.informe_id) &&
              (!r.diaId || Number(r.diaId) === Number(d.dia_id))
          );

          if (!hasRes) {
            uncoveredConflicts.push({
              informeId: d.informe_id,
              diaId: d.dia_id,
              fecha: diaFecha,
              salon: parsed.salon || 'No especificado',
              menuNombre: d.nombre_menu || 'Servicio programado',
              horario: parsed.horario || '',
            });
          }
        }
      }

      if (uncoveredConflicts.length > 0) {
        await conn.rollback();
        throw createHttpError(
          409,
          'La modificación desvincula fechas o salones con informes de evento activos.',
          {
            conflict: true,
            code: 'INFORMES_DESYNC_BLOCKED',
            conflicts: uncoveredConflicts,
            availableSlots: slotsForCoverageCheck.map((s) => ({
              id: s.id,
              salon: s.salon,
              dateStart: s.dateStart || s.date,
              dateEnd: s.dateEnd || s.dateStart || s.date,
              startTime: s.startTime,
              endTime: s.endTime,
            })),
          }
        );
      }

      for (const ed of emptyDiasToPrune) {
        const [remaining] = await conn.query(
          'SELECT id FROM informe_dias_detalle WHERE informe_id = ?',
          [ed.informeId]
        );
        if (remaining.length > 1) {
          await conn.query('DELETE FROM informe_dias_detalle WHERE id = ? AND informe_id = ?', [
            ed.diaId,
            ed.informeId,
          ]);
        } else {
          await conn.query(
            'UPDATE informes_eventos SET estado = "archivado", id_ocupacion = NULL WHERE id = ?',
            [ed.informeId]
          );
        }
      }
    }

    // APLICAR RESOLUCIONES DE INFORMES EN LA MISMA TRANSACCIÓN
    if (informeResolutions.length > 0) {
      await applyInformeResolutionsInternal(conn, baseId, informeResolutions, user);
    }

    if (hasExplicitMultiSlots && expanded.length > 0) {
      const incomingIds = expanded.map((s) => toStr(s?.id)).filter(Boolean);
      if (incomingIds.length > 0) {
        const placeholders = incomingIds.map(() => '?').join(',');
        await conn.query(
          `DELETE FROM eventos WHERE (id_grupo = ? OR id = ?) AND id NOT IN (${placeholders})`,
          [groupId, groupId, ...incomingIds]
        );
      }
    }

    if (!hasScheduleOrSalonFields) {
      const safeStatus = toStr(eventData?.status);
      if (safeStatus) {
        await conn.query(
          `UPDATE eventos SET estado = ? WHERE id = ? OR id_grupo = ? OR id LIKE CONCAT(?, '_%')`,
          [safeStatus, rawId, groupId, baseId]
        );
      }
    } else {
      for (const slot of expanded) {
        await upsertEventSlot(conn, slot);

        const slotId = toStr(slot?.id);
        if (slotId) {
          try {
            await conn.query(
              `
                INSERT INTO reserva_salones_fechas
                  (id, reserva_id, salon, fecha_inicio, fecha_fin, hora_inicio, hora_fin, is_principal)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                  salon = VALUES(salon),
                  fecha_inicio = VALUES(fecha_inicio),
                  fecha_fin = VALUES(fecha_fin),
                  hora_inicio = VALUES(hora_inicio),
                  hora_fin = VALUES(hora_fin),
                  is_principal = VALUES(is_principal)
              `,
              [
                slotId,
                baseId,
                toStr(slot?.salon) || '(sin salon)',
                asSafeDate(slot?.dateStart || slot?.date),
                asSafeDate(slot?.dateEnd || slot?.dateStart || slot?.date),
                asSafeTime(slot?.startTime),
                asSafeTime(slot?.endTime),
                slot?.isPrincipal ? 1 : 0,
              ]
            );
          } catch {
            // table may not exist in older schemas
          }
        }
      }
    }

    // SINCRONIZAR PAX EN COTIZACIÓN VINCULADA
    const totalPaxToSync =
      eventData?.pax !== null && eventData?.pax !== undefined && eventData?.pax !== ''
        ? Math.max(0, Number(eventData.pax))
        : null;
    if (totalPaxToSync !== null && totalPaxToSync > 0) {
      try {
        await conn.query(
          `UPDATE cotizaciones_evento SET personas = ? WHERE id_evento = ? OR id_evento = ? OR id_evento LIKE CONCAT(?, '_%')`,
          [totalPaxToSync, baseId, groupId, baseId]
        );
      } catch {
        // non-fatal sync
      }
    }

    // SINCRONIZAR NUM_PERSONAS EN MONTAJES DE INFORMES ACTIVOS (SIN TOCAR PLATILLOS)
    if (Array.isArray(dias) && dias.length > 0) {
      for (const d of dias) {
        let parsed = null;
        try {
          parsed =
            typeof d.descripcion_montaje === 'string'
              ? JSON.parse(d.descripcion_montaje)
              : d.descripcion_montaje || null;
        } catch {
          parsed = null;
        }
        if (!parsed || !Array.isArray(parsed.montajes) || parsed.montajes.length === 0) continue;

        const diaFecha = toIsoDate(d.fecha_evento);
        const diaSalon = (parsed.salon || parsed.montajes?.[0]?.salon || '').trim().toLowerCase();

        const slotForDay =
          expanded.find((s) => {
            const sStart = toIsoDate(s.dateStart || s.eventDateStart || s.date || '');
            const sEnd = toIsoDate(s.dateEnd || s.eventDateEnd || s.endDate || sStart);
            const sSalon = String(s.salon || '').trim().toLowerCase();
            const coversDate = diaFecha ? diaFecha >= sStart && diaFecha <= sEnd : true;
            const sameSalon = diaSalon ? diaSalon === sSalon : true;
            return coversDate && sameSalon;
          }) || expanded[0];

        if (slotForDay) {
          const targetPax = Number(slotForDay.pax ?? slotForDay.slotPax ?? totalPaxToSync ?? 0);
          if (targetPax > 0) {
            let changed = false;
            for (const m of parsed.montajes) {
              if (m.num_personas && Number(m.num_personas) !== targetPax) {
                m.num_personas = String(targetPax);
                changed = true;
              }
            }
            if (changed) {
              await conn.query(
                'UPDATE informe_dias_detalle SET descripcion_montaje = ? WHERE id = ?',
                [JSON.stringify(parsed), d.dia_id]
              );
            }
          }
        }
      }
    }

    await conn.commit();

    touchPosiblesVentasSeguimiento(rawId, baseId, { groupId });

    const savedEvent = expanded.find((s) => toStr(s?.id) === rawId) || expanded[0] || eventData;
    return {
      delegatedToQuote: false,
      savedEvent,
      expandedEvents: expanded,
      rawId,
      baseId,
      groupId,
    };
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

export async function deleteEvent(id, { deleteGroup: deleteGroupFlag = false } = {}) {
  const rawId = toStr(id);
  const baseId = stripSlotSuffix(rawId);

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const deleteGroup = Boolean(deleteGroupFlag) || rawId === baseId;
    if (deleteGroup) {
      await conn.query(
        `DELETE FROM eventos WHERE id = ? OR id_grupo = ? OR id LIKE CONCAT(?, '_%')`,
        [rawId, baseId, baseId]
      );
      await conn.query('DELETE FROM cotizaciones_evento WHERE id_evento = ?', [baseId]);
      await conn.query('DELETE FROM items_cotizacion_evento WHERE id_evento = ?', [baseId]);
      await conn.query(
        `DELETE FROM historial_evento WHERE clave_evento = ? OR clave_evento LIKE CONCAT(?, '_%')`,
        [baseId, baseId]
      );
      await conn.query(
        `DELETE FROM recordatorios_evento WHERE clave_evento = ? OR clave_evento LIKE CONCAT(?, '_%')`,
        [baseId, baseId]
      );
      await conn.query('DELETE FROM anticipos_evento WHERE id_evento = ?', [baseId]);
    } else {
      await conn.query('DELETE FROM eventos WHERE id = ?', [rawId]);
    }

    await conn.commit();
    return { id: rawId, baseId, deleteGroup };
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
