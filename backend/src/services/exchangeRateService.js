import pool from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';

export const DEFAULT_EXCHANGE_RATE = 7.75;

function str(value) {
  if (value === null || value === undefined) return '';
  return String(value);
}

export function toIsoDate(value) {
  if (!value) return '';
  if (typeof value === 'string') {
    const clean = value.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(clean)) return clean.slice(0, 10);
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Resuelve la tasa vigente para `targetDate` a partir de un historial ordenado ascendentemente por fechaVigencia.
 */
export function resolveRateFromHistory(historyAsc, targetDate) {
  if (!Array.isArray(historyAsc) || historyAsc.length === 0) {
    return { rate: DEFAULT_EXCHANGE_RATE, effectiveDate: null, notas: 'Tasa por defecto' };
  }
  const target = str(targetDate).trim().slice(0, 10);
  let matched = historyAsc[0];
  if (target) {
    for (const item of historyAsc) {
      if (item.fechaVigencia <= target) {
        matched = item;
      } else {
        break;
      }
    }
  }
  return {
    rate: Number(matched.tasa),
    effectiveDate: matched.fechaVigencia || null,
    notas: str(matched.notas || ''),
  };
}

async function syncCurrentRateToKv(conn) {
  const [rows] = await conn.query(
    'SELECT id, fecha_vigencia, tasa, notas FROM tipo_cambio_historial ORDER BY fecha_vigencia ASC, creado_en ASC'
  );
  const historyAsc = (rows || []).map((r) => ({
    id: str(r.id),
    fechaVigencia: toIsoDate(r.fecha_vigencia) || str(r.fecha_vigencia).slice(0, 10),
    tasa: Number(r.tasa),
    notas: str(r.notas || ''),
  }));
  const todayStr = new Date().toISOString().slice(0, 10);
  const resolved = resolveRateFromHistory(historyAsc, todayStr);

  await conn.query(
    `INSERT INTO app_state_kv (clave, valor_json) VALUES ('exchangeRate', ?)
     ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
    [JSON.stringify(resolved.rate)]
  );
  return resolved;
}

export async function getExchangeRateOverview() {
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query(
      'SELECT id, fecha_vigencia, tasa, notas, creado_en FROM tipo_cambio_historial ORDER BY fecha_vigencia DESC, creado_en DESC'
    );
    const history = (rows || []).map((r) => ({
      id: str(r.id),
      fechaVigencia: toIsoDate(r.fecha_vigencia) || str(r.fecha_vigencia).slice(0, 10),
      tasa: Number(r.tasa),
      notas: str(r.notas || ''),
      creadoEn: str(r.creado_en || ''),
    }));

    const todayStr = new Date().toISOString().slice(0, 10);
    const sortedAsc = [...history].sort((a, b) => a.fechaVigencia.localeCompare(b.fechaVigencia));
    const resolved = resolveRateFromHistory(sortedAsc, todayStr);

    return {
      ok: true,
      currentRate: resolved.rate,
      exchangeRate: resolved.rate,
      effectiveDate: resolved.effectiveDate,
      history,
    };
  } finally {
    conn.release();
  }
}

export async function resolveExchangeRateAtDate(targetDate) {
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query(
      'SELECT id, fecha_vigencia, tasa, notas FROM tipo_cambio_historial ORDER BY fecha_vigencia ASC, creado_en ASC'
    );
    const historyAsc = (rows || []).map((r) => ({
      id: str(r.id),
      fechaVigencia: toIsoDate(r.fecha_vigencia) || str(r.fecha_vigencia).slice(0, 10),
      tasa: Number(r.tasa),
      notas: str(r.notas || ''),
    }));
    const resolved = resolveRateFromHistory(historyAsc, targetDate);

    return {
      ok: true,
      ...(targetDate ? { date: targetDate } : {}),
      rate: resolved.rate,
      effectiveDate: resolved.effectiveDate,
      notas: resolved.notas,
    };
  } finally {
    conn.release();
  }
}

export async function addHistoryEntry({ fechaVigencia, tasa, notas = '' }) {
  const id = 'tch_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      'INSERT INTO tipo_cambio_historial (id, fecha_vigencia, tasa, notas) VALUES (?, ?, ?, ?)',
      [id, fechaVigencia, tasa, str(notas)]
    );
    await syncCurrentRateToKv(conn);
    await conn.commit();

    return {
      ok: true,
      message: 'Registro histórico guardado correctamente.',
      entry: { id, fechaVigencia, tasa, notas: str(notas) },
    };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

export async function updateHistoryEntry(id, { fechaVigencia, tasa, notas = '' }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.query(
      'UPDATE tipo_cambio_historial SET fecha_vigencia = ?, tasa = ?, notas = ? WHERE id = ?',
      [fechaVigencia, tasa, str(notas), id]
    );
    if (!result || result.affectedRows === 0) {
      await conn.rollback();
      throw new AppError('Registro histórico no encontrado.', 404, 'EXCHANGE_RATE_NOT_FOUND');
    }
    await syncCurrentRateToKv(conn);
    await conn.commit();

    return { ok: true, message: 'Registro histórico actualizado correctamente.' };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

export async function deleteHistoryEntry(id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [countRows] = await conn.query('SELECT COUNT(*) AS total FROM tipo_cambio_historial');
    if (Number(countRows?.[0]?.total || 0) <= 1) {
      await conn.rollback();
      throw new AppError('No se puede eliminar el único registro histórico del sistema.', 400, 'EXCHANGE_RATE_LAST_ENTRY');
    }

    const [result] = await conn.query('DELETE FROM tipo_cambio_historial WHERE id = ?', [id]);
    if (!result || result.affectedRows === 0) {
      await conn.rollback();
      throw new AppError('Registro histórico no encontrado.', 404, 'EXCHANGE_RATE_NOT_FOUND');
    }

    await syncCurrentRateToKv(conn);
    await conn.commit();

    return { ok: true, message: 'Registro histórico eliminado correctamente.' };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

export async function saveQuickExchangeRate(rate) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const id = 'tch_' + Date.now();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      `INSERT INTO tipo_cambio_historial (id, fecha_vigencia, tasa, notas)
       VALUES (?, ?, ?, 'Actualización rápida desde configuración')`,
      [id, todayStr, rate]
    );
    await conn.query(
      `INSERT INTO app_state_kv (clave, valor_json) VALUES ('exchangeRate', ?)
       ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
      [JSON.stringify(rate)]
    );
    await conn.commit();

    return { ok: true, exchangeRate: rate, message: 'Tipo de cambio guardado correctamente.' };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}
