import pool from '../config/db.js';

function createHttpError(status, message, extra = null) {
  const err = new Error(message);
  err.status = status;
  if (extra) err.extra = extra;
  return err;
}

const str = (val) => String(val || '').trim();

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
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

export function computeQuoteFinancialTotals(q = {}) {
  const items = Array.isArray(q?.items) ? q.items : [];
  const subtotal = items.reduce(
    (acc, x) => acc + Number(x?.qty || 0) * Number(x?.price || 0),
    0
  );
  const discountType =
    String(q?.discountType || 'AMOUNT').toUpperCase() === 'PERCENT' ? 'PERCENT' : 'AMOUNT';
  const discountValue = Math.max(0, Number(q?.discountValue || 0));
  const discountAmount =
    discountType === 'PERCENT'
      ? Math.max(0, Math.min(subtotal, (subtotal * Math.min(100, discountValue)) / 100))
      : Math.max(0, Math.min(subtotal, discountValue));
  const netSubtotal = Math.max(0, subtotal - discountAmount);

  const tipType =
    String(q?.tipType || 'PERCENT').toUpperCase() === 'AMOUNT' ? 'AMOUNT' : 'PERCENT';
  const tipValue = Math.max(0, Number(q?.tipValue || 0));
  const tipAmount =
    tipType === 'PERCENT'
      ? Math.round(((netSubtotal * tipValue) / 100) * 100) / 100
      : Math.round(tipValue * 100) / 100;
  const total = Math.max(0, netSubtotal + tipAmount);
  const currentVersion = Math.max(1, Number(q?.version || 1));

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

function buildCotizacionParams(baseId, q, totals, includeTip) {
  const baseFields = [
    baseId,
    str(q.companyId) || null,
    str(q.managerId) || null,
    str(q.companyName) || null,
    str(q.managerName) || null,
    str(q.contact) || null,
    str(q.email) || null,
    str(q.billTo) || null,
    str(q.address) || null,
    str(q.eventType) || null,
    str(q.venue) || null,
    str(q.schedule) || null,
    str(q.code) || null,
    asDate(q.docDate),
    str(q.phone) || null,
    str(q.nit) || null,
    q.people === null || q.people === undefined || q.people === ''
      ? null
      : Math.max(0, Number(q.people)),
    asDate(q.eventDate),
    str(q.folio) || null,
    asDate(q.endDate),
    asDate(q.dueDate),
    str(q.paymentType) || null,
    str(q.internalNotes) || null,
    str(q.notes) || null,
    totals.currentVersion,
    Number(totals.subtotal || 0),
    totals.discountType,
    Number(totals.discountValue || 0),
    Number(totals.discountAmount || 0),
  ];

  if (includeTip) {
    return [
      ...baseFields,
      totals.tipType,
      Number(totals.tipValue || 0),
      Number(totals.tipAmount || 0),
      Number(totals.total || 0),
      str(q.quotedAt) || null,
      JSON.stringify(q),
    ];
  }

  return [
    ...baseFields,
    Number(totals.total || 0),
    str(q.quotedAt) || null,
    JSON.stringify(q),
  ];
}

async function upsertCotizacionEvento(conn, baseId, q, totals) {
  const withTipParams = buildCotizacionParams(baseId, q, totals, true);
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
          buildCotizacionParams(baseId, q, totals, false)
        );
      }
    } else {
      throw upsertErr;
    }
  }
}

async function upsertCotizacionVersiones(conn, baseId, versionRows) {
  if (versionRows.length === 0) return;

  const vValues = [];
  const vParams = [];
  const fallbackValues = [];
  const fallbackParams = [];

  for (const v of versionRows) {
    const vTotals = computeQuoteFinancialTotals(v.snapshot);
    const snapshotJson = JSON.stringify(v.snapshot);
    const quotedAt = str(v.snapshot?.quotedAt) || null;

    vValues.push('(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    vParams.push(
      baseId,
      Number(v.version),
      Number(vTotals.subtotal || 0),
      vTotals.discountType,
      Number(vTotals.discountValue || 0),
      Number(vTotals.discountAmount || 0),
      vTotals.tipType,
      Number(vTotals.tipValue || 0),
      Number(vTotals.tipAmount || 0),
      Number(vTotals.total || 0),
      quotedAt,
      snapshotJson
    );

    fallbackValues.push('(?, ?, ?, ?, ?, ?, ?, ?, ?)');
    fallbackParams.push(
      baseId,
      Number(v.version),
      Number(vTotals.subtotal || 0),
      vTotals.discountType,
      Number(vTotals.discountValue || 0),
      Number(vTotals.discountAmount || 0),
      Number(vTotals.total || 0),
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

  const baseId = rawId.replace(/_(s|slot)\d+.*$/, '');
  const q = quote;
  const totals = computeQuoteFinancialTotals(q);
  const { items, currentVersion } = totals;

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    // 1. Actualizar eventos: cotizacion_json y estado (para baseId y slots)
    const quoteClean = { ...q, advances: undefined };
    const quoteJson = JSON.stringify(quoteClean);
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
        [quoteJson, status, baseId, baseId, baseId]
      );
    } else {
      await conn.query(
        `UPDATE eventos SET cotizacion_json = ${quoteExpr}
         WHERE id = ? OR id_grupo = ? OR id LIKE CONCAT(?, '_%')`,
        [quoteJson, baseId, baseId, baseId]
      );
    }

    const [existingItems] = await conn.query(
      'SELECT id FROM items_cotizacion_evento WHERE id_evento = ?',
      [baseId]
    );
    const canOverwriteRelationalQuote = items.length > 0 || existingItems.length === 0;

    if (canOverwriteRelationalQuote) {
      // 2. UPSERT en cotizaciones_evento (con auto-recuperación si MariaDB aún no tiene propina_*)
      await upsertCotizacionEvento(conn, baseId, q, totals);

      // 3. Diff delete e inserción de ítems en items_cotizacion_evento
      const incomingItemIds = [];
      const itemParams = [];
      const itemPlaceholders = [];

      for (let idx = 0; idx < items.length; idx++) {
        const it = items[idx];
        const rowKey = str(it?.rowId) || `row_${idx + 1}`;
        const itemId = `${baseId.slice(0, 80)}__${rowKey.slice(0, 40)}__${idx + 1}`.slice(0, 200);
        incomingItemIds.push(itemId);
        itemPlaceholders.push('(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        itemParams.push(
          itemId,
          baseId,
          str(it?.serviceId) || null,
          asDate(it?.serviceDate),
          Number(it?.qty || 0),
          Number(it?.price || 0),
          Number(it?.unitPrice || it?.price || 0),
          str(it?.quantityMode || 'MANUAL'),
          Number(it?.qty || 0) * Number(it?.price || 0),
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

      // 4. Versiones: cotizacion_versiones_evento
      const rawVersions = Array.isArray(q.versions) ? q.versions : [];
      const versionRows = [];
      for (const v of rawVersions) {
        if (!v || typeof v !== 'object') continue;
        const vNum = Math.max(1, Number(v.version || 0));
        versionRows.push({ version: vNum, snapshot: { ...v, version: vNum, versions: [] } });
      }
      if (!versionRows.some((x) => Number(x.version) === currentVersion)) {
        versionRows.push({
          version: currentVersion,
          snapshot: { ...q, version: currentVersion, versions: [] },
        });
      }
      versionRows.sort((a, b) => Number(a.version) - Number(b.version));

      await upsertCotizacionVersiones(conn, baseId, versionRows);
    }

    // 5. Anticipos si vienen incluidos
    if (Array.isArray(q.advances) && q.advances.length > 0) {
      for (const adv of q.advances) {
        const advId = str(adv.id) || `adv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        await conn.query(
          `INSERT INTO anticipos_evento
            (id, id_evento, fecha_anticipo, monto, tipo_pago, descripcion, numero_boleta, id_usuario_creador, nombre_usuario_creador, nombre_evidencia, tipo_evidencia, creado_en_iso)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            fecha_anticipo = VALUES(fecha_anticipo),
            monto = VALUES(monto),
            tipo_pago = VALUES(tipo_pago),
            descripcion = VALUES(descripcion),
            numero_boleta = VALUES(numero_boleta),
            nombre_evidencia = VALUES(nombre_evidencia),
            tipo_evidencia = VALUES(tipo_evidencia)`,
          [
            advId,
            baseId,
            asDate(adv.date) || asDate(new Date()),
            Math.max(0, Number(adv.amount || 0)),
            str(adv.paymentType || 'Efectivo'),
            str(adv.description) || null,
            str(adv.voucherNumber) || null,
            str(adv.createdByUserId) || null,
            str(adv.createdByName) || null,
            str(adv.evidenceName) || null,
            str(adv.evidenceType) || null,
            str(adv.createdAt) || new Date().toISOString(),
          ]
        );
      }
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

    return { id: baseId, baseId, quote: q, status };
  } catch (err) {
    if (conn) {
      try {
        await conn.rollback();
      } catch {
        // ignore rollback error
      }
    }
    throw err;
  } finally {
    if (conn) conn.release();
  }
}
