import pool from '../config/db.js';

export async function listImagenes(informeId) {
  const [rows] = await pool.query(
    'SELECT * FROM informe_imagenes WHERE informe_id = ? ORDER BY created_at ASC',
    [informeId]
  );
  return rows;
}

export async function createImagen(informeId, { url, descripcion = null, dia_id = null }) {
  const [result] = await pool.query(
    'INSERT INTO informe_imagenes (informe_id, dia_id, url, descripcion) VALUES (?, ?, ?, ?)',
    [informeId, dia_id || null, url, descripcion || null]
  );
  const [newImg] = await pool.query('SELECT * FROM informe_imagenes WHERE id = ?', [result.insertId]);
  return newImg[0];
}

export async function uploadImagenFromBuffer(informeId, file, { descripcion = null, dia_id = null }) {
  const base64 = file.buffer.toString('base64');
  const mimeType = file.mimetype || 'image/jpeg';
  const dataUrl = `data:${mimeType};base64,${base64}`;

  const [result] = await pool.query(
    'INSERT INTO informe_imagenes (informe_id, dia_id, url, descripcion) VALUES (?, ?, ?, ?)',
    [informeId, dia_id || null, dataUrl, descripcion || null]
  );
  const [newImg] = await pool.query('SELECT * FROM informe_imagenes WHERE id = ?', [result.insertId]);
  return newImg[0];
}

export async function updateImagen(imgId, { descripcion = null }) {
  const normalizedDesc = descripcion || null;
  await pool.query(
    'UPDATE informe_imagenes SET descripcion = ? WHERE id = ?',
    [normalizedDesc, imgId]
  );
  const [updated] = await pool.query('SELECT * FROM informe_imagenes WHERE id = ?', [imgId]);
  return updated[0] || { id: imgId, descripcion: normalizedDesc };
}

export async function deleteImagen(imgId) {
  await pool.query('DELETE FROM informe_imagenes WHERE id = ?', [imgId]);
  return { message: 'Imagen eliminada' };
}
