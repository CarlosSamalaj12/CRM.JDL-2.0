import pool from '../config/db.js';

const MAX_DECIMAL_12_2 = 9999999999.99;
const MAX_INT_32 = 2147483647;

function createHttpError(status, message, extra = null) {
  const err = new Error(message);
  err.status = status;
  if (extra?.code) err.code = extra.code;
  if (extra) err.extra = extra;
  return err;
}

const str = (val) => String(val ?? '').trim();

function strMax(val, maxLen) {
  const clean = str(val);
  if (!clean) return null;
  return clean.length > maxLen ? clean.slice(0, maxLen) : clean;
}

function safeFiniteNumber(val, { min = 0, max = MAX_DECIMAL_12_2, fallback = 0 } = {}) {
  if (val === null || val === undefined || val === '') return fallback;
  const num = typeof val === 'number' ? val : Number(String(val).replace(/,/g, '').trim());
  if (!Number.isFinite(num)) return fallback;
  const clamped = Math.min(max, Math.max(min, num));
  return Math.round(clamped * 100) / 100;
}

function safeIntOrNull(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return null;
    return Math.min(MAX_INT_32, Math.max(0, Math.round(val)));
  }
  const raw = String(val).trim();
  if (!raw) return null;
  const direct = Number(raw);
  if (Number.isFinite(direct)) {
    return Math.min(MAX_INT_32, Math.max(0, Math.round(direct)));
  }
  const digitsMatch = raw.match(/\d+/);
  if (!digitsMatch) return null;
  const parsed = Number(digitsMatch[0]);
  if (!Number.isFinite(parsed)) return null;
  return Math.min(MAX_INT_32, Math.max(0, Math.round(parsed)));
}

function asDate(val) {
  if (!val) return null;
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return null;
    const yyyy = val.getFullYear();
    const mm = String(val.getMonth() + 1).padStart(2, '0');
    const dd = String(val.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  const s = String(val).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== m || dt.getUTCDate() !== d) {
    return null;
  }
  return s;
}

/**
 * Elimina campos pesados/duplicados (anticipos, Base64 de evidencias, historial de abonos,
 * plantillas y versiones anidadas) de un snapshot de versión antes de guardarlo en BD.
 */
export function sanitizeQuoteVersionSnapshot(v = {}) {
  if (!v || typeof v !== 'object') return {};
  const clean = { ...v };
  delete clean.versions;
  delete clean.advances;
  delete clean.advanceLogs;
  delete clean.contractTemplates;
  delete clean.catalogServices;
  delete clean.menuMontajeVersions;
  return clean;
}

/**
 * Normaliza y aligera la cotización para persistir en eventos.cotizacion_json y cotizaciones_evento.json_crudo.
 * Los anticipos se gestionan exclusivamente por sus endpoints atómicos en anticipos_evento / historial_anticipos.
 */
export function sanitizeQuoteForPersistence(q = {}) {
  if (!q || typeof q !== 'object') return {};
  const clean = { ...q };
  delete clean.advances;
  delete clean.advanceLogs;
  delete clean.contractTemplates;
  delete clean.catalogServices;

  if (Array.isArray(q.versions)) {
    const byVersion = new Map();
    for (const rawVer of q.versions) {
      if (!rawVer || typeof rawVer !== 'object') continue;
      const vNum = Math.max(1, safeIntOrNull(rawVer.version) || 1);
      byVersion.set(vNum, {
        ...sanitizeQuoteVersionSnapshot(rawVer),
        version: vNum,
      });
    }
    clean.versions = Array.from(byVersion.values()).sort(
      (a, b) => Number(a.version || 0) - Number(b.version || 0)
    );
  }

  return clean;
}

function mapQuoteDbError(err) {
  if (err?.status) return err;
  const code = err?.code || '';
  const errno = err?.errno;

  if (code === 'ER_NET_PACKET_TOO_LARGE' || errno === 1153 || errno === 2020) {
    return createHttpError(
      413,
      'La cotización excede el tamaño máximo permitido por la base de datos. Intenta guardar nuevamente para compactar versiones anteriores.',
      { code: 'PAYLOAD_TOO_LARGE' }
    );
  }
  if (code === 'ER_LOCK_DEADLOCK' || code === 'ER_LOCK_WAIT_TIMEOUT' || errno === 1213 || errno === 1205) {
    return createHttpError(
      503,
      'La base de datos estaba ocupada procesando otro cambio en esta reserva. Intenta guardar nuevamente.',
      { code: 'DB_BUSY' }
    );
  }
  if (code === 'ER_NO_REFERENCED_ROW_2' || code === 'ER_NO_REFERENCED_ROW' || errno === 1452) {
    return createHttpError(
      409,
      'No se pudo vincular la cotización porque la reserva origen ya no existe en el sistema.',
      { code: 'FOREIGN_KEY_VIOLATION' }
    );
  }
  if (
    code === 'ER_DATA_TOO_LONG' ||
    code === 'ER_TRUNCATED_WRONG_VALUE' ||
    code === 'ER_TRUNCATED_WRONG_VALUE_FOR_FIELD' ||
    code === 'ER_WARN_DATA_OUT_OF_RANGE' ||
    errno === 1406 ||
    errno === 1292 ||
    errno === 1366 ||
    errno === 1264
  ) {
    return createHttpError(
      400,
      'Uno de los campos de la cotización contiene un formato o longitud no válida para la base de datos.',
      { code: 'INVALID_QUOTE_DATA', detail: err?.sqlMessage || err?.message }
    );
  }
  return err;
}

export function computeQuoteFinancialTotals(q = {}) {
  const items = Array.isArray(q?.items) ? q.items : [];
  const rawSubtotal = items.reduce(
    (acc, x) => acc + safeFiniteNumber(x?.qty, { fallback: 0 }) * safeFiniteNumber(x?.price, { fallback: 0 }),
    0
  );
  const subtotal = safeFiniteNumber(rawSubtotal);
  const discountType =
    String(q?.discountType || 'AMOUNT').toUpperCase() === 'PERCENT' ? 'PERCENT' : 'AMOUNT';
  const discountValue = safeFiniteNumber(q?.discountValue, {
    min: 0,
    max: discountType === 'PERCENT' ? 100 : MAX_DECIMAL_12_2,
    fallback: 0,
  });
  const discountAmount =
    discountType === 'PERCENT'
      ? safeFiniteNumber(Math.min(subtotal, (subtotal * Math.min(100, discountValue)) / 100))
      : safeFiniteNumber(Math.min(subtotal, discountValue));
  const netSubtotal = safeFiniteNumber(Math.max(0, subtotal - discountAmount));

  const tipType =
    String(q?.tipType || 'PERCENT').toUpperCase() === 'AMOUNT' ? 'AMOUNT' : 'PERCENT';
  const tipValue = safeFiniteNumber(q?.tipValue, { min: 0, max: MAX_DECIMAL_12_2, fallback: 0 });
  const tipAmount =
    tipType === 'PERCENT'
      ? safeFiniteNumber((netSubtotal * tipValue) / 100)
      : safeFiniteNumber(tipValue);
  const total = safeFiniteNumber(Math.max(0, netSubtotal + tipAmount));
  const currentVersion = Math.max(1, safeIntOrNull(q?.version) || 1);

  return {
    items,
    subtotal,
    discountType,
    discountValue,
    discountAmount,
    netSubtotal,
    tipType,
    tipValue,
    tipAmount,
    total,
    currentVersion,
  };
}

const UPSERT_COTIZACION_WITH_TIP_SQL = `
  INSERT INTO cotizaciones_evento
    (id_evento, id_empresa, id_encargado, nombre_empresa, nombre_encargado, contacto, correo, facturar_a, direccion, tipo_evento, lugar, horario_texto, codigo, fecha_documento, telefono, nit, personas, fecha_evento, folio, fecha_fin, fecha_max_pago, tipo_pago, notas_internas, notas, version_actual, subtotal, descuento_tipo, descuento_valor, descuento_monto, propina_tipo, propina_valor, propina_monto, total_neto, cotizado_en_iso, json_crudo)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON DUPLICATE KEY UPDATE
    id_empresa = VALUES(id_empresa),
    id_encargado = VALUES(id_encargado),
    nombre_empresa = VALUES(nombre_empresa),
    nombre_encargado = VALUES(nombre_encargado),
    contacto = VALUES(contacto),
    correo = VALUES(correo),
    facturar_a = VALUES(facturar_a),
    direccion = VALUES(direccion),
    tipo_evento = VALUES(tipo_evento),
    lugar = VALUES(lugar),
    horario_texto = VALUES(horario_texto),
    codigo = VALUES(codigo),
    fecha_documento = VALUES(fecha_documento),
    telefono = VALUES(telefono),
    nit = VALUES(nit),
    personas = VALUES(personas),
    fecha_evento = VALUES(fecha_evento),
    folio = VALUES(folio),
    fecha_fin = VALUES(fecha_fin),
    fecha_max_pago = VALUES(fecha_max_pago),
    tipo_pago = VALUES(tipo_pago),
    notas_internas = VALUES(notas_internas),
    notas = VALUES(notas),
    version_actual = VALUES(version_actual),
    subtotal = VALUES(subtotal),
    descuento_tipo = VALUES(descuento_tipo),
    descuento_valor = VALUES(descuento_valor),
    descuento_monto = VALUES(descuento_monto),
    propina_tipo = VALUES(propina_tipo),
    propina_valor = VALUES(propina_valor),
    propina_monto = VALUES(propina_monto),
    total_neto = VALUES(total_neto),
    cotizado_en_iso = VALUES(cotizado_en_iso),
    json_crudo = VALUES(json_crudo)
`;

const UPSERT_COTIZACION_NO_TIP_SQL = `
  INSERT INTO cotizaciones_evento
    (id_evento, id_empresa, id_encargado, nombre_empresa, nombre_encargado, contacto, correo, facturar_a, direccion, tipo_evento, lugar, horario_texto, codigo, fecha_documento, telefono, nit, personas, fecha_evento, folio, fecha_fin, fecha_max_pago, tipo_pago, notas_internas, notas, version_actual, subtotal, descuento_tipo, descuento_valor, descuento_monto, total_neto, cotizado_en_iso, json_crudo)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON DUPLICATE KEY UPDATE
    id_empresa = VALUES(id_empresa),
    id_encargado = VALUES(id_encargado),
    nombre_empresa = VALUES(nombre_empresa),
    nombre_encargado = VALUES(nombre_encargado),
    contacto = VALUES(contacto),
    correo = VALUES(correo),
    facturar_a = VALUES(facturar_a),
    direccion = VALUES(direccion),
    tipo_evento = VALUES(tipo_evento),
    lugar = VALUES(lugar),
    horario_texto = VALUES(horario_texto),
    codigo = VALUES(codigo),
    fecha_documento = VALUES(fecha_documento),
    telefono = VALUES(telefono),
    nit = VALUES(nit),
    personas = VALUES(personas),
    fecha_evento = VALUES(fecha_evento),
    folio = VALUES(folio),
    fecha_fin = VALUES(fecha_fin),
    fecha_max_pago = VALUES(fecha_max_pago),
    tipo_pago = VALUES(tipo_pago),
    notas_internas = VALUES(notas_internas),
    notas = VALUES(notas),
    version_actual = VALUES(version_actual),
    subtotal = VALUES(subtotal),
    descuento_tipo = VALUES(descuento_tipo),
    descuento_valor = VALUES(descuento_valor),
    descuento_monto = VALUES(descuento_monto),
    total_neto = VALUES(total_neto),
    cotizado_en_iso = VALUES(cotizado_en_iso),
    json_crudo = VALUES(json_crudo)
`;

function buildCotizacionParams(baseId, qClean, quoteJson, totals, includeTip) {
  const baseFields = [
    baseId,
    strMax(qClean.companyId, 200),
    strMax(qClean.managerId, 200),
    strMax(qClean.companyName, 200),
    strMax(qClean.managerName, 200),
    strMax(qClean.contact, 200),
    strMax(qClean.email, 200),
    strMax(qClean.billTo, 220),
    strMax(qClean.address, 300),
    strMax(qClean.eventType, 120),
    strMax(qClean.venue, 160),
    strMax(qClean.schedule, 180),
    strMax(qClean.code, 120),
    asDate(qClean.docDate),
    strMax(qClean.phone, 80),
    strMax(qClean.nit, 64),
    safeIntOrNull(qClean.people),
    asDate(qClean.eventDate),
    strMax(qClean.folio, 120),
    asDate(qClean.endDate),
    asDate(qClean.dueDate),
    strMax(qClean.paymentType, 120),
    str(qClean.internalNotes) || null,
    str(qClean.notes) || null,
    totals.currentVersion,
    safeFiniteNumber(totals.subtotal),
    strMax(totals.discountType, 12) || 'AMOUNT',
    safeFiniteNumber(totals.discountValue),
    safeFiniteNumber(totals.discountAmount),
  ];

  const quotedAtIso = strMax(qClean.quotedAt, 50);

  if (includeTip) {
    return [
      ...baseFields,
      strMax(totals.tipType, 12) || 'PERCENT',
      safeFiniteNumber(totals.tipValue),
      safeFiniteNumber(totals.tipAmount),
      safeFiniteNumber(totals.total),
      quotedAtIso,
      quoteJson,
    ];
  }

  return [
    ...baseFields,
    safeFiniteNumber(totals.total),
    quotedAtIso,
    quoteJson,
  ];
}

async function upsertCotizacionEvento(conn, baseId, qClean, quoteJson, totals) {
  const withTipParams = buildCotizacionParams(baseId, qClean, quoteJson, totals, true);
  try {
    await conn.query(UPSERT_COTIZACION_WITH_TIP_SQL, withTipParams);
  } catch (upsertErr) {
    if (upsertErr.code === 'ER_BAD_FIELD_ERROR' && String(upsertErr.message).includes('propina_')) {
      console.warn(
        '[updateEventQuote] Columnas de propina faltantes en cotizaciones_evento, ejecutando auto-migración...'
      );
      try {
        await conn.query(
          "ALTER TABLE cotizaciones_evento ADD COLUMN propina_tipo VARCHAR(12) NOT NULL DEFAULT 'PERCENT'"
        );
        await conn.query(
          'ALTER TABLE cotizaciones_evento ADD COLUMN propina_valor DECIMAL(12,2) NOT NULL DEFAULT 0'
        );
        await conn.query(
          'ALTER TABLE cotizaciones_evento ADD COLUMN propina_monto DECIMAL(12,2) NOT NULL DEFAULT 0'
        );
        await conn.query(UPSERT_COTIZACION_WITH_TIP_SQL, withTipParams);
      } catch {
        await conn.query(
          UPSERT_COTIZACION_NO_TIP_SQL,
          buildCotizacionParams(baseId, qClean, quoteJson, totals, false)
        );
      }
    } else {
      throw upsertErr;
    }
  }
}

async function upsertCotizacionVersiones(conn, baseId, versionRows, currentVersion) {
  if (versionRows.length === 0) return;

  // Evitar cuello de botella: consultar versiones ya almacenadas y escribir solo
  // la versión actual + cualquier versión histórica faltante (no reescribir 50+ filas intactas).
  const [existingVerRows] = await conn.query(
    'SELECT version_num FROM cotizacion_versiones_evento WHERE id_evento = ?',
    [baseId]
  );
  const existingVerSet = new Set(existingVerRows.map((r) => Number(r.version_num)));
  const rowsToWrite = versionRows.filter(
    (v) => Number(v.version) === Number(currentVersion) || !existingVerSet.has(Number(v.version))
  );
  if (rowsToWrite.length === 0) return;

  const vValues = [];
  const vParams = [];
  const fallbackValues = [];
  const fallbackParams = [];

  for (const v of rowsToWrite) {
    const cleanSnapshot = sanitizeQuoteVersionSnapshot(v.snapshot);
    const vTotals = computeQuoteFinancialTotals(cleanSnapshot);
    const snapshotJson = JSON.stringify({ ...cleanSnapshot, version: Number(v.version), versions: [] });
    const quotedAt = strMax(cleanSnapshot?.quotedAt || cleanSnapshot?.savedAt, 40);

    vValues.push('(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    vParams.push(
      baseId,
      Number(v.version),
      safeFiniteNumber(vTotals.subtotal),
      strMax(vTotals.discountType, 12) || 'AMOUNT',
      safeFiniteNumber(vTotals.discountValue),
      safeFiniteNumber(vTotals.discountAmount),
      strMax(vTotals.tipType, 12) || 'PERCENT',
      safeFiniteNumber(vTotals.tipValue),
      safeFiniteNumber(vTotals.tipAmount),
      safeFiniteNumber(vTotals.total),
      quotedAt,
      snapshotJson
    );

    fallbackValues.push('(?, ?, ?, ?, ?, ?, ?, ?, ?)');
    fallbackParams.push(
      baseId,
      Number(v.version),
      safeFiniteNumber(vTotals.subtotal),
      strMax(vTotals.discountType, 12) || 'AMOUNT',
      safeFiniteNumber(vTotals.discountValue),
      safeFiniteNumber(vTotals.discountAmount),
      safeFiniteNumber(vTotals.total),
      quotedAt,
      snapshotJson
    );
  }

  const withTipSql = `
    INSERT INTO cotizacion_versiones_evento
      (id_evento, version_num, subtotal, descuento_tipo, descuento_valor, descuento_monto, propina_tipo, propina_valor, propina_monto, total_neto, cotizado_en_iso, json_crudo)
    VALUES ${vValues.join(',')}
    ON DUPLICATE KEY UPDATE
      subtotal = VALUES(subtotal),
      descuento_tipo = VALUES(descuento_tipo),
      descuento_valor = VALUES(descuento_valor),
      descuento_monto = VALUES(descuento_monto),
      propina_tipo = VALUES(propina_tipo),
      propina_valor = VALUES(propina_valor),
      propina_monto = VALUES(propina_monto),
      total_neto = VALUES(total_neto),
      cotizado_en_iso = VALUES(cotizado_en_iso),
      json_crudo = VALUES(json_crudo)
  `;

  try {
    await conn.query(withTipSql, vParams);
  } catch (verErr) {
    if (verErr.code === 'ER_BAD_FIELD_ERROR' && String(verErr.message).includes('propina_')) {
      console.warn(
        '[updateEventQuote] Columnas de propina faltantes en cotizacion_versiones_evento, ejecutando auto-migración...'
      );
      try {
        await conn.query(
          "ALTER TABLE cotizacion_versiones_evento ADD COLUMN propina_tipo VARCHAR(12) NOT NULL DEFAULT 'PERCENT'"
        );
        await conn.query(
          'ALTER TABLE cotizacion_versiones_evento ADD COLUMN propina_valor DECIMAL(12,2) NOT NULL DEFAULT 0'
        );
        await conn.query(
          'ALTER TABLE cotizacion_versiones_evento ADD COLUMN propina_monto DECIMAL(12,2) NOT NULL DEFAULT 0'
        );
        await conn.query(withTipSql, vParams);
      } catch {
        await conn.query(
          `INSERT INTO cotizacion_versiones_evento
            (id_evento, version_num, subtotal, descuento_tipo, descuento_valor, descuento_monto, total_neto, cotizado_en_iso, json_crudo)
           VALUES ${fallbackValues.join(',')}
           ON DUPLICATE KEY UPDATE
             subtotal = VALUES(subtotal),
             descuento_tipo = VALUES(descuento_tipo),
             descuento_valor = VALUES(descuento_valor),
             descuento_monto = VALUES(descuento_monto),
             total_neto = VALUES(total_neto),
             cotizado_en_iso = VALUES(cotizado_en_iso),
             json_crudo = VALUES(json_crudo)`,
          fallbackParams
        );
      }
    } else {
      throw verErr;
    }
  }
}

export async function saveEventQuote(id, { quote, status } = {}) {
  if (!quote || typeof quote !== 'object') {
    throw createHttpError(400, 'Objeto quote requerido');
  }

  const rawId = str(id);
  if (!rawId) {
    throw createHttpError(400, 'ID de evento requerido');
  }

  const derivedBaseId = rawId.replace(/_(s|slot)\d+.*$/, '');
  const qClean = sanitizeQuoteForPersistence(quote);
  const totals = computeQuoteFinancialTotals(qClean);
  const { items, currentVersion } = totals;
  const quoteJson = JSON.stringify(qClean);

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    // 0. Verificar que la reserva exista en eventos antes de escribir cotizaciones_evento (evita error 500 de FK)
    const [eventRows] = await conn.query(
      `SELECT id, id_grupo
       FROM eventos
       WHERE id = ? OR id = ? OR id_grupo = ?
       ORDER BY (id = ?) DESC, (id = ?) DESC, id ASC
       LIMIT 1`,
      [derivedBaseId, rawId, derivedBaseId, derivedBaseId, rawId]
    );
    if (eventRows.length === 0) {
      throw createHttpError(
        404,
        'La reserva asociada a esta cotización ya no existe o fue eliminada.',
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    const baseId = str(eventRows[0].id) || derivedBaseId;
    const groupKey = str(eventRows[0].id_grupo) || baseId;

    // 1. Actualizar eventos: cotizacion_json ligero (sin advances/Base64/advanceLogs) y estado
    const hasIncomingItems = items.length > 0;
    const quoteExpr = hasIncomingItems
      ? '?'
      : `CASE
          WHEN eventos.cotizacion_json IS NOT NULL AND JSON_VALID(eventos.cotizacion_json) AND JSON_LENGTH(JSON_EXTRACT(eventos.cotizacion_json, '$.items')) > 0
            THEN eventos.cotizacion_json
          ELSE ?
        END`;

    if (status) {
      await conn.query(
        `UPDATE eventos SET cotizacion_json = ${quoteExpr}, estado = ?
         WHERE id = ? OR id_grupo = ? OR id LIKE CONCAT(?, '_%')`,
        [quoteJson, status, baseId, groupKey, baseId]
      );
    } else {
      await conn.query(
        `UPDATE eventos SET cotizacion_json = ${quoteExpr}
         WHERE id = ? OR id_grupo = ? OR id LIKE CONCAT(?, '_%')`,
        [quoteJson, baseId, groupKey, baseId]
      );
    }

    const [existingItems] = await conn.query(
      'SELECT id FROM items_cotizacion_evento WHERE id_evento = ?',
      [baseId]
    );
    const canOverwriteRelationalQuote = items.length > 0 || existingItems.length === 0;

    if (canOverwriteRelationalQuote) {
      // 2. UPSERT en cotizaciones_evento (con campos espejo acotados y json_crudo ligero)
      await upsertCotizacionEvento(conn, baseId, qClean, quoteJson, totals);

      // 3. Diff delete e inserción de ítems en items_cotizacion_evento
      const incomingItemIds = [];
      const itemParams = [];
      const itemPlaceholders = [];

      for (let idx = 0; idx < items.length; idx++) {
        const it = items[idx];
        const rowKey = str(it?.rowId) || `row_${idx + 1}`;
        const itemId = `${baseId.slice(0, 80)}__${rowKey.slice(0, 40)}__${idx + 1}`.slice(0, 200);
        const qtyVal = safeFiniteNumber(it?.qty, { fallback: 0 });
        const priceVal = safeFiniteNumber(it?.price, { fallback: 0 });
        const unitPriceVal = safeFiniteNumber(it?.unitPrice ?? it?.price, { fallback: priceVal });
        const lineTotalVal = safeFiniteNumber(qtyVal * priceVal);

        incomingItemIds.push(itemId);
        itemPlaceholders.push('(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        itemParams.push(
          itemId,
          baseId,
          strMax(it?.serviceId, 30),
          asDate(it?.serviceDate),
          qtyVal,
          priceVal,
          unitPriceVal,
          strMax(it?.quantityMode || 'MANUAL', 12) || 'MANUAL',
          lineTotalVal,
          str(it?.name || it?.description || '(sin nombre)'),
          str(it?.description) || null
        );
      }

      const incomingSet = new Set(incomingItemIds);
      const toDelete = existingItems.map((r) => String(r.id)).filter((eid) => !incomingSet.has(eid));

      if (toDelete.length > 0) {
        const placeholders = toDelete.map(() => '?').join(',');
        await conn.query(
          `DELETE FROM items_cotizacion_evento WHERE id_evento = ? AND id IN (${placeholders})`,
          [baseId, ...toDelete]
        );
      }

      if (itemPlaceholders.length > 0) {
        await conn.query(
          `INSERT INTO items_cotizacion_evento
            (id, id_evento, id_servicio, fecha_servicio, cantidad, precio, precio_unitario, modo_cantidad, total_linea, nombre, descripcion)
           VALUES ${itemPlaceholders.join(',')}
           ON DUPLICATE KEY UPDATE
             id_servicio = VALUES(id_servicio),
             fecha_servicio = VALUES(fecha_servicio),
             cantidad = VALUES(cantidad),
             precio = VALUES(precio),
             precio_unitario = VALUES(precio_unitario),
             modo_cantidad = VALUES(modo_cantidad),
             total_linea = VALUES(total_linea),
             nombre = VALUES(nombre),
             descripcion = VALUES(descripcion)`,
          itemParams
        );
      }

      // 4. Versiones: escribir solo la versión actual y versiones faltantes en cotizacion_versiones_evento
      const rawVersions = Array.isArray(qClean.versions) ? qClean.versions : [];
      const versionRows = [];
      for (const v of rawVersions) {
        if (!v || typeof v !== 'object') continue;
        const vNum = Math.max(1, safeIntOrNull(v.version) || 1);
        versionRows.push({
          version: vNum,
          snapshot: { ...sanitizeQuoteVersionSnapshot(v), version: vNum, versions: [] },
        });
      }
      if (!versionRows.some((x) => Number(x.version) === currentVersion)) {
        versionRows.push({
          version: currentVersion,
          snapshot: { ...sanitizeQuoteVersionSnapshot(qClean), version: currentVersion, versions: [] },
        });
      }
      versionRows.sort((a, b) => Number(a.version) - Number(b.version));

      await upsertCotizacionVersiones(conn, baseId, versionRows, currentVersion);
    }

    await conn.commit();

    // SINCRONIZAR ÚLTIMO CONTACTO EN POSIBLES VENTAS VINCULADAS (no bloqueante post-commit)
    pool
      .query(
        `UPDATE posibles_ventas
            SET primer_seguimiento_en = COALESCE(primer_seguimiento_en, CURRENT_TIMESTAMP),
                ultimo_seguimiento_en = CURRENT_TIMESTAMP
          WHERE evento_id IS NOT NULL
            AND (
              evento_id = ?
              OR evento_id = ?
              OR evento_id = SUBSTRING_INDEX(?, '_s', 1)
              OR SUBSTRING_INDEX(evento_id, '_s', 1) = ?
            )`,
        [rawId, baseId, rawId, baseId]
      )
      .catch(() => {});

    return { id: baseId, baseId, quote: qClean, status };
  } catch (err) {
    if (conn) {
      try {
        await conn.rollback();
      } catch {
        // ignore rollback error
      }
    }
    throw mapQuoteDbError(err);
  } finally {
    if (conn) conn.release();
  }
}
