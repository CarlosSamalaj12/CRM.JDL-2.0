import pool from '../config/db.js';

const OCCUPACION_JOIN = `
  (e.Idocupacion = i.id_ocupacion OR (e.Idocupacion = SUBSTRING_INDEX(i.id_ocupacion, '_s', 1) AND NOT EXISTS (SELECT 1 FROM tbl_seguimientocotizaciones e2 WHERE e2.Idocupacion = i.id_ocupacion)))
`;

const ALL_VERSIONS_ROLES = new Set([
  'admin',
  'vendedor',
  'frontoffice',
  'recepcionista',
  'eventos',
  'coordinador',
]);

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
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

export function canUserViewAllVersions(user) {
  if (!user) return false;
  const role = String(user.rol || user.role || '').trim().toLowerCase();
  return ALL_VERSIONS_ROLES.has(role);
}

function getIsoDateStr(d) {
  if (!d) return '';
  if (d instanceof Date) return d.toISOString().slice(0, 10);
  return String(d).slice(0, 10);
}

function stripSlotSuffix(id) {
  return String(id || '').replace(/_(s|slot)\d+.*$/, '');
}

async function updateTargetDiaMontaje(
  conn,
  informeId,
  { diaId, sourceFecha, targetFecha, targetSalon, targetHorario }
) {
  const [dias] = await conn.query(
    'SELECT id, fecha_evento, descripcion_montaje FROM informe_dias_detalle WHERE informe_id = ? ORDER BY fecha_evento ASC, id ASC',
    [informeId]
  );

  let targetDia = null;
  if (diaId) {
    targetDia = dias.find((d) => Number(d.id) === Number(diaId));
  } else if (sourceFecha) {
    targetDia = dias.find(
      (d) => String(d.fecha_evento || '').slice(0, 10) === String(sourceFecha).slice(0, 10)
    );
  } else if (targetFecha) {
    targetDia = dias.find(
      (d) => String(d.fecha_evento || '').slice(0, 10) === String(targetFecha).slice(0, 10)
    );
  }
  if (!targetDia && dias.length > 0) {
    targetDia =
      (targetFecha
        ? dias.find(
            (d) => String(d.fecha_evento || '').slice(0, 10) !== String(targetFecha).slice(0, 10)
          )
        : null) || dias[0];
  }

  if (!targetDia) return;

  let parsed;
  try {
    parsed =
      typeof targetDia.descripcion_montaje === 'string'
        ? JSON.parse(targetDia.descripcion_montaje)
        : targetDia.descripcion_montaje || {};
  } catch {
    parsed = {};
  }

  parsed._v = 2;
  if (targetSalon) parsed.salon = targetSalon;
  if (targetHorario) parsed.horario = targetHorario;
  if (Array.isArray(parsed.montajes) && parsed.montajes.length > 0) {
    parsed.montajes.forEach((m) => {
      if (targetSalon) m.salon = targetSalon;
      if (targetHorario) m.horario = targetHorario;
    });
  } else if (targetSalon) {
    parsed.montajes = [
      { salon: targetSalon, horario: targetHorario || '', tipo: 'Personalizado' },
    ];
  }

  const newFecha =
    targetFecha && /^\d{4}-\d{2}-\d{2}$/.test(targetFecha)
      ? targetFecha
      : targetDia.fecha_evento;

  await conn.query(
    'UPDATE informe_dias_detalle SET fecha_evento = ?, descripcion_montaje = ? WHERE id = ?',
    [newFecha, JSON.stringify(parsed), targetDia.id]
  );
}

export async function fetchInformeWithDias(informeId) {
  const [infRows] = await pool.query(
    `SELECT i.id, i.id_ocupacion, i.version, i.fecha_creacion
     FROM informes_eventos i
     WHERE i.id = ?`,
    [informeId]
  );

  if (infRows.length === 0) return null;

  const currentInf = infRows[0];
  const cleanOcupacionId = String(currentInf.id_ocupacion || '').replace(/^#/, '').trim();
  const baseId = stripSlotSuffix(cleanOcupacionId);

  let eventData = null;
  const [exactRows] = await pool.query(
    `SELECT e.Institucion, e.Pax, e.FechaEvento, e.Salon, e.TipoEvento,
            COALESCE(u.nombre_completo, u.nombre, e.Vendedor) AS Vendedor,
            e.HoraI, e.HoraF, e.EncargadoEvento, e.NoDoc,
            e.Telefono, ce.folio
     FROM tbl_seguimientocotizaciones e
     LEFT JOIN eventos ev ON (ev.id = e.Idocupacion OR REPLACE(ev.id, '#', '') = e.Idocupacion)
     LEFT JOIN cotizaciones_evento ce ON ev.id = ce.id_evento
     LEFT JOIN usuarios u ON ev.id_usuario = u.id
     WHERE e.Idocupacion = ? OR e.Idocupacion = ? OR REPLACE(e.Idocupacion, '#', '') = ?
     LIMIT 1`,
    [currentInf.id_ocupacion, cleanOcupacionId, cleanOcupacionId]
  );

  if (exactRows.length > 0) {
    eventData = exactRows[0];
  }

  if (baseId && baseId !== cleanOcupacionId) {
    const [baseRows] = await pool.query(
      `SELECT e.Institucion, e.Pax, e.FechaEvento, e.Salon, e.TipoEvento,
              COALESCE(u.nombre_completo, u.nombre, e.Vendedor) AS Vendedor,
              e.HoraI, e.HoraF, e.EncargadoEvento, e.NoDoc,
              e.Telefono, ce.folio
       FROM tbl_seguimientocotizaciones e
       LEFT JOIN eventos ev ON (ev.id = e.Idocupacion OR REPLACE(ev.id, '#', '') = e.Idocupacion)
       LEFT JOIN cotizaciones_evento ce ON ev.id = ce.id_evento
       LEFT JOIN usuarios u ON ev.id_usuario = u.id
       WHERE e.Idocupacion = ? OR REPLACE(e.Idocupacion, '#', '') = ?
       LIMIT 1`,
      [baseId, baseId]
    );

    if (baseRows.length > 0) {
      const bRow = baseRows[0];
      if (!eventData) {
        eventData = bRow;
      } else {
        eventData.Institucion = eventData.Institucion || bRow.Institucion;
        eventData.Vendedor = eventData.Vendedor || bRow.Vendedor;
        eventData.TipoEvento = eventData.TipoEvento || bRow.TipoEvento;
        eventData.EncargadoEvento = eventData.EncargadoEvento || bRow.EncargadoEvento;
        eventData.NoDoc = eventData.NoDoc || bRow.NoDoc;
        eventData.Telefono = eventData.Telefono || bRow.Telefono;
        eventData.folio = eventData.folio || bRow.folio;
      }
    }
  }

  Object.assign(currentInf, eventData || {});

  const [directDetails] = await pool.query(
    `SELECT d.*, m.nombre_menu, c.nombre AS categoria_nombre
     FROM informe_dias_detalle d
     LEFT JOIN cat_menus m ON d.menu_id = m.id
     LEFT JOIN cat_categorias_alimento c ON m.categoria_id = c.id
     WHERE d.informe_id = ?
     ORDER BY d.fecha_evento ASC, d.id ASC`,
    [currentInf.id]
  );

  const getTime = (d) => {
    const s = getIsoDateStr(d);
    if (!s) return 0;
    const t = new Date(`${s}T12:00:00`).getTime();
    return Number.isNaN(t) ? 0 : t;
  };

  const detailsRows = directDetails.sort((a, b) => getTime(a.fecha_evento) - getTime(b.fecha_evento));

  try {
    const [seriesSlots] = await pool.query(
      `SELECT Idocupacion, FechaEvento, Salon, Pax, HoraI, HoraF, NoDoc, SalonPrincipal
       FROM tbl_seguimientocotizaciones
       WHERE Idocupacion = ? OR Idocupacion = ? OR REPLACE(Idocupacion, '#', '') = ?
          OR Idocupacion = ? OR Idocupacion LIKE CONCAT(?, '_%')`,
      [currentInf.id_ocupacion, cleanOcupacionId, cleanOcupacionId, baseId, baseId]
    );

    const principalSlot = seriesSlots.find(
      (s) =>
        s.SalonPrincipal &&
        String(s.Salon).trim().toLowerCase() === String(s.SalonPrincipal).trim().toLowerCase()
    );
    if (principalSlot && principalSlot.Pax !== null && principalSlot.Pax !== undefined) {
      currentInf.Pax = principalSlot.Pax;
    }

    for (const d of detailsRows) {
      const dIso = getIsoDateStr(d.fecha_evento);
      let parsedMontaje = null;
      try {
        parsedMontaje =
          typeof d.descripcion_montaje === 'string'
            ? JSON.parse(d.descripcion_montaje)
            : d.descripcion_montaje;
      } catch {
        // noop
      }
      const targetSalon = parsedMontaje?.salon || parsedMontaje?.montajes?.[0]?.salon || d.salon;

      let slot = null;
      if (targetSalon) {
        slot = seriesSlots.find((s) => {
          const sSalon = String(s.Salon || '').trim().toLowerCase();
          const tSalon = String(targetSalon).trim().toLowerCase();
          const matchSalon =
            sSalon === tSalon || tSalon.includes(sSalon) || sSalon.includes(tSalon);
          const matchFecha = dIso ? getIsoDateStr(s.FechaEvento) === dIso : true;
          return matchSalon && matchFecha;
        });
      }

      if (!slot) {
        slot = seriesSlots.find(
          (s) => String(s.Idocupacion || '').replace(/^#/, '').trim() === cleanOcupacionId
        );
      }

      if (!slot || (dIso && getIsoDateStr(slot.FechaEvento) !== dIso)) {
        slot = seriesSlots.find((s) => getIsoDateStr(s.FechaEvento) === dIso) || slot;
      }

      if (slot) {
        d.slot_salon = slot.Salon || null;
        d.slot_pax = slot.Pax || null;
        d.slot_horario =
          slot.HoraI && slot.HoraF ? `${slot.HoraI} - ${slot.HoraF}` : slot.HoraI || null;
        d.slot_nodoc = slot.NoDoc || null;
      }
    }
  } catch (err) {
    console.warn('[fetchInformeWithDias] No se pudieron cargar slots de la serie:', err.message);
  }

  const diaIds = detailsRows.map((d) => d.id);
  const itemsPorDia = {};
  if (diaIds.length > 0) {
    const placeholders = diaIds.map(() => '?').join(',');
    const [items] = await pool.query(
      `SELECT d.*, i.nombre AS ingrediente_nombre, i.tipo AS ingrediente_tipo,
              o.nombre_opcion AS opcion_nombre
       FROM informe_dia_menu_detalle d
       JOIN cat_ingredientes i ON d.ingrediente_id = i.id
       LEFT JOIN cat_opciones_ingrediente o ON d.opcion_id = o.id
       WHERE d.dia_id IN (${placeholders})
       ORDER BY d.id ASC`,
      diaIds
    );

    for (const item of items) {
      if (!itemsPorDia[item.dia_id]) itemsPorDia[item.dia_id] = [];
      itemsPorDia[item.dia_id].push(item);
    }
  }

  const diasConItems = detailsRows.map((d) => ({
    ...d,
    items: itemsPorDia[d.id] || [],
  }));

  return { ...currentInf, dias: diasConItems };
}

export async function createInforme(idOcupacion, userId = null) {
  const baseId = stripSlotSuffix(idOcupacion);

  const [existing] = await pool.query(
    'SELECT COALESCE(MAX(version), 0) AS max_ver FROM informes_eventos WHERE id_ocupacion = ? OR id_ocupacion = ? OR id_ocupacion LIKE CONCAT(?, "_%")',
    [idOcupacion, baseId, baseId]
  );
  const nextVersion = (existing[0]?.max_ver || 0) + 1;

  const [result] = await pool.query(
    'INSERT INTO informes_eventos (id_ocupacion, version) VALUES (?, ?)',
    [idOcupacion, nextVersion]
  );

  try {
    await pool.query(
      'INSERT INTO informe_historial (informe_id, usuario_id, accion, descripcion) VALUES (?, ?, ?, ?)',
      [result.insertId, userId, 'CREAR_VERSION', `Se creó la versión ${nextVersion}`]
    );
  } catch {
    // no crítico
  }

  return { id: result.insertId, id_ocupacion: idOcupacion, version: nextVersion };
}

export async function listInformesByOcupacion(idOcupacion, user) {
  const baseId = stripSlotSuffix(idOcupacion);
  const puedeVerTodo = canUserViewAllVersions(user);

  let query = `
    SELECT i.id, i.id_ocupacion, i.version, i.fecha_creacion,
           (SELECT COUNT(*) FROM informe_dias_detalle WHERE informe_id = i.id) AS total_dias
    FROM informes_eventos i
    WHERE i.id_ocupacion = ? OR i.id_ocupacion = ? OR i.id_ocupacion LIKE CONCAT(?, '_%')
    ORDER BY i.version DESC
  `;
  if (!puedeVerTodo) {
    query += ' LIMIT 1';
  }

  const [rows] = await pool.query(query, [idOcupacion, baseId, baseId]);
  return rows;
}

export async function listInformes(user) {
  const puedeVerTodo = canUserViewAllVersions(user);

  const query = puedeVerTodo
    ? `SELECT i.id, i.id_ocupacion, i.version, i.fecha_creacion, e.Institucion, e.Pax, e.FechaEvento
       FROM informes_eventos i
       LEFT JOIN tbl_seguimientocotizaciones e ON ${OCCUPACION_JOIN}
       ORDER BY i.fecha_creacion DESC`
    : `SELECT i.id, i.id_ocupacion, i.version, i.fecha_creacion, e.Institucion, e.Pax, e.FechaEvento
       FROM informes_eventos i
       LEFT JOIN tbl_seguimientocotizaciones e ON ${OCCUPACION_JOIN}
       WHERE i.id = (
         SELECT i2.id FROM informes_eventos i2
         WHERE i2.id_ocupacion = i.id_ocupacion
         ORDER BY i2.version DESC LIMIT 1
       )
       ORDER BY i.fecha_creacion DESC`;

  const [rows] = await pool.query(query);
  return rows;
}

export async function getInformeById(id, user) {
  const puedeVerTodo = canUserViewAllVersions(user);
  const isNumeric = /^\d+$/.test(String(id));

  let result = null;
  if (isNumeric) {
    result = await fetchInformeWithDias(id);
    if (result && !puedeVerTodo) {
      const [latest] = await pool.query(
        'SELECT id FROM informes_eventos WHERE id_ocupacion = ? ORDER BY version DESC LIMIT 1',
        [result.id_ocupacion]
      );
      if (latest.length > 0 && latest[0].id !== result.id) {
        throw createHttpError(403, 'No tienes permiso para ver esta versión anterior');
      }
    }
  }

  if (!result) {
    const baseId = String(id).replace(/_(s|slot)\d+_\d{6,}$/, '');
    const [rows] = await pool.query(
      `SELECT id FROM informes_eventos
       WHERE id_ocupacion = ? OR id_ocupacion = ? OR id_ocupacion LIKE CONCAT(?, '_%')
       ORDER BY version DESC, fecha_creacion DESC
       LIMIT 1`,
      [id, baseId, baseId]
    );
    if (rows.length > 0) {
      result = await fetchInformeWithDias(rows[0].id);
    }
  }

  if (!result) {
    throw createHttpError(404, 'Informe no encontrado');
  }

  return result;
}

export async function getInformeByEventFields({ nombre, fecha, salon }) {
  let query = 'SELECT Idocupacion FROM tbl_seguimientocotizaciones WHERE FechaEvento = ?';
  const params = [fecha];

  if (nombre) {
    query +=
      " AND (TRIM(Institucion) = TRIM(?) OR TRIM(Institucion) LIKE TRIM(CONCAT('%', ?, '%')))";
    params.push(nombre, nombre);
  }
  if (salon) {
    query += ' AND TRIM(Salon) = TRIM(?)';
    params.push(salon);
  }
  query += ' ORDER BY Idocupacion DESC LIMIT 5';

  const [rows] = await pool.query(query, params);
  if (rows.length === 0) {
    throw createHttpError(404, 'No se encontró evento en la base de datos de informes');
  }

  for (const row of rows) {
    const idOcupacion = String(row.Idocupacion);
    const [infRows] = await pool.query(
      'SELECT id FROM informes_eventos WHERE id_ocupacion = ? ORDER BY fecha_creacion DESC LIMIT 1',
      [idOcupacion]
    );
    if (infRows.length === 0) continue;
    const result = await fetchInformeWithDias(infRows[0].id);
    if (result) return result;
  }

  throw createHttpError(404, 'No se encontró informe para este evento');
}

export async function updateInforme(id, { fecha_creacion }, userId = null) {
  const updates = {};
  if (fecha_creacion) updates.fecha_creacion = fecha_creacion;
  if (Object.keys(updates).length === 0) {
    throw createHttpError(400, 'No hay campos para actualizar');
  }

  const [result] = await pool.query('UPDATE informes_eventos SET ? WHERE id = ?', [updates, id]);
  if (result.affectedRows === 0) {
    throw createHttpError(404, 'Informe no encontrado');
  }

  try {
    await pool.query(
      'INSERT INTO informe_historial (informe_id, usuario_id, accion, descripcion) VALUES (?, ?, ?, ?)',
      [id, userId, 'ACTUALIZAR', 'Se actualizó el informe']
    );
  } catch {
    // no crítico
  }
}

export async function deleteInformeDias(id, userId = null) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      'DELETE FROM informe_dia_menu_detalle WHERE dia_id IN (SELECT id FROM informe_dias_detalle WHERE informe_id = ?)',
      [id]
    );
    await conn.query('DELETE FROM informe_dias_detalle WHERE informe_id = ?', [id]);
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }

  try {
    await pool.query(
      'INSERT INTO informe_historial (informe_id, usuario_id, accion, descripcion) VALUES (?, ?, ?, ?)',
      [id, userId, 'REEMPLAZAR_DIAS', 'Se reemplazaron los días del informe']
    );
  } catch {
    // no crítico
  }
}

export async function deleteInforme(id) {
  await pool.query('DELETE FROM informes_eventos WHERE id = ?', [id]);
}

export async function createInformeDia({
  informe_id,
  fecha_evento,
  menu_id,
  descripcion_montaje,
  comentario_menu,
}) {
  const [result] = await pool.query(
    'INSERT INTO informe_dias_detalle (informe_id, fecha_evento, menu_id, descripcion_montaje, comentario_menu) VALUES (?, ?, ?, ?, ?)',
    [
      informe_id,
      fecha_evento,
      menu_id || null,
      descripcion_montaje || null,
      comentario_menu || null,
    ]
  );

  const [infRows] = await pool.query('SELECT id_ocupacion FROM informes_eventos WHERE id = ?', [
    informe_id,
  ]);

  return {
    diaData: {
      id: result.insertId,
      informe_id,
      fecha_evento,
      menu_id,
      descripcion_montaje,
      comentario_menu,
    },
    idOcupacion: infRows[0]?.id_ocupacion || null,
  };
}

export async function deleteInformeDia(id) {
  await pool.query('DELETE FROM informe_dias_detalle WHERE id = ?', [id]);
}

export async function getDiaMenuDetalle(diaId) {
  const [rows] = await pool.query(
    `SELECT d.*, i.nombre AS ingrediente_nombre, i.tipo AS ingrediente_tipo,
            o.nombre_opcion AS opcion_nombre
     FROM informe_dia_menu_detalle d
     JOIN cat_ingredientes i ON d.ingrediente_id = i.id
     LEFT JOIN cat_opciones_ingrediente o ON d.opcion_id = o.id
     WHERE d.dia_id = ?
     ORDER BY d.id ASC`,
    [diaId]
  );
  return rows;
}

export async function saveDiaMenuDetalle(diaId, items) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('DELETE FROM informe_dia_menu_detalle WHERE dia_id = ?', [diaId]);

    if (items.length === 0) {
      await conn.commit();
      return { insertados: 0, created: false };
    }

    const values = items.map((item) => [
      diaId,
      item.menu_item_id || null,
      item.ingrediente_id,
      item.opcion_id || null,
      item.metodo_preparacion || null,
      item.cantidad_total || 0,
      item.notas || null,
    ]);

    const [result] = await conn.query(
      'INSERT INTO informe_dia_menu_detalle (dia_id, menu_item_id, ingrediente_id, opcion_id, metodo_preparacion, cantidad_total, notas) VALUES ?',
      [values]
    );

    await conn.commit();
    return { insertados: result.affectedRows, created: true };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

export async function updateDiaMenuItem(itemId, { notas, cantidad_total }) {
  const updates = [];
  const values = [];

  if (notas !== undefined) {
    updates.push('notas = ?');
    values.push(notas ? String(notas).trim() : null);
  }
  if (cantidad_total !== undefined) {
    updates.push('cantidad_total = ?');
    const n = Number(cantidad_total);
    values.push(Number.isNaN(n) || n <= 0 ? null : n);
  }

  values.push(itemId);
  await pool.query(`UPDATE informe_dia_menu_detalle SET ${updates.join(', ')} WHERE id = ?`, values);

  return { message: 'ok', id: itemId, notas, cantidad_total };
}

export async function checkEventInformes(eventId) {
  if (!eventId) return { hasInformes: false, informes: [] };

  const rawId = String(eventId).trim();
  const baseId = stripSlotSuffix(rawId);

  const [rows] = await pool.query(
    `SELECT i.id, i.id_ocupacion, i.version, i.fecha_creacion, i.estado,
            (SELECT COUNT(*) FROM informe_dias_detalle WHERE informe_id = i.id) AS total_dias
     FROM informes_eventos i
     WHERE (i.id_ocupacion = ? OR i.id_ocupacion = ? OR i.id_ocupacion LIKE CONCAT(?, '_%'))
       AND (i.estado IS NULL OR i.estado = 'activo')
       AND (i.deleted_at IS NULL)
       AND i.id = (
         SELECT i2.id FROM informes_eventos i2
         WHERE (i2.id_ocupacion = ? OR i2.id_ocupacion = ? OR i2.id_ocupacion LIKE CONCAT(?, '_%'))
           AND (i2.estado IS NULL OR i2.estado = 'activo')
           AND i2.deleted_at IS NULL
         ORDER BY i2.version DESC, i2.id DESC
         LIMIT 1
       )
     ORDER BY i.version DESC`,
    [rawId, baseId, baseId, rawId, baseId, baseId]
  );

  if (rows.length === 0) {
    return { hasInformes: false, informes: [] };
  }

  const infIds = rows.map((r) => r.id);
  const placeholders = infIds.map(() => '?').join(',');
  const [dias] = await pool.query(
    `SELECT idd.id, idd.informe_id,
            DATE_FORMAT(idd.fecha_evento, '%Y-%m-%d') AS fecha_evento,
            idd.menu_id, idd.descripcion_montaje,
            cm.nombre_menu
     FROM informe_dias_detalle idd
     LEFT JOIN cat_menus cm ON idd.menu_id = cm.id
     WHERE idd.informe_id IN (${placeholders})
     ORDER BY idd.fecha_evento ASC, idd.id ASC`,
    infIds
  );

  const diasPorInforme = {};
  for (const d of dias) {
    if (!diasPorInforme[d.informe_id]) diasPorInforme[d.informe_id] = [];
    let parsed;
    try {
      parsed =
        typeof d.descripcion_montaje === 'string'
          ? JSON.parse(d.descripcion_montaje)
          : d.descripcion_montaje;
    } catch {
      parsed = {};
    }

    const hasMenu = !!(d.nombre_menu && String(d.nombre_menu).trim().length > 0);
    const montajes = Array.isArray(parsed?.montajes) ? parsed.montajes : [];
    const hasMontaje = montajes.some(
      (m) =>
        (m.tipo_montaje && String(m.tipo_montaje).trim().length > 0) ||
        (m.observaciones && String(m.observaciones).trim().length > 0) ||
        (m.equipo_necesario && String(m.equipo_necesario).trim().length > 0)
    );
    const tiemposComida = Array.isArray(parsed?.items_tiempo_comida)
      ? parsed.items_tiempo_comida.filter(Boolean)
      : [];
    const hasComida = tiemposComida.length > 0 || !!parsed?.tiempo_comida;
    const isEmpty = !hasMenu && !hasMontaje && !hasComida;

    diasPorInforme[d.informe_id].push({
      id: d.id,
      fecha: toIsoDate(d.fecha_evento),
      menu_nombre: d.nombre_menu || null,
      salon: parsed?.salon || parsed?.montajes?.[0]?.salon || '',
      horario: parsed?.horario || parsed?.montajes?.[0]?.horario || '',
      isEmpty,
    });
  }

  return {
    hasInformes: true,
    informes: rows.map((r) => ({ ...r, dias: diasPorInforme[r.id] || [] })),
  };
}

export async function applyInformeResolutionsInternal(
  conn,
  baseId,
  resolutions = [],
  currentUser = null
) {
  const applied = [];
  const userId = currentUser?.id || null;
  const userRole = currentUser?.role || currentUser?.rol || 'FrontOffice';

  for (const item of resolutions) {
    if (!item || !item.informeId) continue;
    const infId = Number(item.informeId);
    const action = String(item.action || 'reassign').toLowerCase();
    const cleanSlotId = item.targetSlotId
      ? String(item.targetSlotId).replace(/^#/, '').trim()
      : null;

    if (action === 'reassign') {
      if (cleanSlotId) {
        await conn.query(
          'UPDATE informes_eventos SET id_ocupacion = ?, id_reserva_origen = COALESCE(?, id_reserva_origen), estado = "activo", deleted_at = NULL WHERE id = ?',
          [cleanSlotId, baseId, infId]
        );
      }

      await updateTargetDiaMontaje(conn, infId, {
        diaId: item.diaId,
        sourceFecha: item.sourceFecha,
        targetFecha: item.targetFecha,
        targetSalon: item.targetSalon,
        targetHorario: item.targetHorario,
      });

      try {
        await conn.query(
          'INSERT INTO informe_historial (informe_id, usuario_id, rol_usuario, accion, descripcion) VALUES (?, ?, ?, ?, ?)',
          [
            infId,
            userId,
            userRole,
            'REASIGNADO',
            `Reasignado a ocupación ${cleanSlotId || 'N/A'}${item.targetSalon ? ` (${item.targetSalon})` : ''}`,
          ]
        );
      } catch {
        // noop
      }

      applied.push({
        informeId: infId,
        action: 'reassign',
        targetSlotId: cleanSlotId,
        targetSalon: item.targetSalon,
      });
    } else if (action === 'archive') {
      await conn.query(
        'UPDATE informes_eventos SET estado = "archivado", id_ocupacion = NULL, id_reserva_origen = COALESCE(?, id_reserva_origen) WHERE id = ?',
        [baseId, infId]
      );

      try {
        await conn.query(
          'INSERT INTO informe_historial (informe_id, usuario_id, rol_usuario, accion, descripcion) VALUES (?, ?, ?, ?, ?)',
          [
            infId,
            userId,
            userRole,
            'ARCHIVADO',
            'Informe desvinculado de la reserva y archivado para conservación histórica',
          ]
        );
      } catch {
        // noop
      }

      applied.push({ informeId: infId, action: 'archive' });
    } else if (action === 'delete' || action === 'delete_day') {
      if (item.diaId) {
        const [remainingDias] = await conn.query(
          'SELECT id FROM informe_dias_detalle WHERE informe_id = ?',
          [infId]
        );
        if (remainingDias.length > 1) {
          await conn.query('DELETE FROM informe_dias_detalle WHERE id = ? AND informe_id = ?', [
            item.diaId,
            infId,
          ]);
          try {
            await conn.query(
              'INSERT INTO informe_historial (informe_id, usuario_id, rol_usuario, accion, descripcion) VALUES (?, ?, ?, ?, ?)',
              [
                infId,
                userId,
                userRole,
                'DIA_ELIMINADO',
                `Día #${item.diaId} eliminado del informe al recortar fechas de la reserva`,
              ]
            );
          } catch {
            // noop
          }
          applied.push({ informeId: infId, diaId: item.diaId, action: 'delete_day' });
          continue;
        }
      }

      await conn.query(
        'UPDATE informes_eventos SET estado = "eliminado", deleted_at = NOW(), deleted_by = ? WHERE id = ?',
        [userId, infId]
      );

      try {
        await conn.query(
          'INSERT INTO informe_historial (informe_id, usuario_id, rol_usuario, accion, descripcion) VALUES (?, ?, ?, ?, ?)',
          [
            infId,
            userId,
            userRole,
            'ELIMINADO',
            'Informe eliminado mediante soft delete al modificar la reserva',
          ]
        );
      } catch {
        // noop
      }

      applied.push({ informeId: infId, action: 'delete' });
    }
  }

  return applied;
}

export async function resolveInformeConflicts(eventId, resolutions = [], currentUser = null) {
  const rawId = String(eventId || '').trim();
  const baseId = stripSlotSuffix(rawId);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const applied = await applyInformeResolutionsInternal(conn, baseId, resolutions, currentUser);
    await conn.commit();
    return { rawId, applied };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

export async function reassignInformeSlot(
  id,
  { targetSlotId, targetSalon, targetHorario, targetFecha, sourceFecha, diaId },
  userId = null
) {
  const cleanSlotId = String(targetSlotId).replace(/^#/, '').trim();

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [infRows] = await conn.query(
      'SELECT id, id_ocupacion FROM informes_eventos WHERE id = ? OR id_ocupacion = ? OR REPLACE(id_ocupacion, "#", "") = ? LIMIT 1',
      [id, id, id]
    );
    if (infRows.length === 0) {
      throw createHttpError(404, 'Informe no encontrado');
    }

    const currentInf = infRows[0];
    await conn.query('UPDATE informes_eventos SET id_ocupacion = ? WHERE id = ?', [
      cleanSlotId,
      currentInf.id,
    ]);

    await updateTargetDiaMontaje(conn, currentInf.id, {
      diaId,
      sourceFecha,
      targetFecha,
      targetSalon,
      targetHorario,
    });

    try {
      await conn.query(
        'INSERT INTO informe_historial (informe_id, usuario_id, accion, descripcion) VALUES (?, ?, ?, ?)',
        [
          currentInf.id,
          userId,
          'REASIGNAR_SALON',
          `Informe reasignado a ocupación ${cleanSlotId}${targetSalon ? ` (${targetSalon})` : ''}`,
        ]
      );
    } catch {
      // no crítico
    }

    await conn.commit();

    return {
      informeId: currentInf.id,
      targetSlotId: cleanSlotId,
      targetSalon,
      targetHorario,
      targetFecha,
    };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}
