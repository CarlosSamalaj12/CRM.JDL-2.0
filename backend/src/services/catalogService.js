import pool from '../config/db.js';

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export function normalizeTipo(tipo) {
  if (!tipo) return 'entradas';
  const t = String(tipo).toLowerCase().trim();
  if (t === 'salsas' || t === 'salsa') return 'salsa';
  if (t === 'guarniciones' || t === 'guarnición' || t === 'guarnicion') return 'guarnición';
  if (t === 'proteínas' || t === 'proteinas' || t === 'proteina' || t === 'carne') return 'proteina';
  if (t === 'postres' || t === 'postre') return 'postre';
  if (t === 'bebidas' || t === 'bebida') return 'bebida';
  if (t === 'entradas' || t === 'entrada') return 'entradas';
  if (t === 'refacción' || t === 'refaccion' || t === 'refacciones') return 'refacción';
  if (t === 'boquita' || t === 'boquitas') return 'boquita';
  if (t === 'desayuno' || t === 'desayunos') return 'desayuno';
  if (t === 'tortilla_pan' || t === 'otros' || t === 'otro') return 'entradas';
  return 'entradas';
}

// --- INGREDIENTES ---
export async function createIngrediente({ nombre, tipo }) {
  if (!nombre || !nombre.trim()) {
    throw createHttpError(400, 'El nombre del ingrediente es requerido');
  }
  const nombreTrim = nombre.trim();
  const [existing] = await pool.query(
    'SELECT id FROM cat_ingredientes WHERE LOWER(nombre) = LOWER(?)',
    [nombreTrim]
  );
  if (existing.length > 0) {
    throw createHttpError(409, `Ya existe un ingrediente llamado "${nombreTrim}"`);
  }
  const [result] = await pool.query('INSERT INTO cat_ingredientes (nombre, tipo) VALUES (?, ?)', [
    nombreTrim,
    tipo,
  ]);
  return { id: result.insertId, nombre: nombreTrim, tipo };
}

export async function listIngredientes() {
  const [rows] = await pool.query('SELECT * FROM cat_ingredientes ORDER BY nombre ASC');
  return rows.map((r) => ({ ...r, tipo: normalizeTipo(r.tipo) }));
}

export async function updateIngrediente(id, { nombre, tipo }) {
  const fields = [];
  const params = [];
  if (nombre !== undefined) {
    const nombreTrim = String(nombre).trim();
    if (!nombreTrim) {
      throw createHttpError(400, 'El nombre del ingrediente no puede estar vacío');
    }
    const [existing] = await pool.query(
      'SELECT id FROM cat_ingredientes WHERE LOWER(nombre) = LOWER(?) AND id != ?',
      [nombreTrim, id]
    );
    if (existing.length > 0) {
      throw createHttpError(409, `Ya existe otro ingrediente llamado "${nombreTrim}"`);
    }
    fields.push('nombre = ?');
    params.push(nombreTrim);
  }
  if (tipo !== undefined) {
    fields.push('tipo = ?');
    params.push(tipo);
  }
  if (fields.length === 0) {
    throw createHttpError(400, 'Sin campos para actualizar');
  }
  params.push(id);
  await pool.query(`UPDATE cat_ingredientes SET ${fields.join(', ')} WHERE id = ?`, params);
  const [rows] = await pool.query('SELECT * FROM cat_ingredientes WHERE id = ?', [id]);
  return rows[0];
}

export async function deleteIngrediente(id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    // Eliminar tablas hijas que referencian ingrediente_id u opcion_id ANTES de cat_opciones_ingrediente (FK fk_menu_items_opcion)
    await conn.query('DELETE FROM informe_dia_menu_detalle WHERE ingrediente_id = ?', [id]);
    await conn.query('DELETE FROM menu_items WHERE ingrediente_id = ?', [id]);
    await conn.query('DELETE FROM platillo_componentes WHERE ingrediente_id = ?', [id]);
    await conn.query('DELETE FROM cat_opciones_ingrediente WHERE ingrediente_id = ?', [id]);
    await conn.query('DELETE FROM cat_ingredientes WHERE id = ?', [id]);
    await conn.commit();
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      // ignore rollback error
    }
    throw err;
  } finally {
    conn.release();
  }
}

export async function getIngredienteAsociaciones(id) {
  const [[platillos], [menus], [informes]] = await Promise.all([
    pool.query(
      `SELECT DISTINCT cp.id, cp.nombre_platillo
       FROM platillo_componentes pc
       JOIN cat_platillos cp ON cp.id = pc.platillo_id
       WHERE pc.ingrediente_id = ?`,
      [id]
    ),
    pool.query(
      `SELECT DISTINCT cm.id, cm.nombre_menu
       FROM menu_items mi
       JOIN cat_menus cm ON cm.id = mi.menu_id
       WHERE mi.ingrediente_id = ?`,
      [id]
    ),
    pool.query(
      `SELECT DISTINCT ie.id, ie.id_ocupacion
       FROM informe_dia_menu_detalle idmd
       JOIN informe_dias_detalle idd ON idd.id = idmd.dia_id
       JOIN informes_eventos ie ON ie.id = idd.informe_id
       WHERE idmd.ingrediente_id = ?`,
      [id]
    ),
  ]);
  return { platillos, menus, informes };
}

// --- OPCIONES DE INGREDIENTES ---
export async function createOpcionIngrediente({ ingrediente_id, nombre_opcion }) {
  if (!nombre_opcion || !nombre_opcion.trim()) {
    throw createHttpError(400, 'El nombre de la opción es requerido');
  }
  const nombreTrim = nombre_opcion.trim();
  const [existing] = await pool.query(
    'SELECT id FROM cat_opciones_ingrediente WHERE ingrediente_id = ? AND LOWER(nombre_opcion) = LOWER(?)',
    [ingrediente_id, nombreTrim]
  );
  if (existing.length > 0) {
    throw createHttpError(
      409,
      `Ya existe una opción llamada "${nombreTrim}" para este ingrediente`
    );
  }
  const [result] = await pool.query(
    'INSERT INTO cat_opciones_ingrediente (ingrediente_id, nombre_opcion) VALUES (?, ?)',
    [ingrediente_id, nombreTrim]
  );
  return { id: result.insertId, ingrediente_id, nombre_opcion: nombreTrim };
}

export async function listOpcionesIngrediente(ingredienteId) {
  let query = 'SELECT * FROM cat_opciones_ingrediente';
  const params = [];
  if (ingredienteId) {
    query += ' WHERE ingrediente_id = ?';
    params.push(ingredienteId);
  }
  const [rows] = await pool.query(query, params);
  return rows;
}

export async function updateOpcionIngrediente(id, { nombre_opcion }) {
  if (!nombre_opcion || !String(nombre_opcion).trim()) {
    throw createHttpError(400, 'nombre_opcion requerido');
  }
  const nombreTrim = String(nombre_opcion).trim();
  const [current] = await pool.query(
    'SELECT ingrediente_id FROM cat_opciones_ingrediente WHERE id = ?',
    [id]
  );
  if (current.length === 0) throw createHttpError(404, 'Opción no encontrada');
  const ingredienteId = current[0].ingrediente_id;

  const [existing] = await pool.query(
    'SELECT id FROM cat_opciones_ingrediente WHERE ingrediente_id = ? AND LOWER(nombre_opcion) = LOWER(?) AND id != ?',
    [ingredienteId, nombreTrim, id]
  );
  if (existing.length > 0) {
    throw createHttpError(
      409,
      `Ya existe otra opción llamada "${nombreTrim}" para este ingrediente`
    );
  }
  await pool.query('UPDATE cat_opciones_ingrediente SET nombre_opcion = ? WHERE id = ?', [
    nombreTrim,
    id,
  ]);
  const [rows] = await pool.query('SELECT * FROM cat_opciones_ingrediente WHERE id = ?', [id]);
  return rows[0];
}

export async function deleteOpcionIngrediente(id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[usage]] = await conn.query(
      'SELECT COUNT(*) AS total FROM informe_dia_menu_detalle WHERE opcion_id = ?',
      [id]
    );
    const totalEnInformes = Number(usage?.total || 0);
    if (totalEnInformes > 0) {
      throw createHttpError(
        409,
        `No se puede eliminar esta opción porque está siendo utilizada en ${totalEnInformes} registro(s) de informes.`
      );
    }
    await conn.query('UPDATE menu_items SET opcion_id = NULL WHERE opcion_id = ?', [id]);
    await conn.query('UPDATE platillo_componentes SET opcion_id = NULL WHERE opcion_id = ?', [id]);
    await conn.query('DELETE FROM cat_opciones_ingrediente WHERE id = ?', [id]);
    await conn.commit();
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      // ignore rollback error
    }
    throw err;
  } finally {
    conn.release();
  }
}

// --- MENÚS ---
export async function createMenu({ nombre_menu, descripcion, categoria_id }) {
  if (!nombre_menu || !nombre_menu.trim()) {
    throw createHttpError(400, 'El nombre del menú es requerido');
  }
  const nombreTrim = nombre_menu.trim();
  const [existing] = await pool.query(
    'SELECT id FROM cat_menus WHERE LOWER(nombre_menu) = LOWER(?)',
    [nombreTrim]
  );
  if (existing.length > 0) {
    throw createHttpError(409, `Ya existe un menú llamado "${nombreTrim}"`);
  }
  const [result] = await pool.query(
    'INSERT INTO cat_menus (nombre_menu, descripcion, categoria_id) VALUES (?, ?, ?)',
    [nombreTrim, descripcion, categoria_id || null]
  );
  const [rows] = await pool.query(
    'SELECT m.*, c.nombre AS categoria_nombre FROM cat_menus m LEFT JOIN cat_categorias_alimento c ON m.categoria_id = c.id WHERE m.id = ?',
    [result.insertId]
  );
  return rows[0];
}

export async function updateMenu(id, { nombre_menu, descripcion, categoria_id }) {
  const fields = [];
  const params = [];
  if (nombre_menu !== undefined) {
    const nombreTrim = String(nombre_menu).trim();
    if (!nombreTrim) throw createHttpError(400, 'El nombre del menú no puede estar vacío');
    const [existing] = await pool.query(
      'SELECT id FROM cat_menus WHERE LOWER(nombre_menu) = LOWER(?) AND id != ?',
      [nombreTrim, id]
    );
    if (existing.length > 0) {
      throw createHttpError(409, `Ya existe otro menú llamado "${nombreTrim}"`);
    }
    fields.push('nombre_menu = ?');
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
  if (fields.length === 0) throw createHttpError(400, 'Sin campos para actualizar');
  params.push(id);
  await pool.query(`UPDATE cat_menus SET ${fields.join(', ')} WHERE id = ?`, params);
  const [rows] = await pool.query(
    'SELECT m.*, c.nombre AS categoria_nombre FROM cat_menus m LEFT JOIN cat_categorias_alimento c ON m.categoria_id = c.id WHERE m.id = ?',
    [id]
  );
  return rows[0];
}

export async function listMenus() {
  const [rows] = await pool.query(
    'SELECT m.*, c.nombre AS categoria_nombre FROM cat_menus m LEFT JOIN cat_categorias_alimento c ON m.categoria_id = c.id ORDER BY m.nombre_menu ASC'
  );
  return rows;
}

export async function getMenuDetalle(id) {
  const [menuRows] = await pool.query('SELECT * FROM cat_menus WHERE id = ?', [id]);
  if (menuRows.length === 0) throw createHttpError(404, 'Menú no encontrado');

  const [items] = await pool.query(
    `SELECT mi.*, i.nombre AS ingrediente_nombre, i.tipo AS ingrediente_tipo,
            oi.nombre_opcion AS opcion_nombre
     FROM menu_items mi
     JOIN cat_ingredientes i ON mi.ingrediente_id = i.id
     LEFT JOIN cat_opciones_ingrediente oi ON mi.opcion_id = oi.id
     WHERE mi.menu_id = ?
     ORDER BY i.tipo, i.nombre`,
    [id]
  );

  const normalizedItems = items.map((item) => ({
    ...item,
    ingrediente_tipo: normalizeTipo(item.ingrediente_tipo),
  }));
  const agrupado = {};
  for (const item of normalizedItems) {
    const tipo = item.ingrediente_tipo;
    if (!agrupado[tipo]) agrupado[tipo] = [];
    agrupado[tipo].push(item);
  }

  const ids = [...new Set(items.map((i) => i.ingrediente_id))];
  let opciones = [];
  if (ids.length > 0) {
    [opciones] = await pool.query(
      `SELECT * FROM cat_opciones_ingrediente WHERE ingrediente_id IN (${ids.map(() => '?').join(',')}) ORDER BY nombre_opcion`,
      ids
    );
  }
  const opcionesPorIngrediente = {};
  for (const op of opciones) {
    if (!opcionesPorIngrediente[op.ingrediente_id]) opcionesPorIngrediente[op.ingrediente_id] = [];
    opcionesPorIngrediente[op.ingrediente_id].push(op);
  }

  let categoria_nombre = null;
  if (menuRows[0].categoria_id) {
    const [catRows] = await pool.query('SELECT nombre FROM cat_categorias_alimento WHERE id = ?', [
      menuRows[0].categoria_id,
    ]);
    if (catRows.length > 0) categoria_nombre = catRows[0].nombre;
  }

  return {
    menu: { ...menuRows[0], categoria_nombre },
    items_agrupados: agrupado,
    items: normalizedItems,
    opciones_por_ingrediente: opcionesPorIngrediente,
  };
}

// --- CATEGORÍAS DE ALIMENTO ---
export async function createCategoria({ nombre }) {
  if (!nombre || !nombre.trim()) {
    throw createHttpError(400, 'El nombre de la categoría es requerido');
  }
  const nombreTrim = nombre.trim();
  const [existing] = await pool.query(
    'SELECT id FROM cat_categorias_alimento WHERE LOWER(nombre) = LOWER(?)',
    [nombreTrim]
  );
  if (existing.length > 0) {
    throw createHttpError(409, `Ya existe una categoría llamada "${nombreTrim}"`);
  }
  const [result] = await pool.query('INSERT INTO cat_categorias_alimento (nombre) VALUES (?)', [
    nombreTrim,
  ]);
  return { id: result.insertId, nombre: nombreTrim };
}

export async function listCategorias() {
  const [rows] = await pool.query('SELECT * FROM cat_categorias_alimento ORDER BY nombre ASC');
  return rows;
}

export async function updateCategoria(id, { nombre, activo }) {
  const fields = [];
  const params = [];
  if (nombre !== undefined) {
    const nombreTrim = String(nombre).trim();
    if (!nombreTrim) throw createHttpError(400, 'El nombre de la categoría no puede estar vacío');
    const [existing] = await pool.query(
      'SELECT id FROM cat_categorias_alimento WHERE LOWER(nombre) = LOWER(?) AND id != ?',
      [nombreTrim, id]
    );
    if (existing.length > 0) {
      throw createHttpError(409, `Ya existe otra categoría llamada "${nombreTrim}"`);
    }
    fields.push('nombre = ?');
    params.push(nombreTrim);
  }
  if (activo !== undefined) {
    fields.push('activo = ?');
    params.push(activo);
  }
  if (fields.length === 0) throw createHttpError(400, 'Sin campos');
  params.push(id);
  await pool.query(`UPDATE cat_categorias_alimento SET ${fields.join(', ')} WHERE id = ?`, params);
  const [rows] = await pool.query('SELECT * FROM cat_categorias_alimento WHERE id = ?', [id]);
  return rows[0];
}

export async function deleteCategoria(id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('UPDATE cat_platillos SET categoria_id = NULL WHERE categoria_id = ?', [id]);
    await conn.query('DELETE FROM cat_categorias_alimento WHERE id = ?', [id]);
    await conn.commit();
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      // ignore rollback error
    }
    throw err;
  } finally {
    conn.release();
  }
}

// --- ITEMS DEL MENÚ ---
export async function createMenuItem({ menu_id, ingrediente_id, opcion_id, cantidad }) {
  const [result] = await pool.query(
    'INSERT INTO menu_items (menu_id, ingrediente_id, opcion_id, cantidad) VALUES (?, ?, ?, ?)',
    [menu_id, ingrediente_id, opcion_id || null, cantidad]
  );
  return { id: result.insertId, menu_id, ingrediente_id, opcion_id, cantidad };
}

export async function updateMenuItem(id, { opcion_id, cantidad }) {
  const fields = [];
  const params = [];
  if (opcion_id !== undefined) {
    fields.push('opcion_id = ?');
    params.push(opcion_id || null);
  }
  if (cantidad !== undefined) {
    fields.push('cantidad = ?');
    params.push(cantidad);
  }
  if (fields.length === 0) throw createHttpError(400, 'Sin campos para actualizar');
  params.push(id);
  await pool.query(`UPDATE menu_items SET ${fields.join(', ')} WHERE id = ?`, params);
  return { message: 'Item actualizado' };
}

export async function deleteMenuItem(id) {
  await pool.query('DELETE FROM menu_items WHERE id = ?', [id]);
  return { message: 'Item eliminado' };
}

export async function listMenuItems(menuId) {
  let query = `
    SELECT mi.*, i.nombre as ingrediente_nombre, oi.nombre_opcion as opcion_nombre, m.nombre_menu
    FROM menu_items mi
    JOIN cat_ingredientes i ON mi.ingrediente_id = i.id
    LEFT JOIN cat_opciones_ingrediente oi ON mi.opcion_id = oi.id
    JOIN cat_menus m ON mi.menu_id = m.id
  `;
  const params = [];
  if (menuId) {
    query += ' WHERE mi.menu_id = ?';
    params.push(menuId);
  }
  const [rows] = await pool.query(query, params);
  return rows;
}
