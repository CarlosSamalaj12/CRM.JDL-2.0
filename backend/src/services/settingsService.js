import pool from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';
import { ALLOWED_SETTINGS_KEYS } from '../validators/settingsValidators.js';

export const DEFAULT_TIP_CONFIG = {
  defaultPercent: 10,
  enabled: true,
  note: 'Propina sugerida para el personal de servicio',
};

export function parseMaintenancePayload(rawVal, body = {}, query = {}, nowMs = Date.now()) {
  let isEnabled;
  let startsAt = null;
  let durationSec = 30;

  if (typeof rawVal === 'object' && rawVal !== null) {
    isEnabled = rawVal.enabled === true || rawVal.active === true || rawVal.value === true;
    const immediate = rawVal.immediate === true;
    durationSec = Math.max(0, Number(rawVal.duration ?? 30) || 0);
    if (isEnabled) {
      startsAt = immediate ? nowMs : nowMs + durationSec * 1000;
    }
  } else {
    isEnabled = rawVal === true || rawVal === 'true';
    if (isEnabled) {
      const immediate = body?.immediate === true || query?.immediate === 'true';
      startsAt = immediate ? nowMs : nowMs + 30000;
    }
  }

  return { isEnabled, startsAt, durationSec };
}

export async function getTipConfig() {
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query(
      "SELECT valor_json FROM app_state_kv WHERE clave = 'tipConfig' LIMIT 1"
    );
    let config = { ...DEFAULT_TIP_CONFIG };
    if (rows.length > 0 && rows[0].valor_json) {
      try {
        const parsed = JSON.parse(rows[0].valor_json);
        if (parsed && typeof parsed === 'object') {
          config = { ...config, ...parsed };
        }
      } catch {
        /* mantener defaults si el JSON almacenado es inválido */
      }
    }
    return { ok: true, config };
  } finally {
    conn.release();
  }
}

export async function saveTipConfig({ defaultPercent, enabled, note }) {
  const config = { defaultPercent, enabled, note };
  const conn = await pool.getConnection();
  try {
    await conn.query(
      `INSERT INTO app_state_kv (clave, valor_json)
       VALUES ('tipConfig', ?)
       ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
      [JSON.stringify(config)]
    );
    return {
      ok: true,
      config,
      message: 'Configuración de propinas guardada correctamente.',
    };
  } finally {
    conn.release();
  }
}

export async function getSetting(key) {
  if (!ALLOWED_SETTINGS_KEYS.has(key)) {
    throw new AppError(`Clave de configuración '${key}' no permitida.`, 400, 'INVALID_SETTING_KEY');
  }
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query(
      'SELECT valor_json FROM app_state_kv WHERE clave = ? LIMIT 1',
      [key]
    );
    let value = null;
    if (rows.length > 0 && rows[0].valor_json) {
      try {
        value = JSON.parse(rows[0].valor_json);
      } catch {
        value = rows[0].valor_json;
      }
    }
    return { ok: true, key, value };
  } finally {
    conn.release();
  }
}

export async function saveSetting(key, body = {}, query = {}) {
  if (!ALLOWED_SETTINGS_KEYS.has(key)) {
    throw new AppError(`Clave de configuración '${key}' no permitida.`, 400, 'INVALID_SETTING_KEY');
  }

  const rawVal = body?.value !== undefined ? body.value : body;

  if (key === 'maintenanceMode') {
    const { isEnabled, startsAt, durationSec } = parseMaintenancePayload(rawVal, body, query);
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query(
        `INSERT INTO app_state_kv (clave, valor_json)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
        [key, JSON.stringify(isEnabled)]
      );
      await conn.query(
        `INSERT INTO app_state_kv (clave, valor_json)
         VALUES ('maintenanceStartsAt', ?)
         ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
        [JSON.stringify(startsAt)]
      );
      await conn.commit();

      return {
        ok: true,
        key,
        value: isEnabled,
        startsAt,
        duration: durationSec,
        message: 'Configuración guardada correctamente.',
      };
    } catch (err) {
      try { await conn.rollback(); } catch { /* noop */ }
      throw err;
    } finally {
      conn.release();
    }
  }

  let serialized;
  if (key === 'exchangeRate') {
    const num = Number(rawVal);
    if (!Number.isFinite(num) || num <= 0) {
      throw new AppError('Tipo de cambio inválido. Debe ser un número mayor a 0.', 400, 'INVALID_EXCHANGE_RATE');
    }
    serialized = JSON.stringify(num);
  } else if (key === 'appointmentReminderOffset' || key === 'pastEventEditGraceDays') {
    const num = Number(rawVal);
    serialized = JSON.stringify(Number.isFinite(num) ? num : 0);
  } else {
    serialized = JSON.stringify(rawVal);
  }

  const conn = await pool.getConnection();
  try {
    await conn.query(
      `INSERT INTO app_state_kv (clave, valor_json)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
      [key, serialized]
    );

    return {
      ok: true,
      key,
      value: JSON.parse(serialized),
      message: 'Configuración guardada correctamente.',
    };
  } finally {
    conn.release();
  }
}
