import pool from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';

const SALON_KV_KEYS = [
  'disabledSalones',
  'salonCapacities',
  'salonOccupancyEnabled',
  'salonConflictDisabled',
];

function str(value) {
  if (value === null || value === undefined) return '';
  return String(value);
}

function sortSalonesEs(list) {
  return [...list].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
}

async function readSalonMetadata(conn) {
  const [kvRows] = await conn.query(
    `SELECT clave, valor_json
     FROM app_state_kv
     WHERE clave IN ('disabledSalones','salonCapacities','salonOccupancyEnabled','salonConflictDisabled')`
  );

  const parseKv = (key, fallback) => {
    const row = (kvRows || []).find((r) => str(r.clave) === key);
    if (!row?.valor_json) return fallback;
    try {
      const parsed = JSON.parse(row.valor_json);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch {
      return fallback;
    }
  };

  const rawDisabled = parseKv('disabledSalones', []);
  const rawCapacities = parseKv('salonCapacities', {});
  const rawOccupancy = parseKv('salonOccupancyEnabled', []);
  const rawNoConflict = parseKv('salonConflictDisabled', []);

  return {
    disabledSalones: Array.isArray(rawDisabled) ? [...rawDisabled] : [],
    salonCapacities: rawCapacities && typeof rawCapacities === 'object' && !Array.isArray(rawCapacities)
      ? { ...rawCapacities }
      : {},
    salonOccupancyEnabled: Array.isArray(rawOccupancy) ? [...rawOccupancy] : [],
    salonConflictDisabled: Array.isArray(rawNoConflict) ? [...rawNoConflict] : [],
  };
}

async function writeSalonMetadata(conn, meta) {
  const entries = [
    ['disabledSalones', meta.disabledSalones],
    ['salonCapacities', meta.salonCapacities],
    ['salonOccupancyEnabled', meta.salonOccupancyEnabled],
    ['salonConflictDisabled', meta.salonConflictDisabled],
  ];
  for (const [clave, val] of entries) {
    await conn.query(
      `INSERT INTO app_state_kv (clave, valor_json) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
      [clave, JSON.stringify(val)]
    );
  }
}

export async function listSalones({ includeConfig = false } = {}) {
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query('SELECT nombre FROM salones ORDER BY id');
    const salones = (rows || []).map((r) => str(r.nombre).trim()).filter(Boolean);

    if (!includeConfig) {
      return { salones };
    }

    const meta = await readSalonMetadata(conn);
    return {
      salones,
      ...meta,
    };
  } finally {
    conn.release();
  }
}

export async function saveSalon({
  name,
  previousName = '',
  capacity,
  active = true,
  occupancyEnabled = false,
  conflictEnabled = true,
}) {
  const cleanName = str(name).trim();
  const cleanPrev = str(previousName).trim();

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query('SELECT id, nombre FROM salones ORDER BY id');
    const existingList = (existingRows || []).map((r) => str(r.nombre).trim()).filter(Boolean);

    const duplicate = existingList.find(
      (s) => s.toLowerCase() === cleanName.toLowerCase() && (!cleanPrev || s.toLowerCase() !== cleanPrev.toLowerCase())
    );
    if (duplicate) {
      await conn.rollback();
      throw new AppError(`Ya existe un salón llamado "${duplicate}".`, 409, 'SALON_DUPLICATE');
    }

    if (cleanPrev && cleanPrev !== cleanName) {
      await conn.query('UPDATE salones SET nombre = ? WHERE nombre = ?', [cleanName, cleanPrev]);
    } else if (!existingList.some((s) => s.toLowerCase() === cleanName.toLowerCase())) {
      await conn.query('INSERT INTO salones (nombre) VALUES (?)', [cleanName]);
    }

    const meta = await readSalonMetadata(conn);

    if (cleanPrev && cleanPrev !== cleanName) {
      delete meta.salonCapacities[cleanPrev];
      meta.disabledSalones = meta.disabledSalones.map((s) => (s === cleanPrev ? cleanName : s));
      meta.salonOccupancyEnabled = meta.salonOccupancyEnabled.map((s) => (s === cleanPrev ? cleanName : s));
      meta.salonConflictDisabled = meta.salonConflictDisabled.map((s) => (s === cleanPrev ? cleanName : s));
    }

    meta.salonCapacities[cleanName] = capacity;

    if (occupancyEnabled) {
      if (!meta.salonOccupancyEnabled.includes(cleanName)) meta.salonOccupancyEnabled.push(cleanName);
    } else {
      meta.salonOccupancyEnabled = meta.salonOccupancyEnabled.filter((s) => s !== cleanName);
    }

    if (conflictEnabled) {
      meta.salonConflictDisabled = meta.salonConflictDisabled.filter((s) => s !== cleanName);
    } else if (!meta.salonConflictDisabled.includes(cleanName)) {
      meta.salonConflictDisabled.push(cleanName);
    }

    if (active) {
      meta.disabledSalones = meta.disabledSalones.filter((s) => s !== cleanName);
    } else if (!meta.disabledSalones.includes(cleanName)) {
      meta.disabledSalones.push(cleanName);
    }

    await writeSalonMetadata(conn, meta);

    const [updatedRows] = await conn.query('SELECT nombre FROM salones ORDER BY nombre ASC');
    const salones = sortSalonesEs((updatedRows || []).map((r) => str(r.nombre).trim()).filter(Boolean));

    await conn.commit();

    return {
      ok: true,
      action: cleanPrev ? 'updated' : 'created',
      name: cleanName,
      previousName: cleanPrev || null,
      salones,
      ...meta,
    };
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      /* noop */
    }
    throw err;
  } finally {
    conn.release();
  }
}

export async function toggleSalonStatus(name, active) {
  const cleanName = str(name).trim();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [exists] = await conn.query('SELECT nombre FROM salones WHERE nombre = ? LIMIT 1', [cleanName]);
    if (!exists || exists.length === 0) {
      await conn.rollback();
      throw new AppError(`Salón "${cleanName}" no encontrado.`, 404, 'SALON_NOT_FOUND');
    }

    const meta = await readSalonMetadata(conn);
    if (active) {
      meta.disabledSalones = meta.disabledSalones.filter((s) => s !== cleanName);
    } else if (!meta.disabledSalones.includes(cleanName)) {
      meta.disabledSalones.push(cleanName);
    }

    await conn.query(
      `INSERT INTO app_state_kv (clave, valor_json) VALUES ('disabledSalones', ?)
       ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
      [JSON.stringify(meta.disabledSalones)]
    );

    await conn.commit();

    return {
      ok: true,
      name: cleanName,
      active: Boolean(active),
      disabledSalones: meta.disabledSalones,
    };
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      /* noop */
    }
    throw err;
  } finally {
    conn.release();
  }
}

export async function deleteSalon(name) {
  const cleanName = str(name).trim();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [usageRows] = await conn.query(
      'SELECT COUNT(*) AS cnt FROM eventos WHERE TRIM(LOWER(nombre_salon)) = TRIM(LOWER(?))',
      [cleanName]
    );
    const usageCount = Number(usageRows?.[0]?.cnt || 0);
    if (usageCount > 0) {
      await conn.rollback();
      const err = new AppError(
        `No se puede eliminar "${cleanName}" porque tiene ${usageCount} evento(s) registrados. Usa "Inhabilitar" para conservar la integridad histórica.`,
        409,
        'SALON_IN_USE',
        { inUse: true, usageCount }
      );
      err.inUse = true;
      err.usageCount = usageCount;
      throw err;
    }

    await conn.query('DELETE FROM salones WHERE nombre = ?', [cleanName]);

    const meta = await readSalonMetadata(conn);
    meta.disabledSalones = meta.disabledSalones.filter((s) => s !== cleanName);
    delete meta.salonCapacities[cleanName];
    meta.salonOccupancyEnabled = meta.salonOccupancyEnabled.filter((s) => s !== cleanName);
    meta.salonConflictDisabled = meta.salonConflictDisabled.filter((s) => s !== cleanName);

    await writeSalonMetadata(conn, meta);

    const [updatedRows] = await conn.query('SELECT nombre FROM salones ORDER BY nombre ASC');
    const salones = sortSalonesEs((updatedRows || []).map((r) => str(r.nombre).trim()).filter(Boolean));

    await conn.commit();

    return {
      ok: true,
      name: cleanName,
      salones,
      ...meta,
    };
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      /* noop */
    }
    throw err;
  } finally {
    conn.release();
  }
}

export { SALON_KV_KEYS };
