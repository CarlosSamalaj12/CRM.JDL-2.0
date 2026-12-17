import pool from '../../config/db.js';

export const HARD_BLOCK_STATUSES = ['Confirmado', 'Pre reserva'];
export const BLOCKING_STATUSES = ['Confirmado', 'Pre reserva', 'Mantenimiento'];
export const INTER_EVENT_BUFFER_MINUTES = 60;
export const NON_CONFLICTING_DRAFT_STATUSES = new Set([
  'Cancelado',
  'Perdido',
  'Mantenimiento Realizado',
  'Realizado',
]);

export const TIENE_INFORME_DIA_SQL = `
  CASE
    WHEN EXISTS (
      SELECT 1
      FROM informe_dias_detalle dd
      WHERE dd.informe_id = (
        SELECT MAX(ie.id)
        FROM informes_eventos ie
        WHERE (
            ie.id_ocupacion = e.Idocupacion
            OR SUBSTRING_INDEX(ie.id_ocupacion, '_s', 1) = SUBSTRING_INDEX(e.Idocupacion, '_s', 1)
            OR ie.id_ocupacion LIKE CONCAT(SUBSTRING_INDEX(e.Idocupacion, '_s', 1), '_%')
          )
          AND ie.deleted_at IS NULL
          AND (ie.estado IS NULL OR ie.estado = 'activo')
      )
      AND (
        DATE(dd.fecha_evento) = DATE(e.FechaEvento)
        OR NOT EXISTS (
          SELECT 1 FROM tbl_seguimientocotizaciones t2
          WHERE SUBSTRING_INDEX(t2.Idocupacion, '_s', 1) = SUBSTRING_INDEX(e.Idocupacion, '_s', 1)
            AND (
              DATE(t2.FechaEvento) != DATE(e.FechaEvento)
              OR LOWER(TRIM(COALESCE(t2.Salon, ''))) != LOWER(TRIM(COALESCE(e.Salon, '')))
            )
        )
      )
      AND (
        e.Salon IS NULL
        OR TRIM(e.Salon) = ''
        OR dd.descripcion_montaje IS NULL
        OR TRIM(dd.descripcion_montaje) = ''
        OR NOT JSON_VALID(dd.descripcion_montaje)
        OR (
          NULLIF(TRIM(COALESCE(JSON_VALUE(dd.descripcion_montaje, '$.salon'), '')), '') IS NULL
          AND NULLIF(TRIM(COALESCE(JSON_VALUE(dd.descripcion_montaje, '$.montajes[0].salon'), '')), '') IS NULL
          AND LOCATE('"salon"', dd.descripcion_montaje) = 0
        )
        OR LOWER(TRIM(COALESCE(JSON_VALUE(dd.descripcion_montaje, '$.salon'), ''))) = LOWER(TRIM(e.Salon))
        OR LOWER(TRIM(COALESCE(JSON_VALUE(dd.descripcion_montaje, '$.montajes[0].salon'), ''))) = LOWER(TRIM(e.Salon))
        OR LOWER(TRIM(COALESCE(JSON_VALUE(dd.descripcion_montaje, '$.montajes[1].salon'), ''))) = LOWER(TRIM(e.Salon))
        OR LOWER(TRIM(COALESCE(JSON_VALUE(dd.descripcion_montaje, '$.montajes[2].salon'), ''))) = LOWER(TRIM(e.Salon))
        OR LOCATE(
          CONCAT('"', LOWER(TRIM(e.Salon)), '"'),
          LOWER(COALESCE(JSON_EXTRACT(dd.descripcion_montaje, '$.montajes[*].salon'), ''))
        ) > 0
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

export const EVENTO_USER_JOIN = `
  LEFT JOIN eventos ev ON e.Idocupacion = ev.id
  LEFT JOIN usuarios u ON ev.id_usuario = u.id
`;

export function buildMealCountSubquery(conditionSql, alias) {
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

export function createHttpError(status, message, extra = null) {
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

export function normalizeSalonName(name) {
  return String(name || '').trim().toLowerCase();
}

export function formatDisplayDate(isoDate) {
  const iso = toIsoDate(isoDate);
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return d && m && y ? `${d}/${m}/${y}` : iso;
}

export function resolveSlotDateRange(slot) {
  if (!slot || typeof slot !== 'object') return { start: '', end: '' };

  const hasExplicitRange = Boolean(toIsoDate(slot.dateStart));
  const singleDate = toIsoDate(slot.date || slot.fecha_evento);

  // Filas diarias ya expandidas (POST/PUT /api/events): representan UN solo día (`date`),
  // aunque conserven `endDate` / `eventDateEnd` como metadatos del rango global de la reserva.
  const isExpandedDailyRow =
    Boolean(singleDate) &&
    !hasExplicitRange &&
    (slot._isExpandedDay === true ||
      Boolean(slot.eventDateStart) ||
      Boolean(slot.eventDateEnd) ||
      Boolean(slot.groupId) ||
      Boolean(slot.id));

  if (isExpandedDailyRow) {
    return { start: singleDate, end: singleDate };
  }

  const rawStart = toIsoDate(slot.dateStart || slot.date || slot.fecha_evento || slot.eventDateStart);
  const rawEnd = toIsoDate(slot.dateEnd || slot.endDate || slot.eventDateEnd || rawStart);

  if (!rawStart && !rawEnd) return { start: '', end: '' };
  if (!rawStart) return { start: rawEnd, end: rawEnd };
  if (!rawEnd) return { start: rawStart, end: rawStart };
  return rawStart <= rawEnd ? { start: rawStart, end: rawEnd } : { start: rawEnd, end: rawStart };
}

export function clockRangesOverlap(aStart, aEnd, bStart, bEnd) {
  const aS = clockToMinutes(aStart);
  const aE = clockToMinutes(aEnd);
  const bS = clockToMinutes(bStart);
  const bE = clockToMinutes(bEnd);
  if (aS === null || aE === null || bS === null || bE === null) return false;
  return aS < bE && aE > bS;
}

export function clockRangesOverlapWithBuffer(
  aStart,
  aEnd,
  bStart,
  bEnd,
  bufferMinutes = INTER_EVENT_BUFFER_MINUTES
) {
  const aS = clockToMinutes(aStart);
  const aE = clockToMinutes(aEnd);
  const bS = clockToMinutes(bStart);
  const bE = clockToMinutes(bEnd);
  if (aS === null || aE === null || bS === null || bE === null) return false;
  const buf = Math.max(0, Number(bufferMinutes) || 0);
  return aS < bE + buf && aE + buf > bS;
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
  const target = normalizeSalonName(salonName);
  if (!target) return false;
  return disabledList.some((s) => normalizeSalonName(s) === target);
}

// SINCRONIZAR ÚLTIMO CONTACTO EN POSIBLES VENTAS VINCULADAS
export async function touchPosiblesVentasSeguimiento(rawId, baseId, { groupId = null, blocking = false } = {}) {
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

export async function readNoConflictSalons(connOrPool) {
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
