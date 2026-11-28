import pool from '../config/db.js';
import { normalizeTipo } from './catalogService.js';

const TIPO_MAP = {
  carne: 'proteina',
  'guarnición': 'guarnicion',
};

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export async function createPlatillo({ nombre_platillo, descripcion, precio_base, categoria_id }) {
  if (!nombre_platillo || !nombre_platillo.trim()) {
    throw createHttpError(400, 'El nombre del platillo es requerido');
  }
  const nombreTrim = nombre_platillo.trim();
  const [existing] = await pool.query(
    'SELECT id FROM cat_platillos WHERE LOWER(nombre_platillo) = LOWER(?)',
    [nombreTrim]
  );
  if (existing.length > 0) {
    throw createHttpError(409, `Ya existe un platillo llamado "${nombreTrim}"`);
  }
  const [result] = await pool.query(
    'INSERT INTO cat_platillos (nombre_platillo, descripcion, categoria_id, precio_base) VALUES (?, ?, ?, ?)',
    [nombreTrim, descripcion, categoria_id || null, precio_base || 0]
  );
  const [rows] = await pool.query(
    'SELECT p.*, c.nombre AS categoria_nombre FROM cat_platillos p LEFT JOIN cat_categorias_alimento c ON p.categoria_id = c.id WHERE p.id = ?',
    [result.insertId]
  );
  return rows[0];
}

export async function listPlatillos() {
  const [rows] = await pool.query(
    'SELECT p.*, c.nombre AS categoria_nombre FROM cat_platillos p LEFT JOIN cat_categorias_alimento c ON p.categoria_id = c.id ORDER BY p.nombre_platillo ASC'
  );
  return rows;
}

export async function getPlatilloDetalle(id) {
  const [platilloRows] = await pool.query('SELECT * FROM cat_platillos WHERE id = ?', [id]);
  if (platilloRows.length === 0) throw createHttpError(404, 'Platillo no encontrado');
  const platillo = platilloRows[0];

  const [componentes] = await pool.query(
    `SELECT
       cp.id,
       cp.ingrediente_id,
       cp.opcion_id,
       cp.tipo_componente,
       cp.cantidad,
       cp.orden,
       i.nombre AS ingrediente_nombre,
       i.tipo AS ingrediente_tipo,
       oi.nombre_opcion AS opcion_nombre
     FROM platillo_componentes cp
     JOIN cat_ingredientes i ON cp.ingrediente_id = i.id
     LEFT JOIN cat_opciones_ingrediente oi ON cp.opcion_id = oi.id
     WHERE cp.platillo_id = ?
     ORDER BY cp.orden ASC, i.nombre ASC`,
    [id]
  );

  const normalizedComponentes = componentes.map((c) => ({
    ...c,
    ingrediente_tipo: normalizeTipo(c.ingrediente_tipo),
  }));
  const agrupado = {};
  for (const c of normalizedComponentes) {
    const tipo = c.tipo_componente;
    if (!agrupado[tipo]) agrupado[tipo] = [];
    agrupado[tipo].push(c);
  }

  const ingredienteIds = [...new Set(componentes.map((c) => c.ingrediente_id))];
  const opcionesPorIngrediente = {};
  if (ingredienteIds.length > 0) {
    const [opciones] = await pool.query(
      `SELECT * FROM cat_opciones_ingrediente WHERE ingrediente_id IN (${ingredienteIds.map(() => '?').join(',')}) ORDER BY nombre_opcion`,
      ingredienteIds
    );
    for (const op of opciones) {
      if (!opcionesPorIngrediente[op.ingrediente_id]) opcionesPorIngrediente[op.ingrediente_id] = [];
      opcionesPorIngrediente[op.ingrediente_id].push(op);
    }
  }

  return {
    ...platillo,
    componentes: normalizedComponentes,
    componentes_agrupados: agrupado,
    opciones_por_ingrediente: opcionesPorIngrediente,
  };
}

export async function getSugerenciasDisponibles() {
  const [[ingredientes], [opciones]] = await Promise.all([
    pool.query('SELECT * FROM cat_ingredientes ORDER BY tipo, nombre'),
    pool.query('SELECT * FROM cat_opciones_ingrediente ORDER BY nombre_opcion'),
  ]);

  const agrupado = {};
  for (const ing of ingredientes) {
    const normTipo = normalizeTipo(ing.tipo);
    const tipoNorm = TIPO_MAP[normTipo] || normTipo;
    if (!agrupado[tipoNorm]) agrupado[tipoNorm] = [];
    agrupado[tipoNorm].push({ ...ing, tipo: tipoNorm });
  }

  const opcionesPorIngrediente = {};
  for (const op of opciones) {
    if (!opcionesPorIngrediente[op.ingrediente_id]) opcionesPorIngrediente[op.ingrediente_id] = [];
    opcionesPorIngrediente[op.ingrediente_id].push(op);
  }

  return {
    ingredientes_agrupados: agrupado,
    opciones_por_ingrediente: opcionesPorIngrediente,
  };
}

export async function updatePlatillo(id, { nombre_platillo, descripcion, categoria_id, precio_base }) {
  const fields = [];
  const params = [];
  if (nombre_platillo !== undefined) {
    const nombreTrim = String(nombre_platillo).trim();
    if (!nombreTrim) throw createHttpError(400, 'El nombre del platillo no puede estar vacío');
    const [existing] = await pool.query(
      'SELECT id FROM cat_platillos WHERE LOWER(nombre_platillo) = LOWER(?) AND id != ?',
      [nombreTrim, id]
    );
    if (existing.length > 0) {
      throw createHttpError(409, `Ya existe otro platillo llamado "${nombreTrim}"`);
    }
    fields.push('nombre_platillo = ?');
    params.push(nombreTrim);
  }
  if (descripcion !== undefined) {
    fields.push('descripcion = ?');
    params.push(descripcion);
  }
  if (categoria_id !== undefined) {
    fields.push('categoria_id = ?');
    params.push(categoria_id || null);
  }
  if (precio_base !== undefined) {
    fields.push('precio_base = ?');
    params.push(precio_base);
  }
  if (fields.length === 0) throw createHttpError(400, 'Sin campos para actualizar');

  params.push(id);
  await pool.query(`UPDATE cat_platillos SET ${fields.join(', ')} WHERE id = ?`, params);
  const [rows] = await pool.query(
    'SELECT p.*, c.nombre AS categoria_nombre FROM cat_platillos p LEFT JOIN cat_categorias_alimento c ON p.categoria_id = c.id WHERE p.id = ?',
    [id]
  );
  return rows[0];
}

export async function deletePlatillo(id) {
  await pool.query('DELETE FROM cat_platillos WHERE id = ?', [id]);
}

export async function addComponente(
  platilloId,
  { ingrediente_id, opcion_id, tipo_componente, cantidad, orden }
) {
  const [result] = await pool.query(
    `INSERT INTO platillo_componentes
       (platillo_id, ingrediente_id, opcion_id, tipo_componente, cantidad, orden)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [platilloId, ingrediente_id, opcion_id || null, tipo_componente, cantidad || 1, orden || 0]
  );
  return { id: result.insertId };
}

export async function removeComponente(compId) {
  await pool.query('DELETE FROM platillo_componentes WHERE id = ?', [compId]);
}

export async function updateComponente(compId, { opcion_id, cantidad, orden }) {
  const updates = [];
  const params = [];
  if (opcion_id !== undefined) {
    updates.push('opcion_id = ?');
    params.push(opcion_id || null);
  }
  if (cantidad !== undefined) {
    updates.push('cantidad = ?');
    params.push(cantidad);
  }
  if (orden !== undefined) {
    updates.push('orden = ?');
    params.push(orden);
  }
  if (updates.length === 0) throw createHttpError(400, 'Sin cambios');
  params.push(compId);
  await pool.query(`UPDATE platillo_componentes SET ${updates.join(', ')} WHERE id = ?`, params);
  return { message: 'ok' };
}
