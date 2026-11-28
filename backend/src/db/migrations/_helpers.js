import pool from '../../config/db.js';

export const DB_NAME = process.env.DB_NAME || 'crm_jdl';

export const REQUIRED_TABLES = [
  'salones',
  'usuarios',
  'empresas',
  'encargados_empresa',
  'eventos',
  'cotizaciones_evento',
  'items_cotizacion_evento',
  'cotizacion_versiones_evento',
  'items_cotizacion_version_evento',
  'historial_evento',
  'recordatorios_evento',
  'anticipos_evento',
];

export function str(value) {
  if (value === null || value === undefined) return '';
  return String(value);
}

/**
 * Ejecuta una función con una conexión tomada del pool unificado (mysql2/promise)
 * y garantiza `conn.release()` al finalizar.
 */
export async function withConnection(fn) {
  const conn = await pool.getConnection();
  try {
    return await fn(conn);
  } finally {
    conn.release();
  }
}

/**
 * Devuelve un Set con los nombres en minúsculas de las columnas de `tableName`.
 */
export async function getTableColumns(conn, tableName) {
  const [cols] = await conn.query(
    `SELECT COLUMN_NAME AS column_name
     FROM information_schema.columns
     WHERE table_schema = ? AND table_name = ?`,
    [DB_NAME, tableName]
  );
  return new Set((cols || []).map((r) => String(r.column_name ?? r.COLUMN_NAME ?? '').toLowerCase()));
}

/**
 * Verifica si existe un índice específico en `tableName`.
 */
export async function hasIndex(conn, tableName, indexName) {
  const [rows] = await conn.query(
    `SELECT 1
     FROM information_schema.statistics
     WHERE table_schema = ? AND table_name = ? AND index_name = ?
     LIMIT 1`,
    [DB_NAME, tableName, indexName]
  );
  return Array.isArray(rows) && rows.length > 0;
}

/**
 * Crea un índice de forma segura compatible con MariaDB < 10.6 y MySQL.
 */
export async function createIndexSafe(conn, tableName, indexName, columnsSql) {
  try {
    await conn.query(`CREATE INDEX IF NOT EXISTS ${indexName} ON ${tableName} (${columnsSql})`);
  } catch {
    const exists = await hasIndex(conn, tableName, indexName);
    if (!exists) {
      await conn.query(`CREATE INDEX ${indexName} ON ${tableName} (${columnsSql})`);
    }
  }
}
