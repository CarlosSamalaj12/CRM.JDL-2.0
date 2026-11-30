import pool from '../config/db.js';

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export async function listEquipos() {
  const [rows] = await pool.query(
    `SELECT e.id, e.nombre, e.descripcion, e.creado_en,
      (SELECT COUNT(*) FROM usuarios u WHERE u.equipo_id = e.id) AS miembros
     FROM equipos_trabajo e
     ORDER BY e.nombre ASC`
  );
  return rows;
}

export async function createEquipo({ nombre, descripcion = null }) {
  const nombreTrim = String(nombre).trim();
  const [existing] = await pool.query(
    'SELECT id FROM equipos_trabajo WHERE LOWER(nombre) = LOWER(?)',
    [nombreTrim]
  );
  if (existing.length > 0) {
    throw createHttpError(409, `Ya existe un equipo llamado "${nombreTrim}"`);
  }
  const [result] = await pool.query(
    'INSERT INTO equipos_trabajo (nombre, descripcion) VALUES (?, ?)',
    [nombreTrim, descripcion?.trim() || null]
  );
  const [nuevo] = await pool.query('SELECT * FROM equipos_trabajo WHERE id = ?', [result.insertId]);
  return nuevo[0];
}

export async function updateEquipo(id, { nombre, descripcion }) {
  const updates = [];
  const values = [];

  if (nombre !== undefined) {
    const nombreTrim = String(nombre).trim();
    if (!nombreTrim) {
      throw createHttpError(400, 'El nombre del equipo no puede estar vacío');
    }
    const [existing] = await pool.query(
      'SELECT id FROM equipos_trabajo WHERE LOWER(nombre) = LOWER(?) AND id != ?',
      [nombreTrim, id]
    );
    if (existing.length > 0) {
      throw createHttpError(409, `Ya existe otro equipo llamado "${nombreTrim}"`);
    }
    updates.push('nombre = ?');
    values.push(nombreTrim);
  }

  if (descripcion !== undefined) {
    updates.push('descripcion = ?');
    values.push(descripcion?.trim() || null);
  }

  if (updates.length === 0) {
    throw createHttpError(400, 'Sin campos para actualizar');
  }

  values.push(id);
  const [result] = await pool.query(
    `UPDATE equipos_trabajo SET ${updates.join(', ')} WHERE id = ?`,
    values
  );
  if (result.affectedRows === 0) {
    throw createHttpError(404, 'Equipo no encontrado');
  }

  const [updated] = await pool.query('SELECT * FROM equipos_trabajo WHERE id = ?', [id]);
  return updated[0];
}

export async function deleteEquipo(id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('UPDATE usuarios SET equipo_id = NULL WHERE equipo_id = ?', [id]);
    const [result] = await conn.query('DELETE FROM equipos_trabajo WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      throw createHttpError(404, 'Equipo no encontrado');
    }
    await conn.commit();
    return { message: 'Equipo eliminado' };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
