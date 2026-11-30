import pool from '../config/db.js';

const ALLOWED_TABLES = new Set([
  'config_equipo',
  'config_tipo_silla',
  'config_tipo_mesa',
  'config_forma_pago',
]);

function assertAllowedTable(table) {
  if (!ALLOWED_TABLES.has(table)) {
    const err = new Error('Catálogo de configuración no permitido');
    err.status = 400;
    throw err;
  }
}

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export async function listCatalogItems(table) {
  assertAllowedTable(table);
  const [rows] = await pool.query(`SELECT * FROM ${table} ORDER BY nombre ASC`);
  return rows;
}

export async function createCatalogItem(table, nombre) {
  assertAllowedTable(table);
  const nombreTrim = String(nombre).trim();
  const [existing] = await pool.query(
    `SELECT id FROM ${table} WHERE LOWER(nombre) = LOWER(?)`,
    [nombreTrim]
  );
  if (existing.length > 0) {
    throw createHttpError(409, `Ya existe un registro con el nombre "${nombreTrim}"`);
  }
  const [result] = await pool.query(`INSERT INTO ${table} (nombre) VALUES (?)`, [nombreTrim]);
  return { id: result.insertId, nombre: nombreTrim, activo: 1 };
}

export async function updateCatalogItem(table, id, { nombre, activo }) {
  assertAllowedTable(table);
  if (nombre !== undefined) {
    const nombreTrim = String(nombre).trim();
    if (!nombreTrim) {
      throw createHttpError(400, 'El nombre no puede estar vacío');
    }
    const [existing] = await pool.query(
      `SELECT id FROM ${table} WHERE LOWER(nombre) = LOWER(?) AND id != ?`,
      [nombreTrim, id]
    );
    if (existing.length > 0) {
      throw createHttpError(409, `Ya existe otro registro con el nombre "${nombreTrim}"`);
    }
    await pool.query(`UPDATE ${table} SET nombre = ? WHERE id = ?`, [nombreTrim, id]);
  }
  if (activo !== undefined) {
    await pool.query(`UPDATE ${table} SET activo = ? WHERE id = ?`, [activo, id]);
  }
  return { message: 'Actualizado' };
}

export async function deleteCatalogItem(table, id) {
  assertAllowedTable(table);
  await pool.query(`DELETE FROM ${table} WHERE id = ?`, [id]);
  return { message: 'Eliminado' };
}
