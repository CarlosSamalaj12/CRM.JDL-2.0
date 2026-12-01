import pool from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';

function str(value) {
  if (value === null || value === undefined) return '';
  return String(value);
}

export function formatQuoteCode(num) {
  const n = Math.max(1, Number(num || 1));
  return `COT-${String(Math.floor(n)).padStart(3, '0')}`;
}

export async function reserveNextDocCode(scope = 'COT') {
  const key = str(scope).trim() || 'COT';
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      `INSERT INTO doc_sequence (scope, last_value) VALUES (?, 0)
       ON DUPLICATE KEY UPDATE scope = VALUES(scope)`,
      [key]
    );
    await conn.query(
      'UPDATE doc_sequence SET last_value = last_value + 1 WHERE scope = ?',
      [key]
    );
    const [rows] = await conn.query(
      'SELECT last_value FROM doc_sequence WHERE scope = ? LIMIT 1',
      [key]
    );
    await conn.commit();
    return formatQuoteCode(Number(rows?.[0]?.last_value || 1));
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

// ─── CATEGORÍAS Y SUBCATEGORÍAS ───

export async function listCategorias() {
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query('SELECT id, nombre, activo FROM categorias_servicio ORDER BY id');
    return (rows || []).map((r) => ({
      id: Number(r.id),
      nombre: str(r.nombre).trim(),
      activo: Number(r.activo) !== 0,
    }));
  } finally {
    conn.release();
  }
}

export async function listSubcategorias(categoriaId = null) {
  const conn = await pool.getConnection();
  try {
    const [rows] = categoriaId
      ? await conn.query(
          'SELECT id, id_categoria, nombre, activo FROM subcategorias_servicio WHERE id_categoria = ? ORDER BY id',
          [Number(categoriaId)]
        )
      : await conn.query(
          'SELECT id, id_categoria, nombre, activo FROM subcategorias_servicio ORDER BY id_categoria, id'
        );
    return (rows || []).map((r) => ({
      id: Number(r.id),
      id_categoria: Number(r.id_categoria),
      nombre: str(r.nombre).trim(),
      activo: Number(r.activo) !== 0,
    }));
  } finally {
    conn.release();
  }
}

export async function listCategoriasFull() {
  const [cats, subs] = await Promise.all([listCategorias(), listSubcategorias()]);
  const subMap = {};
  for (const sub of subs) {
    const catId = String(sub.id_categoria);
    if (!subMap[catId]) subMap[catId] = [];
    subMap[catId].push({ id: String(sub.id), name: sub.nombre });
  }
  return cats.map((c) => ({
    id: String(c.id),
    name: c.nombre,
    subcategories: subMap[String(c.id)] || [],
  }));
}

export async function createCategoria(nombre) {
  const cleanName = str(nombre).trim() || 'Sin nombre';
  const conn = await pool.getConnection();
  try {
    const [result] = await conn.query('INSERT INTO categorias_servicio (nombre) VALUES (?)', [cleanName]);
    return { id: Number(result.insertId), nombre: cleanName, activo: true };
  } finally {
    conn.release();
  }
}

export async function updateCategoria(id, nombre) {
  const cleanName = str(nombre).trim() || 'Sin nombre';
  const conn = await pool.getConnection();
  try {
    await conn.query('UPDATE categorias_servicio SET nombre = ? WHERE id = ?', [cleanName, Number(id)]);
    return { id: Number(id), nombre: cleanName };
  } finally {
    conn.release();
  }
}

export async function setCategoriaActivo(id, activo) {
  const conn = await pool.getConnection();
  try {
    await conn.query('UPDATE categorias_servicio SET activo = ? WHERE id = ?', [activo ? 1 : 0, Number(id)]);
    return { id: Number(id), activo: Boolean(activo) };
  } finally {
    conn.release();
  }
}

export async function deleteCategoria(id) {
  const conn = await pool.getConnection();
  try {
    await conn.query('DELETE FROM categorias_servicio WHERE id = ?', [Number(id)]);
    return { deleted: true, id: Number(id) };
  } finally {
    conn.release();
  }
}

export async function createSubcategoria(idCategoria, nombre) {
  const cleanName = str(nombre).trim() || 'Sin nombre';
  const conn = await pool.getConnection();
  try {
    const [result] = await conn.query(
      'INSERT INTO subcategorias_servicio (id_categoria, nombre) VALUES (?, ?)',
      [Number(idCategoria), cleanName]
    );
    return {
      id: Number(result.insertId),
      id_categoria: Number(idCategoria),
      nombre: cleanName,
      activo: true,
    };
  } finally {
    conn.release();
  }
}

export async function updateSubcategoria(id, idCategoria, nombre) {
  const cleanName = str(nombre).trim() || 'Sin nombre';
  const conn = await pool.getConnection();
  try {
    await conn.query(
      'UPDATE subcategorias_servicio SET id_categoria = ?, nombre = ? WHERE id = ?',
      [Number(idCategoria), cleanName, Number(id)]
    );
    return { id: Number(id), id_categoria: Number(idCategoria), nombre: cleanName };
  } finally {
    conn.release();
  }
}

export async function setSubcategoriaActivo(id, activo) {
  const conn = await pool.getConnection();
  try {
    await conn.query('UPDATE subcategorias_servicio SET activo = ? WHERE id = ?', [activo ? 1 : 0, Number(id)]);
    return { id: Number(id), activo: Boolean(activo) };
  } finally {
    conn.release();
  }
}

export async function deleteSubcategoria(id) {
  const conn = await pool.getConnection();
  try {
    await conn.query('DELETE FROM subcategorias_servicio WHERE id = ?', [Number(id)]);
    return { deleted: true, id: Number(id) };
  } finally {
    conn.release();
  }
}

export async function deleteSubcategoriaWithKvCleanup(catId, subId) {
  const cleanCatId = str(catId).trim();
  const cleanSubId = str(subId).trim();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    if (cleanSubId && Number.isFinite(Number(cleanSubId))) {
      await conn.query('DELETE FROM subcategorias_servicio WHERE id = ?', [Number(cleanSubId)]).catch(() => null);
    }

    const [rows] = await conn.query(
      "SELECT valor_json FROM app_state_kv WHERE clave = 'serviceCategories' LIMIT 1"
    );
    let categories = [];
    if (rows && rows.length > 0 && rows[0].valor_json) {
      try {
        const parsed = JSON.parse(rows[0].valor_json);
        if (Array.isArray(parsed)) categories = parsed;
      } catch {
        categories = [];
      }
    }

    let found = false;
    const updated = categories.map((c) => {
      if (String(c.id) !== cleanCatId) return c;
      const subs = Array.isArray(c.subcategories) ? c.subcategories : [];
      const filtered = subs.filter((s) => String(s.id) !== cleanSubId);
      if (filtered.length !== subs.length) found = true;
      return { ...c, subcategories: filtered };
    });

    if (found) {
      await conn.query(
        `INSERT INTO app_state_kv (clave, valor_json) VALUES ('serviceCategories', ?)
         ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
        [JSON.stringify(updated)]
      );
    }

    await conn.commit();
    return { ok: true, id: Number(cleanSubId) || cleanSubId };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

// ─── PLANTILLAS DE COTIZACIÓN ───

async function readPlantillasInConn(conn) {
  const [rows] = await conn.query(`
    SELECT
      p.id AS plantilla_id,
      p.nombre AS plantilla_nombre,
      p.activo AS plantilla_activo,
      i.id AS item_id,
      i.id_plantilla,
      i.id_servicio,
      i.nombre_servicio,
      i.cantidad,
      i.precio_unitario,
      i.modo_cantidad AS item_modo_cantidad,
      i.orden,
      s.nombre AS servicio_nombre,
      s.precio AS servicio_precio,
      s.modo_cantidad AS servicio_modo_cantidad,
      s.activo AS servicio_activo,
      c.nombre AS cat_nombre,
      sc.nombre AS sub_nombre
    FROM plantillas_cotizacion p
    LEFT JOIN plantillas_cotizacion_items i ON i.id_plantilla = p.id
    LEFT JOIN servicios s ON s.id = i.id_servicio
    LEFT JOIN categorias_servicio c ON c.id = s.id_categoria
    LEFT JOIN subcategorias_servicio sc ON sc.id = s.id_subcategoria
    ORDER BY p.creado_en, p.id, i.orden, i.id
  `);

  const map = new Map();
  for (const r of rows || []) {
    const pid = String(r.plantilla_id);
    if (!map.has(pid)) {
      map.set(pid, {
        id: pid,
        name: str(r.plantilla_nombre).trim(),
        active: Number(r.plantilla_activo) !== 0,
        items: [],
      });
    }
    if (r.item_id) {
      const serviceId = str(r.id_servicio || '').trim();
      const displayName = str(r.servicio_nombre || r.nombre_servicio || 'Servicio').trim();
      const displayPrice = (r.servicio_precio !== null && r.servicio_precio !== undefined)
        ? Number(r.servicio_precio)
        : Number(r.precio_unitario || 0);
      const displayMode = String(r.servicio_modo_cantidad || r.item_modo_cantidad || 'MANUAL').trim();
      const displayCategory = str(r.cat_nombre || 'General').trim();
      const displaySubcategory = str(r.sub_nombre || '').trim();
      const serviceActive = r.servicio_activo !== null ? Number(r.servicio_activo) !== 0 : true;

      map.get(pid).items.push({
        id: str(r.item_id),
        serviceId,
        name: displayName,
        qty: Number(r.cantidad || 1),
        price: displayPrice,
        quantityMode: displayMode,
        category: displayCategory,
        subcategory: displaySubcategory,
        serviceActive,
        orden: Number(r.orden || 0),
      });
    }
  }
  return Array.from(map.values());
}

async function syncPlantillasKvCache(conn) {
  try {
    const allTemplates = await readPlantillasInConn(conn);
    const json = JSON.stringify(allTemplates);
    await conn.query(
      `INSERT INTO app_state_kv (clave, valor_json) VALUES ('quickTemplates', ?), ('quoteServiceTemplates', ?)
       ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
      [json, json]
    );
    return allTemplates;
  } catch {
    return null;
  }
}

export async function listPlantillas(existingConn = null) {
  if (existingConn) {
    return await readPlantillasInConn(existingConn);
  }
  const conn = await pool.getConnection();
  try {
    return await readPlantillasInConn(conn);
  } finally {
    conn.release();
  }
}

export async function savePlantilla(tpl) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const tplId = str(tpl.id).trim() || ('tpl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6));
    const tplName = str(tpl.name || 'Nueva plantilla').trim();
    const activo = tpl.active !== false ? 1 : 0;

    await conn.query(
      `INSERT INTO plantillas_cotizacion (id, nombre, activo)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE
         nombre = VALUES(nombre),
         activo = VALUES(activo)`,
      [tplId, tplName, activo]
    );

    await conn.query('DELETE FROM plantillas_cotizacion_items WHERE id_plantilla = ?', [tplId]);

    const items = Array.isArray(tpl.items) ? tpl.items : [];
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      const rawServiceId = str(it.serviceId || it.id || '').trim();
      const rawName = str(it.name || '').trim();
      let resolvedServiceId = null;

      if (rawServiceId) {
        const [svcById] = await conn.query(
          'SELECT id FROM servicios WHERE id = ? LIMIT 1',
          [rawServiceId]
        );
        if (svcById.length > 0) resolvedServiceId = str(svcById[0].id);
      }
      if (!resolvedServiceId && rawName) {
        const [svcByName] = await conn.query(
          'SELECT id FROM servicios WHERE LOWER(TRIM(nombre)) = LOWER(TRIM(?)) LIMIT 1',
          [rawName]
        );
        if (svcByName.length > 0) resolvedServiceId = str(svcByName[0].id);
      }

      const itemId = str(it.id).trim() || `${tplId}_item_${idx + 1}_${Math.random().toString(36).slice(2, 6)}`;
      await conn.query(
        `INSERT INTO plantillas_cotizacion_items
           (id, id_plantilla, id_servicio, nombre_servicio, cantidad, precio_unitario, modo_cantidad, orden)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          itemId,
          tplId,
          resolvedServiceId,
          rawName || null,
          Number(it.qty) || 1,
          it.price !== undefined && it.price !== null ? Number(it.price) : null,
          String(it.quantityMode || 'MANUAL').trim(),
          idx + 1,
        ]
      );
    }

    await conn.commit();

    const allTemplates = await syncPlantillasKvCache(conn);
    const saved = Array.isArray(allTemplates) ? allTemplates.find((t) => t.id === tplId) : null;
    return saved || { id: tplId, name: tplName, items };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

export async function deletePlantilla(id) {
  const pid = str(id).trim();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('DELETE FROM plantillas_cotizacion WHERE id = ?', [pid]);
    await conn.commit();
    await syncPlantillasKvCache(conn);
    return { ok: true, id: pid };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

// ─── SERVICIOS ───

async function resolveCategoryAndSubcategoryIds(conn, catName, subName, explicitCatId = null, explicitSubId = null, createdEvents = []) {
  let catId = explicitCatId ? Number(explicitCatId) : null;
  let subId = explicitSubId ? Number(explicitSubId) : null;

  const cleanCat = str(catName || '').trim();
  if (!catId && cleanCat) {
    const [existingCat] = await conn.query(
      'SELECT id FROM categorias_servicio WHERE LOWER(TRIM(nombre)) = LOWER(TRIM(?)) LIMIT 1',
      [cleanCat]
    );
    if (existingCat.length > 0) {
      catId = Number(existingCat[0].id);
    } else {
      const [catRes] = await conn.query(
        'INSERT INTO categorias_servicio (nombre, activo) VALUES (?, 1)',
        [cleanCat]
      );
      catId = Number(catRes.insertId);
      createdEvents.push({ entity: 'categoria_servicio', action: 'created', data: { id: catId, nombre: cleanCat } });
    }
  }

  const cleanSub = str(subName || '').trim();
  if (!subId && cleanSub && catId) {
    const [existingSub] = await conn.query(
      'SELECT id FROM subcategorias_servicio WHERE id_categoria = ? AND LOWER(TRIM(nombre)) = LOWER(TRIM(?)) LIMIT 1',
      [catId, cleanSub]
    );
    if (existingSub.length > 0) {
      subId = Number(existingSub[0].id);
    } else {
      const [subRes] = await conn.query(
        'INSERT INTO subcategorias_servicio (id_categoria, nombre, activo) VALUES (?, ?, 1)',
        [catId, cleanSub]
      );
      subId = Number(subRes.insertId);
      createdEvents.push({ entity: 'subcategoria_servicio', action: 'created', data: { id: subId, id_categoria: catId, nombre: cleanSub } });
    }
  }

  return { catId, subId };
}

export async function listServicios() {
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query(
      `SELECT s.id, s.nombre, s.precio, s.descripcion, s.id_categoria, s.id_subcategoria, s.modo_cantidad, s.activo,
              c.nombre AS cat_nombre, sc.nombre AS sub_nombre
       FROM servicios s
       LEFT JOIN categorias_servicio c ON c.id = s.id_categoria
       LEFT JOIN subcategorias_servicio sc ON sc.id = s.id_subcategoria
       ORDER BY s.id`
    );
    return (rows || []).map((r) => ({
      id: str(r.id),
      name: str(r.nombre).trim(),
      price: Number(r.precio || 0),
      description: str(r.descripcion || '').trim(),
      category: str(r.cat_nombre || '').trim() || 'General',
      subcategory: str(r.sub_nombre || '').trim(),
      quantityMode: str(r.modo_cantidad || 'MANUAL').trim(),
      id_categoria: r.id_categoria ? Number(r.id_categoria) : null,
      id_subcategoria: r.id_subcategoria ? Number(r.id_subcategoria) : null,
      active: Number(r.activo) !== 0,
    }));
  } finally {
    conn.release();
  }
}

export async function createServicio(svc) {
  const conn = await pool.getConnection();
  const createdEvents = [];
  try {
    await conn.beginTransaction();
    const svcId = str(svc.id).trim() || ('svc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7));
    const { catId, subId } = await resolveCategoryAndSubcategoryIds(
      conn,
      svc.category,
      svc.subcategory,
      svc.id_categoria,
      svc.id_subcategoria,
      createdEvents
    );
    const cleanName = str(svc.name || 'Sin nombre').trim();
    const cleanPrice = Number(svc.price || 0);
    const cleanDesc = str(svc.description || '').trim();
    const cleanMode = String(svc.quantityMode || 'MANUAL').trim();
    const isActive = svc.active !== false;

    await conn.query(
      'INSERT INTO servicios (id, nombre, precio, descripcion, id_categoria, id_subcategoria, modo_cantidad, activo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [svcId, cleanName, cleanPrice, cleanDesc || null, catId, subId, cleanMode, isActive ? 1 : 0]
    );

    await conn.commit();

    return {
      servicio: {
        id: svcId,
        name: cleanName,
        price: cleanPrice,
        description: cleanDesc,
        category: str(svc.category || 'General').trim(),
        subcategory: str(svc.subcategory || '').trim(),
        quantityMode: cleanMode,
        id_categoria: catId,
        id_subcategoria: subId,
        active: isActive,
      },
      createdEvents,
    };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

export async function updateServicio(svc) {
  const svcId = str(svc.id).trim();
  if (!svcId) {
    throw new AppError('ID de servicio requerido para actualizar.', 400, 'SERVICE_ID_REQUIRED');
  }

  const conn = await pool.getConnection();
  let connReleased = false;
  const createdEvents = [];
  try {
    const [existing] = await conn.query('SELECT id FROM servicios WHERE id = ? LIMIT 1', [svcId]);
    if (existing.length === 0) {
      conn.release();
      connReleased = true;
      const created = await createServicio(svc);
      return { ...created, wasCreated: true };
    }

    await conn.beginTransaction();
    const { catId, subId } = await resolveCategoryAndSubcategoryIds(
      conn,
      svc.category,
      svc.subcategory,
      svc.id_categoria,
      svc.id_subcategoria,
      createdEvents
    );
    const cleanName = str(svc.name || 'Sin nombre').trim();
    const cleanPrice = Number(svc.price || 0);
    const cleanDesc = str(svc.description || '').trim();
    const cleanMode = String(svc.quantityMode || 'MANUAL').trim();
    const isActive = svc.active !== false;

    await conn.query(
      'UPDATE servicios SET nombre = ?, precio = ?, descripcion = ?, id_categoria = ?, id_subcategoria = ?, modo_cantidad = ?, activo = ? WHERE id = ?',
      [cleanName, cleanPrice, cleanDesc || null, catId, subId, cleanMode, isActive ? 1 : 0, svcId]
    );

    try {
      await conn.query(
        'UPDATE plantillas_cotizacion_items SET nombre_servicio = ?, modo_cantidad = ? WHERE id_servicio = ?',
        [cleanName, cleanMode, svcId]
      );
    } catch { /* noop */ }

    await conn.commit();
    await syncPlantillasKvCache(conn);

    return {
      servicio: {
        id: svcId,
        name: cleanName,
        price: cleanPrice,
        description: cleanDesc,
        category: str(svc.category || 'General').trim(),
        subcategory: str(svc.subcategory || '').trim(),
        quantityMode: cleanMode,
        id_categoria: catId,
        id_subcategoria: subId,
        active: isActive,
      },
      createdEvents,
      wasCreated: false,
    };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    if (!connReleased) {
      conn.release();
    }
  }
}

export async function deleteServicio(id) {
  const svcId = str(id).trim();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Integridad referencial: impedir borrado físico si está referenciado en ítems de cotizaciones
    const [usageRows] = await conn.query(
      'SELECT COUNT(*) AS cnt FROM items_cotizacion_evento WHERE id_servicio = ?',
      [svcId]
    );
    const usageCount = Number(usageRows?.[0]?.cnt || 0);
    if (usageCount > 0) {
      await conn.rollback();
      const err = new AppError(
        `No se puede eliminar este servicio porque aparece en ${usageCount} línea(s) de cotizaciones. Inhabilítalo para conservar el historial.`,
        409,
        'SERVICE_IN_USE',
        { inUse: true, usageCount }
      );
      err.inUse = true;
      err.usageCount = usageCount;
      throw err;
    }

    await conn.query('DELETE FROM servicios WHERE id = ?', [svcId]);
    await conn.commit();
    await syncPlantillasKvCache(conn);
    return { deleted: true, id: svcId };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

export async function batchImportServicios(rawList) {
  const conn = await pool.getConnection();
  const createdEvents = [];
  try {
    await conn.beginTransaction();
    const savedList = [];
    for (const item of rawList) {
      const svcId = str(item.id).trim() || ('svc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7));
      const { catId, subId } = await resolveCategoryAndSubcategoryIds(
        conn,
        item.category,
        item.subcategory,
        item.id_categoria,
        item.id_subcategoria,
        createdEvents
      );
      const cleanName = str(item.name || 'Sin nombre').trim();
      const cleanPrice = Number(item.price || 0);
      const cleanDesc = str(item.description || '').trim();
      const cleanMode = String(item.quantityMode || 'MANUAL').trim();
      const isActive = item.active !== false;

      await conn.query(
        `INSERT INTO servicios (id, nombre, precio, descripcion, id_categoria, id_subcategoria, modo_cantidad, activo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           nombre = VALUES(nombre),
           precio = VALUES(precio),
           descripcion = VALUES(descripcion),
           id_categoria = VALUES(id_categoria),
           id_subcategoria = VALUES(id_subcategoria),
           modo_cantidad = VALUES(modo_cantidad),
           activo = VALUES(activo)`,
        [svcId, cleanName, cleanPrice, cleanDesc || null, catId, subId, cleanMode, isActive ? 1 : 0]
      );

      savedList.push({
        id: svcId,
        name: cleanName,
        price: cleanPrice,
        category: str(item.category || 'General').trim(),
        subcategory: str(item.subcategory || '').trim(),
        description: cleanDesc,
        quantityMode: cleanMode,
        id_categoria: catId,
        id_subcategoria: subId,
        active: isActive,
      });
    }
    await conn.commit();
    return { ok: true, count: savedList.length, servicios: savedList, createdEvents };
  } catch (err) {
    try { await conn.rollback(); } catch { /* noop */ }
    throw err;
  } finally {
    conn.release();
  }
}

export async function recoverServiceCatalog() {
  return { ok: true, updated: 0, categoriesCreated: 0 };
}
