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

function createHttpError(status, message, extra = {}) {
  const err = new Error(message);
  err.status = status;
  if (extra.code) err.code = extra.code;
  if (extra.details) err.details = extra.details;
  return err;
}

const MAX_DECIMAL_10_2 = 99999999.99;

function isValidIsoCalendarDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() + 1 === m &&
    dt.getUTCDate() === d
  );
}

function parsePositiveIntValue(value, fieldName, { nullable = false } = {}) {
  if (value === null || value === undefined || value === '') {
    if (nullable) return null;
    throw createHttpError(400, `${fieldName} es obligatorio y debe ser un entero positivo`);
  }
  const num = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw createHttpError(400, `${fieldName} inválido (${value})`);
  }
  return num;
}

function normalizeCantidadTotalValue(value) {
  if (value === null || value === undefined || value === '') return 0;
  const num = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(num)) {
    throw createHttpError(400, `cantidad_total inválida (${value})`);
  }
  if (num < 0) {
    throw createHttpError(400, 'cantidad_total no puede ser negativa');
  }
  if (num > MAX_DECIMAL_10_2) {
    throw createHttpError(400, `cantidad_total excede el límite permitido (${MAX_DECIMAL_10_2})`);
  }
  return Math.round(num * 100) / 100;
}

function normalizeMenuDetalleItem(item, index = 0) {
  if (!item || typeof item !== 'object') {
    throw createHttpError(400, `Ítem #${index + 1} inválido`);
  }
  const ingrediente_id = parsePositiveIntValue(item.ingrediente_id, `items[${index}].ingrediente_id`);
  const opcion_id = parsePositiveIntValue(item.opcion_id, `items[${index}].opcion_id`, { nullable: true });
  const menu_item_id = parsePositiveIntValue(item.menu_item_id, `items[${index}].menu_item_id`, { nullable: true });
  const metodoRaw = item.metodo_preparacion === null || item.metodo_preparacion === undefined
    ? ''
    : String(item.metodo_preparacion).trim();
  if (metodoRaw.length > 100) {
    throw createHttpError(400, `El método de preparación del ítem #${index + 1} excede 100 caracteres`);
  }
  const notasRaw = item.notas === null || item.notas === undefined ? '' : String(item.notas);
  const cantidad_total = normalizeCantidadTotalValue(item.cantidad_total);

  return {
    menu_item_id,
    ingrediente_id,
    ingrediente_nombre: item.ingrediente_nombre ? String(item.ingrediente_nombre).trim() : null,
    opcion_id,
    opcion_nombre: item.opcion_nombre ? String(item.opcion_nombre).trim() : null,
    metodo_preparacion: metodoRaw || null,
    cantidad_total,
    notas: notasRaw.trim().length > 0 ? notasRaw : null,
  };
}

function mapDatabaseWriteError(error, context = 'guardar el detalle del día') {
  if (error?.status) return error;
  const code = error?.code || '';
  const errno = error?.errno;

  if (code === 'ER_NO_REFERENCED_ROW_2' || code === 'ER_NO_REFERENCED_ROW' || errno === 1452) {
    return createHttpError(
      409,
      `No se pudo ${context} porque uno o más elementos referenciados (día, menú, ingrediente u opción) ya no existen en el catálogo.`,
      { code: 'FOREIGN_KEY_VIOLATION' }
    );
  }
  if (code === 'ER_DATA_TOO_LONG' || errno === 1406) {
    return createHttpError(
      400,
      `No se pudo ${context} porque uno de los textos excede la longitud máxima permitida.`,
      { code: 'DATA_TOO_LONG' }
    );
  }
  if (code === 'ER_WARN_DATA_OUT_OF_RANGE' || errno === 1264) {
    return createHttpError(
      400,
      `No se pudo ${context} porque una cantidad excede el rango numérico permitido.`,
      { code: 'OUT_OF_RANGE' }
    );
  }
  if (
    code === 'ER_TRUNCATED_WRONG_VALUE' ||
    code === 'ER_TRUNCATED_WRONG_VALUE_FOR_FIELD' ||
    code === 'ER_WRONG_VALUE' ||
    errno === 1292 ||
    errno === 1366
  ) {
    return createHttpError(
      400,
      `No se pudo ${context} debido a un formato inválido de fecha o número.`,
      { code: 'INVALID_DATA_FORMAT' }
    );
  }
  if (code === 'ER_LOCK_DEADLOCK' || code === 'ER_LOCK_WAIT_TIMEOUT' || errno === 1213 || errno === 1205) {
    return createHttpError(
      503,
      `La base de datos estaba ocupada al ${context}. Intenta guardar nuevamente.`,
      { code: 'DB_BUSY' }
    );
  }
  return error;
}

async function validateCatalogReferences(
  conn,
  { menus = [], items = [] },
  { autoCleanDeletedOptionals = false } = {}
) {
  const missingMenus = [];
  const missingIngredientes = [];
  const missingOpciones = [];
  const mismatchedOpciones = [];

  const uniqueMenuIds = [...new Set(menus.map((m) => m.menu_id).filter(Boolean))];
  if (uniqueMenuIds.length > 0) {
    const placeholders = uniqueMenuIds.map(() => '?').join(',');
    const [existingMenus] = await conn.query(
      `SELECT id FROM cat_menus WHERE id IN (${placeholders})`,
      uniqueMenuIds
    );
    const validMenuSet = new Set(existingMenus.map((r) => Number(r.id)));
    const seenMissingMenu = new Set();
    for (const m of menus) {
      if (m.menu_id && !validMenuSet.has(Number(m.menu_id)) && !seenMissingMenu.has(m.menu_id)) {
        seenMissingMenu.add(m.menu_id);
        missingMenus.push({
          id: m.menu_id,
          nombre: m.menu_nombre || null,
          fecha_evento: m.fecha_evento || null,
        });
      }
    }
  }

  const uniqueIngIds = [...new Set(items.map((it) => it.ingrediente_id).filter(Boolean))];
  let validIngSet = new Set();
  if (uniqueIngIds.length > 0) {
    const placeholders = uniqueIngIds.map(() => '?').join(',');
    const [existingIngs] = await conn.query(
      `SELECT id FROM cat_ingredientes WHERE id IN (${placeholders})`,
      uniqueIngIds
    );
    validIngSet = new Set(existingIngs.map((r) => Number(r.id)));
    const seenMissingIng = new Set();
    for (const it of items) {
      if (!validIngSet.has(Number(it.ingrediente_id)) && !seenMissingIng.has(it.ingrediente_id)) {
        seenMissingIng.add(it.ingrediente_id);
        missingIngredientes.push({
          id: it.ingrediente_id,
          nombre: it.ingrediente_nombre || null,
          fecha_evento: it.fecha_evento || null,
        });
      }
    }
  }

  const uniqueOpcIds = [...new Set(items.map((it) => it.opcion_id).filter(Boolean))];
  if (uniqueOpcIds.length > 0) {
    const placeholders = uniqueOpcIds.map(() => '?').join(',');
    const [existingOpcs] = await conn.query(
      `SELECT id, ingrediente_id, nombre_opcion FROM cat_opciones_ingrediente WHERE id IN (${placeholders})`,
      uniqueOpcIds
    );
    const opcMap = new Map(existingOpcs.map((r) => [Number(r.id), r]));
    const seenMissingOpc = new Set();
    const seenMismatchOpc = new Set();
    for (const it of items) {
      if (!it.opcion_id) continue;
      const opcRow = opcMap.get(Number(it.opcion_id));
      if (!opcRow) {
        if (!seenMissingOpc.has(it.opcion_id)) {
          seenMissingOpc.add(it.opcion_id);
          missingOpciones.push({
            id: it.opcion_id,
            nombre: it.opcion_nombre || null,
            ingrediente_id: it.ingrediente_id,
            ingrediente_nombre: it.ingrediente_nombre || null,
            fecha_evento: it.fecha_evento || null,
          });
        }
      } else if (
        validIngSet.has(Number(it.ingrediente_id)) &&
        Number(opcRow.ingrediente_id) !== Number(it.ingrediente_id)
      ) {
        const key = `${it.ingrediente_id}:${it.opcion_id}`;
        if (!seenMismatchOpc.has(key)) {
          seenMismatchOpc.add(key);
          mismatchedOpciones.push({
            id: it.opcion_id,
            nombre: it.opcion_nombre || opcRow.nombre_opcion || null,
            ingrediente_id: it.ingrediente_id,
            ingrediente_nombre: it.ingrediente_nombre || null,
            fecha_evento: it.fecha_evento || null,
          });
        }
      }
    }
  }

  const blockingMenus = autoCleanDeletedOptionals ? [] : missingMenus;
  const blockingOpciones = autoCleanDeletedOptionals ? [] : missingOpciones;

  if (
    blockingMenus.length > 0 ||
    missingIngredientes.length > 0 ||
    blockingOpciones.length > 0 ||
    mismatchedOpciones.length > 0
  ) {
    const partes = [];
    if (missingIngredientes.length > 0) {
      const lista = missingIngredientes
        .map((x) => (x.nombre ? `"${x.nombre}" (#${x.id})` : `#${x.id}`))
        .join(', ');
      partes.push(`ingrediente(s) eliminado(s): ${lista}`);
    }
    if (blockingOpciones.length > 0) {
      const lista = blockingOpciones
        .map((x) => (x.nombre ? `"${x.nombre}" (#${x.id})` : `#${x.id}`))
        .join(', ');
      partes.push(`opción(es) eliminada(s): ${lista}`);
    }
    if (mismatchedOpciones.length > 0) {
      const lista = mismatchedOpciones
        .map((x) => (x.nombre ? `"${x.nombre}" (#${x.id})` : `#${x.id}`))
        .join(', ');
      partes.push(`opción(es) no corresponde(n) al ingrediente: ${lista}`);
    }
    if (blockingMenus.length > 0) {
      const lista = blockingMenus
        .map((x) => (x.nombre ? `"${x.nombre}" (#${x.id})` : `#${x.id}`))
        .join(', ');
      partes.push(`menú(s) eliminado(s): ${lista}`);
    }

    throw createHttpError(
      409,
      `No se puede guardar el informe porque contiene referencias que ya no existen en el catálogo (${partes.join('; ')}). Quita o actualiza esos elementos e intenta nuevamente.`,
      {
        code: 'CATALOG_REFERENCE_INVALID',
        details: {
          missingMenus: blockingMenus,
          missingIngredientes,
          missingOpciones: blockingOpciones,
          mismatchedOpciones,
        },
      }
    );
  }

  return {
    cleanedMenus: autoCleanDeletedOptionals ? missingMenus : [],
    cleanedOpciones: autoCleanDeletedOptionals ? missingOpciones : [],
  };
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

function parseDiaMontajeSafe(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return { _legacyText: String(raw) };
  }
}

function extractDiaSalonNorm(row) {
  const parsed = parseDiaMontajeSafe(row?.descripcion_montaje);
  const direct = String(parsed?.salon || '').trim();
  if (direct) return direct.toLowerCase();
  if (Array.isArray(parsed?.montajes)) {
    const firstSalon = parsed.montajes.map((m) => String(m?.salon || '').trim()).find(Boolean);
    if (firstSalon) return firstSalon.toLowerCase();
  }
  return '';
}

function diaRowHasContent(row) {
  if (!row) return false;
  if (row.menu_id !== null && row.menu_id !== undefined) return true;
  if (String(row.comentario_menu || '').trim().length > 0) return true;
  if (Number(row.items_count || 0) > 0) return true;
  const rawDesc = String(row.descripcion_montaje || '').trim();
  if (!rawDesc) return false;
  if (!rawDesc.startsWith('{')) return true;
  const parsed = parseDiaMontajeSafe(rawDesc);
  if (Array.isArray(parsed?.items_tiempo_comida) && parsed.items_tiempo_comida.length > 0) return true;
  if (Array.isArray(parsed?.montajes)) {
    const hasMontajeData = parsed.montajes.some((m) =>
      Boolean(
        String(m?.tipo_montaje || '').trim() ||
        String(m?.equipo_necesario || '').trim() ||
        String(m?.manteleria || '').trim() ||
        String(m?.mesas || '').trim() ||
        String(m?.sillas || '').trim() ||
        String(m?.cristaleria || '').trim() ||
        String(m?.observaciones || '').trim() ||
        (m?.num_personas && Number(m.num_personas) > 0)
      )
    );
    if (hasMontajeData) return true;
  }
  return Boolean(
    String(parsed?.tipo_montaje || '').trim() ||
    String(parsed?.equipo_necesario || '').trim() ||
    String(parsed?.manteleria || '').trim() ||
    String(parsed?.mesas || '').trim() ||
    String(parsed?.sillas || '').trim() ||
    String(parsed?.cristaleria || '').trim() ||
    String(parsed?.observaciones || '').trim() ||
    (parsed?.num_personas && Number(parsed.num_personas) > 0)
  );
}

async function updateTargetDiaMontaje(
  conn,
  informeId,
  { diaId, sourceFecha, sourceSalon, targetFecha, targetSalon, targetHorario, targetPax }
) {
  const [dias] = await conn.query(
    `SELECT id,
            DATE_FORMAT(fecha_evento, '%Y-%m-%d') AS fecha_iso,
            menu_id,
            comentario_menu,
            descripcion_montaje,
            (SELECT COUNT(*) FROM informe_dia_menu_detalle m WHERE m.dia_id = informe_dias_detalle.id) AS items_count
     FROM informe_dias_detalle
     WHERE informe_id = ?
     ORDER BY fecha_evento ASC, id ASC`,
    [informeId]
  );

  if (!Array.isArray(dias) || dias.length === 0) return null;

  const cleanSourceFecha = sourceFecha ? String(sourceFecha).slice(0, 10) : '';
  const cleanSourceSalon = sourceSalon ? String(sourceSalon).trim().toLowerCase() : '';
  const cleanTargetFecha = targetFecha && /^\d{4}-\d{2}-\d{2}$/.test(String(targetFecha).slice(0, 10))
    ? String(targetFecha).slice(0, 10)
    : '';
  const cleanTargetSalon = targetSalon ? String(targetSalon).trim().toLowerCase() : '';

  let targetDia = null;
  if (diaId !== null && diaId !== undefined && String(diaId).trim() !== '') {
    targetDia = dias.find((d) => Number(d.id) === Number(diaId));
  }
  if (!targetDia && cleanSourceFecha && cleanSourceSalon) {
    targetDia = dias.find(
      (d) => d.fecha_iso === cleanSourceFecha && extractDiaSalonNorm(d) === cleanSourceSalon
    );
  }
  if (!targetDia && cleanSourceFecha) {
    targetDia = dias.find((d) => d.fecha_iso === cleanSourceFecha);
  }
  if (!targetDia && cleanSourceSalon) {
    targetDia = dias.find((d) => extractDiaSalonNorm(d) === cleanSourceSalon);
  }
  if (!targetDia) {
    targetDia =
      dias.find((d) => {
        const sameDate = cleanTargetFecha ? d.fecha_iso === cleanTargetFecha : false;
        const sameSalon = cleanTargetSalon ? extractDiaSalonNorm(d) === cleanTargetSalon : false;
        return !(sameDate && sameSalon);
      }) || dias[0];
  }

  if (!targetDia) return null;

  const newFecha = cleanTargetFecha || targetDia.fecha_iso;
  const effectiveTargetSalonNorm = cleanTargetSalon || extractDiaSalonNorm(targetDia);

  // Protección contra colisiones en el destino:
  // - Si otra fila ya tiene menú/montaje en la misma fecha + salón destino -> 409 Conflict
  // - Si otra fila está vacía (placeholder) en el destino -> eliminarla para no duplicar
  const collidingRows = dias.filter((d) => {
    if (Number(d.id) === Number(targetDia.id)) return false;
    if (d.fecha_iso !== newFecha) return false;
    const rowSalon = extractDiaSalonNorm(d);
    if (!effectiveTargetSalonNorm) return true;
    return !rowSalon || rowSalon === effectiveTargetSalonNorm;
  });

  for (const col of collidingRows) {
    if (diaRowHasContent(col)) {
      throw createHttpError(
        409,
        `Ya existe contenido guardado para ${newFecha}${targetSalon ? ` (${targetSalon})` : ''}. Edita o vacía ese día destino antes de reasignar.`
      );
    }
    await conn.query('DELETE FROM informe_dias_detalle WHERE id = ? AND informe_id = ?', [
      col.id,
      informeId,
    ]);
  }

  const parsed = parseDiaMontajeSafe(targetDia.descripcion_montaje);
  delete parsed._legacyText;

  const safeTargetPax =
    targetPax !== null && targetPax !== undefined && Number(targetPax) > 0
      ? String(Math.round(Number(targetPax)))
      : null;

  parsed._v = 2;
  if (targetSalon) parsed.salon = targetSalon;
  if (targetHorario) parsed.horario = targetHorario;
  if (Array.isArray(parsed.montajes) && parsed.montajes.length > 0) {
    parsed.montajes.forEach((m) => {
      if (targetSalon) m.salon = targetSalon;
      if (targetHorario) m.horario = targetHorario;
      if (safeTargetPax) m.num_personas = safeTargetPax;
    });
  } else if (targetSalon) {
    parsed.montajes = [
      {
        salon: targetSalon,
        horario: targetHorario || '',
        tipo: 'Personalizado',
        ...(safeTargetPax ? { num_personas: safeTargetPax } : {}),
      },
    ];
  }

  await conn.query(
    'UPDATE informe_dias_detalle SET fecha_evento = ?, descripcion_montaje = ? WHERE id = ?',
    [newFecha, JSON.stringify(parsed), targetDia.id]
  );

  return {
    movedDiaId: targetDia.id,
    newFecha,
    targetSalon: parsed.salon || targetSalon || '',
    totalDias: dias.length,
  };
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
      `SELECT Idocupacion, FechaEvento, Salon, Pax, HoraI, HoraF, NoDoc, SalonPrincipal, EsPrincipal
       FROM tbl_seguimientocotizaciones
       WHERE Idocupacion = ? OR Idocupacion = ? OR REPLACE(Idocupacion, '#', '') = ?
          OR Idocupacion = ? OR Idocupacion LIKE CONCAT(?, '_%')`,
      [currentInf.id_ocupacion, cleanOcupacionId, cleanOcupacionId, baseId, baseId]
    );

    const principalSlot =
      seriesSlots.find((s) => Number(s.EsPrincipal || 0) === 1) ||
      seriesSlots.find(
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

export async function saveInformeCompleto(
  { id_ocupacion, source_informe_id = null, dias = [] },
  userId = null
) {
  const idOcupacion = String(id_ocupacion || '').trim();
  if (!idOcupacion) {
    throw createHttpError(400, 'El id_ocupacion es obligatorio');
  }
  if (!Array.isArray(dias) || dias.length === 0) {
    throw createHttpError(400, 'Debes incluir al menos un día con fecha válida para guardar el informe');
  }

  const normalizedSourceId = parsePositiveIntValue(source_informe_id, 'source_informe_id', {
    nullable: true,
  });

  const normalizedDias = dias.map((dia, diaIndex) => {
    const fechaEvento = toIsoDate(dia.fecha_evento);
    if (!fechaEvento || !isValidIsoCalendarDate(fechaEvento)) {
      throw createHttpError(400, `La fecha del día #${diaIndex + 1} no es válida`);
    }
    const menuId = parsePositiveIntValue(dia.menu_id, `dias[${diaIndex}].menu_id`, {
      nullable: true,
    });
    const descMontaje =
      dia.descripcion_montaje === null || dia.descripcion_montaje === undefined
        ? null
        : typeof dia.descripcion_montaje === 'string'
          ? dia.descripcion_montaje
          : JSON.stringify(dia.descripcion_montaje);
    const comentarioMenu =
      dia.comentario_menu && String(dia.comentario_menu).trim().length > 0
        ? String(dia.comentario_menu)
        : null;
    const rawItems = Array.isArray(dia.items) ? dia.items : [];
    const items = rawItems.map((it, idx) => ({
      ...normalizeMenuDetalleItem(it, idx),
      fecha_evento: fechaEvento,
    }));

    return {
      fecha_evento: fechaEvento,
      menu_id: menuId,
      menu_nombre: dia.menu_nombre ? String(dia.menu_nombre).trim() : null,
      descripcion_montaje: descMontaje,
      comentario_menu: comentarioMenu,
      items,
    };
  });

  const allMenusToCheck = normalizedDias
    .filter((d) => d.menu_id !== null)
    .map((d) => ({
      menu_id: d.menu_id,
      menu_nombre: d.menu_nombre,
      fecha_evento: d.fecha_evento,
    }));
  const allItemsToCheck = normalizedDias.flatMap((d) => d.items);

  const baseId = stripSlotSuffix(idOcupacion);
  const conn = await pool.getConnection();
  let informeId;
  let nextVersion;
  const createdDias = [];
  let totalItems = 0;
  let imagenesCopiadas = 0;
  let cleanedReferences = { menus: [], opciones: [] };

  try {
    await conn.beginTransaction();

    // 1. Pre-validar integridad referencial del catálogo ANTES de crear versión o días.
    //    Menús y opciones opcionales que fueron eliminados del catálogo en versiones previas
    //    se limpian automáticamente a NULL para no bloquear el guardado; ingredientes inexistentes
    //    o opciones que pertenecen a otro ingrediente siguen bloqueando con 409.
    const validationRes = await validateCatalogReferences(
      conn,
      {
        menus: allMenusToCheck,
        items: allItemsToCheck,
      },
      { autoCleanDeletedOptionals: true }
    );
    cleanedReferences = {
      menus: validationRes.cleanedMenus || [],
      opciones: validationRes.cleanedOpciones || [],
    };
    if (cleanedReferences.menus.length > 0) {
      const missingMenuSet = new Set(cleanedReferences.menus.map((m) => Number(m.id)));
      for (const dia of normalizedDias) {
        if (dia.menu_id !== null && missingMenuSet.has(Number(dia.menu_id))) {
          dia.menu_id = null;
        }
      }
    }
    if (cleanedReferences.opciones.length > 0) {
      const missingOpcSet = new Set(cleanedReferences.opciones.map((o) => Number(o.id)));
      for (const dia of normalizedDias) {
        for (const item of dia.items) {
          if (item.opcion_id !== null && missingOpcSet.has(Number(item.opcion_id))) {
            item.opcion_id = null;
          }
        }
      }
    }

    // 2. Calcular nueva versión con bloqueo FOR UPDATE para evitar colisiones concurrentes
    const [existing] = await conn.query(
      'SELECT COALESCE(MAX(version), 0) AS max_ver FROM informes_eventos WHERE id_ocupacion = ? OR id_ocupacion = ? OR id_ocupacion LIKE CONCAT(?, "_%") FOR UPDATE',
      [idOcupacion, baseId, baseId]
    );
    nextVersion = (existing[0]?.max_ver || 0) + 1;

    const [infResult] = await conn.query(
      'INSERT INTO informes_eventos (id_ocupacion, version) VALUES (?, ?)',
      [idOcupacion, nextVersion]
    );
    informeId = infResult.insertId;

    // 3. Insertar todos los días y sus ítems secuencialmente dentro de la misma transacción
    for (const dia of normalizedDias) {
      const [diaResult] = await conn.query(
        'INSERT INTO informe_dias_detalle (informe_id, fecha_evento, menu_id, descripcion_montaje, comentario_menu) VALUES (?, ?, ?, ?, ?)',
        [
          informeId,
          dia.fecha_evento,
          dia.menu_id,
          dia.descripcion_montaje,
          dia.comentario_menu,
        ]
      );
      const diaId = diaResult.insertId;
      let itemsInsertados = 0;

      if (dia.items.length > 0) {
        const values = dia.items.map((item) => [
          diaId,
          item.menu_item_id,
          item.ingrediente_id,
          item.opcion_id,
          item.metodo_preparacion,
          item.cantidad_total,
          item.notas,
        ]);
        const [itemsResult] = await conn.query(
          'INSERT INTO informe_dia_menu_detalle (dia_id, menu_item_id, ingrediente_id, opcion_id, metodo_preparacion, cantidad_total, notas) VALUES ?',
          [values]
        );
        itemsInsertados = itemsResult.affectedRows || dia.items.length;
        totalItems += itemsInsertados;
      }

      createdDias.push({
        id: diaId,
        informe_id: informeId,
        fecha_evento: dia.fecha_evento,
        menu_id: dia.menu_id,
        descripcion_montaje: dia.descripcion_montaje,
        comentario_menu: dia.comentario_menu,
        items_insertados: itemsInsertados,
      });
    }

    // 4. Copiar imágenes de la versión origen dentro de la misma transacción (sin re-subir Base64 desde el cliente)
    if (normalizedSourceId && Number(normalizedSourceId) !== Number(informeId)) {
      const [srcRows] = await conn.query('SELECT id FROM informes_eventos WHERE id = ?', [
        normalizedSourceId,
      ]);
      if (srcRows.length > 0) {
        const [imgCopyRes] = await conn.query(
          `INSERT INTO informe_imagenes (informe_id, dia_id, url, descripcion)
           SELECT ?, NULL, url, descripcion
           FROM informe_imagenes
           WHERE informe_id = ?
           ORDER BY created_at ASC, id ASC`,
          [informeId, normalizedSourceId]
        );
        imagenesCopiadas = imgCopyRes.affectedRows || 0;
      }
    }

    await conn.commit();
  } catch (error) {
    try {
      await conn.rollback();
    } catch {
      // ignore rollback error
    }
    throw mapDatabaseWriteError(error, 'guardar el informe completo');
  } finally {
    conn.release();
  }

  try {
    await pool.query(
      'INSERT INTO informe_historial (informe_id, usuario_id, accion, descripcion) VALUES (?, ?, ?, ?)',
      [informeId, userId, 'CREAR_VERSION', `Se creó la versión ${nextVersion}`]
    );
  } catch {
    // no crítico
  }

  return {
    id: informeId,
    id_ocupacion: idOcupacion,
    version: nextVersion,
    total_dias: createdDias.length,
    total_items: totalItems,
    imagenes_copiadas: imagenesCopiadas,
    cleaned_references: cleanedReferences,
    dias: createdDias,
  };
}

export async function createInformeDia({
  informe_id,
  fecha_evento,
  menu_id,
  descripcion_montaje,
  comentario_menu,
}) {
  const informeIdNum = parsePositiveIntValue(informe_id, 'informe_id');
  const menuIdNum = parsePositiveIntValue(menu_id, 'menu_id', { nullable: true });
  const fechaIso = toIsoDate(fecha_evento);
  if (!fechaIso || !isValidIsoCalendarDate(fechaIso)) {
    throw createHttpError(400, 'fecha_evento debe tener formato válido YYYY-MM-DD');
  }
  const descStr =
    descripcion_montaje === null || descripcion_montaje === undefined
      ? null
      : typeof descripcion_montaje === 'string'
        ? descripcion_montaje
        : JSON.stringify(descripcion_montaje);

  const [infRows] = await pool.query('SELECT id, id_ocupacion FROM informes_eventos WHERE id = ?', [
    informeIdNum,
  ]);
  if (infRows.length === 0) {
    throw createHttpError(404, 'El informe especificado no existe');
  }

  if (menuIdNum !== null) {
    const [menuRows] = await pool.query('SELECT id FROM cat_menus WHERE id = ?', [menuIdNum]);
    if (menuRows.length === 0) {
      throw createHttpError(
        409,
        `El menú asignado (#${menuIdNum}) ya no existe en el catálogo.`,
        { code: 'CATALOG_REFERENCE_INVALID', details: { missingMenus: [{ id: menuIdNum }] } }
      );
    }
  }

  try {
    const [result] = await pool.query(
      'INSERT INTO informe_dias_detalle (informe_id, fecha_evento, menu_id, descripcion_montaje, comentario_menu) VALUES (?, ?, ?, ?, ?)',
      [informeIdNum, fechaIso, menuIdNum, descStr, comentario_menu || null]
    );

    return {
      diaData: {
        id: result.insertId,
        informe_id: informeIdNum,
        fecha_evento: fechaIso,
        menu_id: menuIdNum,
        descripcion_montaje: descStr,
        comentario_menu: comentario_menu || null,
      },
      idOcupacion: infRows[0]?.id_ocupacion || null,
    };
  } catch (error) {
    throw mapDatabaseWriteError(error, 'crear el día del informe');
  }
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
  const diaIdNum = parsePositiveIntValue(diaId, 'dia_id');
  if (!Array.isArray(items)) {
    throw createHttpError(400, 'Se requiere un arreglo "items"');
  }

  const normalizedItems = items.map((it, idx) => normalizeMenuDetalleItem(it, idx));

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [diaRows] = await conn.query(
      'SELECT id FROM informe_dias_detalle WHERE id = ? FOR UPDATE',
      [diaIdNum]
    );
    if (diaRows.length === 0) {
      throw createHttpError(404, `El día del informe (#${diaIdNum}) no existe`);
    }

    // Validar catálogo ANTES de borrar los ítems existentes del día
    if (normalizedItems.length > 0) {
      await validateCatalogReferences(conn, { items: normalizedItems });
    }

    await conn.query('DELETE FROM informe_dia_menu_detalle WHERE dia_id = ?', [diaIdNum]);

    if (normalizedItems.length === 0) {
      await conn.commit();
      return { insertados: 0, created: false };
    }

    const values = normalizedItems.map((item) => [
      diaIdNum,
      item.menu_item_id,
      item.ingrediente_id,
      item.opcion_id,
      item.metodo_preparacion,
      item.cantidad_total,
      item.notas,
    ]);

    const [result] = await conn.query(
      'INSERT INTO informe_dia_menu_detalle (dia_id, menu_item_id, ingrediente_id, opcion_id, metodo_preparacion, cantidad_total, notas) VALUES ?',
      [values]
    );

    await conn.commit();
    return { insertados: result.affectedRows, created: true };
  } catch (error) {
    try {
      await conn.rollback();
    } catch {
      // ignore rollback error
    }
    throw mapDatabaseWriteError(error, 'guardar detalle del día');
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
  {
    targetSlotId,
    targetSalon,
    targetHorario,
    targetFecha,
    targetPax,
    sourceFecha,
    sourceSalon,
    diaId,
    updateDayContent = true,
  },
  userId = null
) {
  const cleanSlotId = String(targetSlotId).replace(/^#/, '').trim();

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [infRows] = await conn.query(
      `SELECT id, id_ocupacion
       FROM informes_eventos
       WHERE (id = ? OR id_ocupacion = ? OR REPLACE(id_ocupacion, '#', '') = ?)
         AND deleted_at IS NULL
       ORDER BY (id = ?) DESC, version DESC, id DESC
       LIMIT 1`,
      [id, id, id, id]
    );
    if (infRows.length === 0) {
      throw createHttpError(404, 'Informe no encontrado');
    }

    const currentInf = infRows[0];

    // Consultar datos reales del slot destino en eventos para mantener PAX/fecha/salón/horario exactos
    let resolvedSalon = targetSalon || null;
    let resolvedHorario = targetHorario || null;
    let resolvedFecha = targetFecha || null;
    let resolvedPax = targetPax ?? null;
    try {
      const [slotRows] = await conn.query(
        `SELECT nombre_salon,
                DATE_FORMAT(fecha_evento, '%Y-%m-%d') AS fecha_iso,
                hora_inicio,
                hora_fin,
                COALESCE(slot_pax, pax) AS effective_pax
         FROM eventos
         WHERE id = ?
         LIMIT 1`,
        [cleanSlotId]
      );
      if (slotRows && slotRows.length > 0) {
        const sr = slotRows[0];
        if (updateDayContent) {
          if (!resolvedSalon && sr.nombre_salon) resolvedSalon = sr.nombre_salon;
          if (!resolvedFecha && sr.fecha_iso) resolvedFecha = sr.fecha_iso;
          if (!resolvedHorario && sr.hora_inicio) {
            const hi = String(sr.hora_inicio).slice(0, 5);
            const hf = sr.hora_fin ? String(sr.hora_fin).slice(0, 5) : '';
            resolvedHorario = hf ? `${hi} - ${hf}` : hi;
          }
          if ((resolvedPax === null || resolvedPax === undefined || Number(resolvedPax) <= 0) && sr.effective_pax) {
            resolvedPax = Number(sr.effective_pax);
          }
        }
      }
    } catch {
      // no crítico si el lookup puntual falla
    }

    await conn.query('UPDATE informes_eventos SET id_ocupacion = ? WHERE id = ?', [
      cleanSlotId,
      currentInf.id,
    ]);

    const moveResult = updateDayContent
      ? await updateTargetDiaMontaje(conn, currentInf.id, {
          diaId,
          sourceFecha,
          sourceSalon,
          targetFecha: resolvedFecha,
          targetSalon: resolvedSalon,
          targetHorario: resolvedHorario,
          targetPax: resolvedPax,
        })
      : null;

    try {
      await conn.query(
        'INSERT INTO informe_historial (informe_id, usuario_id, accion, descripcion) VALUES (?, ?, ?, ?)',
        [
          currentInf.id,
          userId,
          'REASIGNAR_SALON',
          `Día${moveResult?.movedDiaId ? ` #${moveResult.movedDiaId}` : ''} reasignado a ${cleanSlotId}${resolvedFecha ? ` · ${resolvedFecha}` : ''}${resolvedSalon ? ` (${resolvedSalon})` : ''}`,
        ]
      );
    } catch {
      // no crítico
    }

    await conn.commit();

    return {
      informeId: currentInf.id,
      movedDiaId: moveResult?.movedDiaId || (diaId ? Number(diaId) : null),
      targetSlotId: cleanSlotId,
      targetSalon: moveResult?.targetSalon || resolvedSalon,
      targetHorario: resolvedHorario,
      targetFecha: moveResult?.newFecha || resolvedFecha,
      targetPax: resolvedPax,
    };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}
