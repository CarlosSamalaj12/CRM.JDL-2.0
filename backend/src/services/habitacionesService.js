import pool from '../config/db.js';

const RESERVA_SELECT_COLUMNS = `
  id,
  nombre_huesped,
  telefono,
  correo,
  id_vendedor,
  vendedor_nombre,
  id_medio_contacto,
  medio_contacto_nombre,
  DATE_FORMAT(fecha_check_in, '%Y-%m-%d') AS fecha_check_in,
  DATE_FORMAT(fecha_check_out, '%Y-%m-%d') AS fecha_check_out,
  noches,
  cantidad_habitaciones,
  no_folio,
  id_tipo_cliente,
  tipo_cliente_nombre,
  id_tipo_habitacion,
  tipo_habitacion_nombre,
  modulo,
  tarifa_diaria,
  monto_total,
  id_empresa,
  empresa_nombre,
  id_forma_pago,
  forma_pago_nombre,
  estado,
  observaciones,
  ultimo_contacto,
  ultimo_contacto_tipo,
  creado_por,
  creado_en,
  actualizado_en
`;

const CATALOG_USAGE_CONFIG = {
  tipos_habitacion: { idCol: 'id_tipo_habitacion', nameCol: 'tipo_habitacion_nombre' },
  medios_contacto: { idCol: 'id_medio_contacto', nameCol: 'medio_contacto_nombre' },
  tipos_cliente: { idCol: 'id_tipo_cliente', nameCol: 'tipo_cliente_nombre' },
  formas_pago: { idCol: 'id_forma_pago', nameCol: 'forma_pago_nombre' },
  modulos: { idCol: 'modulo', nameCol: 'modulo' },
};

function createHttpError(status, message, extra = {}) {
  const err = new Error(message);
  err.status = status;
  err.extra = extra;
  return err;
}

function toSafeString(val) {
  return val === undefined || val === null ? '' : String(val).trim();
}

export function calculateNoches(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 1;
  const inDate = new Date(`${checkIn}T00:00:00`);
  const outDate = new Date(`${checkOut}T00:00:00`);
  const diffTime = outDate.getTime() - inDate.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(1, Number.isNaN(diffDays) ? 1 : diffDays);
}

async function resolveOrCreateCompany(conn, companyName, existingCompanyId = null) {
  const name = toSafeString(companyName);
  if (!name) return { id: null, name: null };

  if (existingCompanyId) {
    const [foundById] = await conn.query('SELECT id, nombre FROM empresas WHERE id = ?', [
      existingCompanyId,
    ]);
    if (foundById && foundById.length > 0) {
      return { id: foundById[0].id, name: foundById[0].nombre || name };
    }
  }

  const [foundByName] = await conn.query(
    'SELECT id, nombre FROM empresas WHERE LOWER(nombre) = LOWER(?) LIMIT 1',
    [name]
  );
  if (foundByName && foundByName.length > 0) {
    return { id: foundByName[0].id, name: foundByName[0].nombre };
  }

  const newId = `emp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  await conn.query('INSERT INTO empresas (id, nombre, creado_en) VALUES (?, ?, CURRENT_TIMESTAMP)', [
    newId,
    name,
  ]);
  return { id: newId, name };
}

async function countCatalogItemUsage(conn, categoria, id, nombre) {
  const cfg = CATALOG_USAGE_CONFIG[categoria];
  if (!cfg) return 0;
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS count FROM habitacion_reservas WHERE ${cfg.idCol} = ? OR ${cfg.nameCol} = ?`,
    [id, nombre]
  );
  return Number(rows[0]?.count || 0);
}

// ─── Reservas de habitaciones ───

export function buildHabitacionesDateFilter({ mes, desde, hasta } = {}) {
  const conditions = [];
  const params = [];

  // Atribución estricta por fecha de ingreso (fecha_check_in):
  // una estancia que entra el 30 y sale el 2 del mes siguiente pertenece únicamente
  // al mes/rango de su fecha de ingreso (check-in), evitando doble conteo entre meses.
  if (desde && hasta) {
    conditions.push('(fecha_check_in >= ? AND fecha_check_in <= ?)');
    params.push(desde, hasta);
  } else if (desde) {
    conditions.push('fecha_check_in >= ?');
    params.push(desde);
  } else if (hasta) {
    conditions.push('fecha_check_in <= ?');
    params.push(hasta);
  } else if (mes) {
    conditions.push('DATE_FORMAT(fecha_check_in, "%Y-%m") = ?');
    params.push(mes);
  }

  return { conditions, params };
}

export async function listHabitaciones(filters = {}) {
  const { mes, desde, hasta, vendedor, estado, tipo_habitacion, search } = filters;
  const dateFilter = buildHabitacionesDateFilter({ mes, desde, hasta });
  const conditions = [...dateFilter.conditions];
  const params = [...dateFilter.params];

  if (vendedor) {
    const rawSellers = String(vendedor)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (rawSellers.length > 0) {
      const sellerParts = [];
      for (const sVal of rawSellers) {
        let sellerName = null;
        try {
          const [userRows] = await pool.query(
            'SELECT nombre, nombre_completo FROM usuarios WHERE id = ?',
            [sVal]
          );
          if (userRows && userRows.length > 0) {
            sellerName = userRows[0].nombre_completo || userRows[0].nombre;
          }
        } catch {
          // noop
        }

        if (sellerName) {
          sellerParts.push('(id_vendedor = ? OR vendedor_nombre = ? OR vendedor_nombre LIKE ?)');
          params.push(sVal, sellerName, `%${sellerName}%`);
        } else {
          sellerParts.push('(id_vendedor = ? OR vendedor_nombre LIKE ?)');
          params.push(sVal, `%${sVal}%`);
        }
      }
      if (sellerParts.length > 0) {
        conditions.push(`(${sellerParts.join(' OR ')})`);
      }
    }
  }

  if (estado) {
    conditions.push('LOWER(estado) = LOWER(?)');
    params.push(estado);
  }

  if (tipo_habitacion) {
    const rawTypes = String(tipo_habitacion)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (rawTypes.length === 1) {
      conditions.push('id_tipo_habitacion = ?');
      params.push(rawTypes[0]);
    } else if (rawTypes.length > 1) {
      conditions.push(`id_tipo_habitacion IN (${rawTypes.map(() => '?').join(',')})`);
      params.push(...rawTypes);
    }
  }

  if (search) {
    const q = `%${String(search).trim()}%`;
    conditions.push(
      '(nombre_huesped LIKE ? OR telefono LIKE ? OR correo LIKE ? OR no_folio LIKE ? OR empresa_nombre LIKE ?)'
    );
    params.push(q, q, q, q, q);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const [rows] = await pool.query(
    `SELECT ${RESERVA_SELECT_COLUMNS}
     FROM habitacion_reservas
     ${whereClause}
     ORDER BY CAST(no_folio AS UNSIGNED) DESC, no_folio DESC, creado_en DESC`,
    params
  );

  let totalNoches = 0;
  let totalHabitaciones = 0;
  let totalMonto = 0;
  for (const r of rows) {
    totalNoches += Number(r.noches || 0);
    totalHabitaciones += Number(r.cantidad_habitaciones || 0);
    if (String(r.estado || '').toLowerCase() !== 'cancelada') {
      totalMonto += Number(r.monto_total || 0);
    }
  }

  return {
    reservas: rows,
    totalCount: rows.length,
    metricas: {
      totalReservas: rows.length,
      totalNoches,
      totalHabitaciones,
      totalMonto,
    },
  };
}

export async function getHabitacionById(id) {
  const [rows] = await pool.query(
    `SELECT ${RESERVA_SELECT_COLUMNS}
     FROM habitacion_reservas
     WHERE id = ?`,
    [id]
  );
  if (!rows || rows.length === 0) {
    throw createHttpError(404, 'Reserva de habitación no encontrada');
  }
  return rows[0];
}

export async function createHabitacion(b, user = null) {
  const nombreHuesped = toSafeString(b.nombre_huesped);
  const checkIn = toSafeString(b.fecha_check_in);
  const checkOut = toSafeString(b.fecha_check_out);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const { id: finalEmpresaId, name: finalEmpresaNombre } = await resolveOrCreateCompany(
      conn,
      b.empresa_nombre,
      b.id_empresa
    );

    const calculatedNoches = calculateNoches(checkIn, checkOut);
    const noches = Number(b.noches) > 0 ? Number(b.noches) : calculatedNoches;
    const cantidadHabitaciones = Math.max(1, Number(b.cantidad_habitaciones || 1));
    const tarifaDiaria = Number(b.tarifa_diaria || 0);
    const montoTotal =
      b.monto_total !== undefined && b.monto_total !== null && b.monto_total !== ''
        ? Math.max(0, Number(b.monto_total))
        : noches * cantidadHabitaciones * tarifaDiaria;

    const id = b.id || `hab_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const creadoPor = user?.id || user?.name || 'sistema';

    await conn.query(
      `INSERT INTO habitacion_reservas (
        id, nombre_huesped, telefono, correo, id_vendedor, vendedor_nombre,
        id_medio_contacto, medio_contacto_nombre, fecha_check_in, fecha_check_out,
        noches, cantidad_habitaciones, no_folio, id_tipo_cliente,
        tipo_cliente_nombre, id_tipo_habitacion, tipo_habitacion_nombre,
        modulo, tarifa_diaria, monto_total, id_empresa, empresa_nombre,
        id_forma_pago, forma_pago_nombre, estado, observaciones,
        ultimo_contacto, ultimo_contacto_tipo, creado_por
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        nombreHuesped,
        toSafeString(b.telefono) || null,
        toSafeString(b.correo) || null,
        toSafeString(b.id_vendedor) || null,
        toSafeString(b.vendedor_nombre) || null,
        toSafeString(b.id_medio_contacto) || null,
        toSafeString(b.medio_contacto_nombre) || null,
        checkIn,
        checkOut,
        noches,
        cantidadHabitaciones,
        toSafeString(b.no_folio) || null,
        toSafeString(b.id_tipo_cliente) || null,
        toSafeString(b.tipo_cliente_nombre) || null,
        toSafeString(b.id_tipo_habitacion) || null,
        toSafeString(b.tipo_habitacion_nombre) || null,
        toSafeString(b.modulo) || null,
        tarifaDiaria,
        montoTotal,
        finalEmpresaId,
        finalEmpresaNombre,
        toSafeString(b.id_forma_pago) || null,
        toSafeString(b.forma_pago_nombre) || null,
        toSafeString(b.estado) || 'Confirmada',
        toSafeString(b.observaciones) || null,
        b.ultimo_contacto || null,
        toSafeString(b.ultimo_contacto_tipo) || null,
        creadoPor,
      ]
    );

    await conn.commit();

    return {
      id,
      nombre_huesped: nombreHuesped,
      reserva: {
        id,
        nombre_huesped: nombreHuesped,
        fecha_check_in: checkIn,
        fecha_check_out: checkOut,
        noches,
        cantidad_habitaciones: cantidadHabitaciones,
        tarifa_diaria: tarifaDiaria,
        monto_total: montoTotal,
        id_empresa: finalEmpresaId,
        empresa_nombre: finalEmpresaNombre,
      },
    };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

export async function updateHabitacion(id, b) {
  const conn = await pool.getConnection();
  let inTx = false;
  try {
    const [existing] = await conn.query('SELECT * FROM habitacion_reservas WHERE id = ?', [id]);
    if (!existing || existing.length === 0) {
      throw createHttpError(404, 'Reserva de habitación no encontrada');
    }
    const current = existing[0];

    await conn.beginTransaction();
    inTx = true;

    const checkIn =
      b.fecha_check_in !== undefined ? toSafeString(b.fecha_check_in) : current.fecha_check_in;
    const checkOut =
      b.fecha_check_out !== undefined ? toSafeString(b.fecha_check_out) : current.fecha_check_out;
    const calculatedNoches = calculateNoches(checkIn, checkOut);
    const noches = b.noches !== undefined ? Number(b.noches) : calculatedNoches;
    const cantidadHabitaciones =
      b.cantidad_habitaciones !== undefined
        ? Math.max(1, Number(b.cantidad_habitaciones))
        : current.cantidad_habitaciones;
    const tarifaDiaria =
      b.tarifa_diaria !== undefined ? Number(b.tarifa_diaria) : current.tarifa_diaria;

    let montoTotal = current.monto_total;
    if (b.monto_total !== undefined && b.monto_total !== null && b.monto_total !== '') {
      montoTotal = Math.max(0, Number(b.monto_total));
    } else if (
      b.noches !== undefined ||
      b.cantidad_habitaciones !== undefined ||
      b.tarifa_diaria !== undefined
    ) {
      montoTotal = noches * cantidadHabitaciones * tarifaDiaria;
    }

    let finalEmpresaId = current.id_empresa;
    let finalEmpresaNombre = current.empresa_nombre;
    if (b.empresa_nombre !== undefined || b.id_empresa !== undefined) {
      const resolved = await resolveOrCreateCompany(
        conn,
        b.empresa_nombre !== undefined ? b.empresa_nombre : current.empresa_nombre,
        b.id_empresa !== undefined ? b.id_empresa : current.id_empresa
      );
      finalEmpresaId = resolved.id;
      finalEmpresaNombre = resolved.name;
    }

    await conn.query(
      `UPDATE habitacion_reservas SET
        nombre_huesped = ?,
        telefono = ?,
        correo = ?,
        id_vendedor = ?,
        vendedor_nombre = ?,
        id_medio_contacto = ?,
        medio_contacto_nombre = ?,
        fecha_check_in = ?,
        fecha_check_out = ?,
        noches = ?,
        cantidad_habitaciones = ?,
        no_folio = ?,
        id_tipo_cliente = ?,
        tipo_cliente_nombre = ?,
        id_tipo_habitacion = ?,
        tipo_habitacion_nombre = ?,
        modulo = ?,
        tarifa_diaria = ?,
        monto_total = ?,
        id_empresa = ?,
        empresa_nombre = ?,
        id_forma_pago = ?,
        forma_pago_nombre = ?,
        estado = ?,
        observaciones = ?,
        ultimo_contacto = COALESCE(?, ultimo_contacto),
        ultimo_contacto_tipo = COALESCE(?, ultimo_contacto_tipo),
        actualizado_en = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [
        b.nombre_huesped !== undefined ? toSafeString(b.nombre_huesped) : current.nombre_huesped,
        b.telefono !== undefined ? toSafeString(b.telefono) || null : current.telefono,
        b.correo !== undefined ? toSafeString(b.correo) || null : current.correo,
        b.id_vendedor !== undefined ? toSafeString(b.id_vendedor) || null : current.id_vendedor,
        b.vendedor_nombre !== undefined
          ? toSafeString(b.vendedor_nombre) || null
          : current.vendedor_nombre,
        b.id_medio_contacto !== undefined
          ? toSafeString(b.id_medio_contacto) || null
          : current.id_medio_contacto,
        b.medio_contacto_nombre !== undefined
          ? toSafeString(b.medio_contacto_nombre) || null
          : current.medio_contacto_nombre,
        checkIn,
        checkOut,
        noches,
        cantidadHabitaciones,
        b.no_folio !== undefined ? toSafeString(b.no_folio) || null : current.no_folio,
        b.id_tipo_cliente !== undefined
          ? toSafeString(b.id_tipo_cliente) || null
          : current.id_tipo_cliente,
        b.tipo_cliente_nombre !== undefined
          ? toSafeString(b.tipo_cliente_nombre) || null
          : current.tipo_cliente_nombre,
        b.id_tipo_habitacion !== undefined
          ? toSafeString(b.id_tipo_habitacion) || null
          : current.id_tipo_habitacion,
        b.tipo_habitacion_nombre !== undefined
          ? toSafeString(b.tipo_habitacion_nombre) || null
          : current.tipo_habitacion_nombre,
        b.modulo !== undefined ? toSafeString(b.modulo) || null : current.modulo,
        tarifaDiaria,
        montoTotal,
        finalEmpresaId,
        finalEmpresaNombre,
        b.id_forma_pago !== undefined
          ? toSafeString(b.id_forma_pago) || null
          : current.id_forma_pago,
        b.forma_pago_nombre !== undefined
          ? toSafeString(b.forma_pago_nombre) || null
          : current.forma_pago_nombre,
        b.estado !== undefined ? toSafeString(b.estado) || 'Confirmada' : current.estado,
        b.observaciones !== undefined
          ? toSafeString(b.observaciones) || null
          : current.observaciones,
        b.ultimo_contacto !== undefined ? b.ultimo_contacto : null,
        b.ultimo_contacto_tipo !== undefined
          ? toSafeString(b.ultimo_contacto_tipo) || null
          : null,
        id,
      ]
    );

    await conn.commit();
    return { id };
  } catch (error) {
    if (inTx) await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

export async function deleteHabitacion(id, { hard = false } = {}) {
  if (hard) {
    await pool.query('DELETE FROM habitacion_reservas WHERE id = ?', [id]);
  } else {
    await pool.query('UPDATE habitacion_reservas SET estado = "Cancelada" WHERE id = ?', [id]);
  }
  return { id, hard };
}

export async function registrarContacto(id, tipo) {
  const medio = toSafeString(tipo) || 'WhatsApp';
  await pool.query(
    `UPDATE habitacion_reservas
     SET ultimo_contacto = CURRENT_TIMESTAMP, ultimo_contacto_tipo = ?
     WHERE id = ?`,
    [medio, id]
  );
  return { id, medio, timestamp: new Date() };
}

// ─── Directorio e historial de huéspedes ───

export async function getHuespedHistorial(rawQuery) {
  const query = toSafeString(rawQuery);
  if (!query) {
    return { totalEstancias: 0, esFrecuente: false, estancias: [] };
  }

  const [rows] = await pool.query(
    `SELECT
      id,
      nombre_huesped,
      telefono,
      correo,
      id_empresa,
      empresa_nombre,
      DATE_FORMAT(fecha_check_in, '%Y-%m-%d') AS fecha_check_in,
      DATE_FORMAT(fecha_check_out, '%Y-%m-%d') AS fecha_check_out,
      noches,
      cantidad_habitaciones,
      tipo_habitacion_nombre,
      monto_total,
      no_folio,
      estado
     FROM habitacion_reservas
     WHERE (telefono = ? OR correo = ? OR nombre_huesped = ? OR telefono LIKE ? OR correo LIKE ?)
       AND estado != 'Cancelada'
     ORDER BY fecha_check_in DESC`,
    [query, query, query, `%${query}%`, `%${query}%`]
  );

  let totalNoches = 0;
  let totalGastado = 0;
  for (const r of rows) {
    totalNoches += Number(r.noches || 0);
    totalGastado += Number(r.monto_total || 0);
  }

  const firstRow = rows[0] || {};
  return {
    huesped: {
      nombre: firstRow.nombre_huesped || null,
      telefono: firstRow.telefono || null,
      correo: firstRow.correo || null,
      id_empresa: firstRow.id_empresa || null,
      empresa_nombre: firstRow.empresa_nombre || null,
    },
    totalEstancias: rows.length,
    totalNoches,
    totalGastado,
    esFrecuente: rows.length > 1,
    estancias: rows,
  };
}

// ─── Catálogos dinámicos ───

export async function listCatalogos(categoria) {
  const cfg = CATALOG_USAGE_CONFIG[categoria];
  const usageSubquery = cfg
    ? `(SELECT COUNT(*) FROM habitacion_reservas r WHERE r.${cfg.idCol} = c.id OR r.${cfg.nameCol} = c.nombre)`
    : '0';

  const [rows] = await pool.query(
    `SELECT c.*, ${usageSubquery} AS usage_count
     FROM habitacion_catalogos c
     WHERE c.categoria = ? AND c.activo = 1
     ORDER BY c.orden ASC, c.nombre ASC`,
    [categoria]
  );
  return rows;
}

export async function createCatalogoItem(categoria, b) {
  const nombre = toSafeString(b.nombre);
  const id =
    b.id ||
    `cat_${categoria.substring(0, 3)}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

  await pool.query(
    `INSERT INTO habitacion_catalogos (
      id, categoria, nombre, descripcion, tipo_plantilla, tarifa_base,
      plantilla_whatsapp, plantilla_correo_asunto, plantilla_correo_cuerpo,
      imagen_url, activo, orden
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      categoria,
      nombre,
      toSafeString(b.descripcion) || null,
      toSafeString(b.tipo_plantilla) || 'confirmacion',
      Number(b.tarifa_base || 0),
      toSafeString(b.plantilla_whatsapp) || null,
      toSafeString(b.plantilla_correo_asunto) || null,
      toSafeString(b.plantilla_correo_cuerpo) || null,
      toSafeString(b.imagen_url) || null,
      b.activo === false || b.activo === 0 ? 0 : 1,
      Number(b.orden || 0),
    ]
  );

  return { id, categoria, nombre };
}

export async function updateCatalogoItem(categoria, id, b) {
  await pool.query(
    `UPDATE habitacion_catalogos SET
      nombre = COALESCE(?, nombre),
      descripcion = ?,
      tipo_plantilla = COALESCE(?, tipo_plantilla),
      tarifa_base = COALESCE(?, tarifa_base),
      plantilla_whatsapp = ?,
      plantilla_correo_asunto = ?,
      plantilla_correo_cuerpo = ?,
      imagen_url = ?,
      activo = COALESCE(?, activo),
      orden = COALESCE(?, orden),
      actualizado_en = CURRENT_TIMESTAMP
     WHERE id = ? AND categoria = ?`,
    [
      b.nombre !== undefined ? toSafeString(b.nombre) : null,
      b.descripcion !== undefined ? toSafeString(b.descripcion) || null : null,
      b.tipo_plantilla !== undefined ? toSafeString(b.tipo_plantilla) || 'confirmacion' : null,
      b.tarifa_base !== undefined ? Number(b.tarifa_base) : null,
      b.plantilla_whatsapp !== undefined ? toSafeString(b.plantilla_whatsapp) || null : null,
      b.plantilla_correo_asunto !== undefined
        ? toSafeString(b.plantilla_correo_asunto) || null
        : null,
      b.plantilla_correo_cuerpo !== undefined
        ? toSafeString(b.plantilla_correo_cuerpo) || null
        : null,
      b.imagen_url !== undefined ? toSafeString(b.imagen_url) || null : null,
      b.activo !== undefined ? (b.activo ? 1 : 0) : null,
      b.orden !== undefined ? Number(b.orden) : null,
      id,
      categoria,
    ]
  );

  return { id, categoria };
}

export async function getCatalogoItemUsage(categoria, id) {
  const [itemRows] = await pool.query(
    'SELECT * FROM habitacion_catalogos WHERE id = ? AND categoria = ?',
    [id, categoria]
  );
  if (!itemRows || itemRows.length === 0) {
    throw createHttpError(404, 'Elemento no encontrado');
  }
  const item = itemRows[0];
  const usageCount = await countCatalogItemUsage(pool, categoria, id, item.nombre);

  return {
    id: item.id,
    nombre: item.nombre,
    categoria,
    usageCount,
    canDelete: usageCount === 0,
  };
}

export async function deleteCatalogoItem(categoria, id) {
  const [itemRows] = await pool.query(
    'SELECT * FROM habitacion_catalogos WHERE id = ? AND categoria = ?',
    [id, categoria]
  );
  if (!itemRows || itemRows.length === 0) {
    throw createHttpError(404, 'Elemento de catálogo no encontrado');
  }
  const item = itemRows[0];
  const usageCount = await countCatalogItemUsage(pool, categoria, id, item.nombre);

  if (usageCount > 0) {
    throw createHttpError(
      409,
      `No es posible eliminar "${item.nombre}" porque está vinculado a ${usageCount} reserva(s) de habitación. Para proteger la integridad de los datos, los registros en uso no pueden ser eliminados.`,
      { usageCount, id, nombre: item.nombre }
    );
  }

  await pool.query('UPDATE habitacion_catalogos SET activo = 0 WHERE id = ? AND categoria = ?', [
    id,
    categoria,
  ]);

  return { id, categoria, nombre: item.nombre };
}

// ─── Metas comerciales ───

export async function listMetas(mesRaw) {
  const mes = toSafeString(mesRaw);
  const query = mes ? 'SELECT * FROM habitacion_metas WHERE mes = ?' : 'SELECT * FROM habitacion_metas';
  const [rows] = await pool.query(query, mes ? [mes] : []);

  const globalMeta = rows.find((r) => !r.id_usuario);
  const vendedoresMetas = rows.filter((r) => Boolean(r.id_usuario));

  return {
    mes: mes || null,
    globalMonto: globalMeta ? Number(globalMeta.monto) : 0,
    vendedores: vendedoresMetas.map((v) => ({
      id_usuario: v.id_usuario,
      monto: Number(v.monto),
    })),
    todas: rows,
  };
}

export async function saveMetas({ mes, globalMonto, vendedoresMetas }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    if (globalMonto !== undefined) {
      const globalId = `meta_hab_glob_${mes}`;
      await conn.query(
        `INSERT INTO habitacion_metas (id, mes, id_usuario, monto)
         VALUES (?, ?, NULL, ?)
         ON DUPLICATE KEY UPDATE monto = VALUES(monto), actualizado_en = CURRENT_TIMESTAMP`,
        [globalId, mes, Number(globalMonto || 0)]
      );
    }

    if (Array.isArray(vendedoresMetas)) {
      for (const vm of vendedoresMetas) {
        if (!vm.id_usuario) continue;
        const metaId = `meta_hab_${mes}_${vm.id_usuario}`;
        await conn.query(
          `INSERT INTO habitacion_metas (id, mes, id_usuario, monto)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE monto = VALUES(monto), actualizado_en = CURRENT_TIMESTAMP`,
          [metaId, mes, vm.id_usuario, Number(vm.monto || 0)]
        );
      }
    }

    await conn.commit();
    return { mes };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

// ─── Campañas de marketing y promoción ───

export async function getCampanaClientesPorSegmento(idSegmento) {
  const [rows] = await pool.query(
    `SELECT
      r.telefono,
      r.nombre_huesped,
      r.correo,
      r.empresa_nombre,
      r.id_tipo_cliente,
      r.tipo_cliente_nombre,
      MAX(r.fecha_check_in) AS ultima_estancia,
      COUNT(r.id) AS total_estancias,
      MAX(r.ultimo_contacto) AS ultimo_contacto,
      MAX(r.ultimo_contacto_tipo) AS ultimo_contacto_tipo
     FROM habitacion_reservas r
     WHERE (r.id_tipo_cliente = ? OR r.tipo_cliente_nombre = ?)
       AND r.telefono IS NOT NULL
       AND TRIM(r.telefono) != ''
       AND r.estado != 'Cancelada'
     GROUP BY r.telefono, r.nombre_huesped, r.correo, r.empresa_nombre, r.id_tipo_cliente, r.tipo_cliente_nombre
     ORDER BY ultima_estancia DESC`,
    [idSegmento, idSegmento]
  );
  return rows;
}

export function processPromotionImageUpload(file, body = {}) {
  if (file) {
    const base64 = file.buffer.toString('base64');
    const mimeType = file.mimetype || 'image/jpeg';
    return {
      url: `data:${mimeType};base64,${base64}`,
      filename: file.originalname,
      size: file.size,
      mimeType,
    };
  }

  const fallbackUrl = body.dataUrl || body.imagen || body.url;
  if (fallbackUrl) {
    return {
      url: fallbackUrl,
      filename: body.filename || 'flyer.jpg',
      size: body.size || fallbackUrl.length,
      mimeType: body.mimeType || 'image/jpeg',
    };
  }

  throw createHttpError(400, 'No se envió ningún archivo de imagen');
}
