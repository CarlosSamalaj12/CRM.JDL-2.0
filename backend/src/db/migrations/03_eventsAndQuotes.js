import { DB_NAME, withConnection, getTableColumns } from './_helpers.js';

export async function ensureQuoteVersionStructure() {
  await withConnection(async (conn) => {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS cotizacion_versiones_evento (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        id_evento VARCHAR(30) NOT NULL,
        version_num INT NOT NULL,
        subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
        descuento_tipo VARCHAR(12) NOT NULL DEFAULT 'AMOUNT',
        descuento_valor DECIMAL(12,2) NOT NULL DEFAULT 0,
        descuento_monto DECIMAL(12,2) NOT NULL DEFAULT 0,
        total_neto DECIMAL(12,2) NOT NULL DEFAULT 0,
        cotizado_en_iso VARCHAR(40) NULL,
        json_crudo LONGTEXT NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uq_cotizacion_version_evento (id_evento, version_num),
        KEY idx_cotizacion_version_evento (id_evento)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS items_cotizacion_version_evento (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        id_evento VARCHAR(30) NOT NULL,
        version_num INT NOT NULL,
        fila_num INT NOT NULL,
        id_servicio VARCHAR(30) NULL,
        fecha_servicio DATE NULL,
        cantidad DECIMAL(12,2) NOT NULL DEFAULT 0,
        precio DECIMAL(12,2) NOT NULL DEFAULT 0,
        nombre TEXT NOT NULL,
        descripcion TEXT NULL,
        PRIMARY KEY (id),
        KEY idx_items_cotizacion_version_evento (id_evento, version_num)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    const [versionTableMeta] = await conn.query(
      `SELECT TABLE_NAME AS table_name, TABLE_COLLATION AS table_collation
       FROM information_schema.tables
       WHERE table_schema = ? AND table_name IN ('cotizacion_versiones_evento','items_cotizacion_version_evento')`,
      [DB_NAME]
    );
    for (const row of versionTableMeta) {
      const tableName = String(row.table_name || '');
      const collation = String(row.table_collation || '').toLowerCase();
      if (tableName && !collation.startsWith('utf8mb4_')) {
        await conn.query(`ALTER TABLE ${tableName} CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
      }
    }

    const [itemCols] = await conn.query(
      `SELECT TABLE_NAME AS table_name, COLUMN_NAME AS column_name
       FROM information_schema.columns
       WHERE table_schema = ? AND table_name IN ('items_cotizacion_evento','items_cotizacion_version_evento')`,
      [DB_NAME]
    );
    const itemMap = new Map();
    for (const row of itemCols) {
      const t = String(row.table_name || '').toLowerCase();
      const c = String(row.column_name || '').toLowerCase();
      if (!itemMap.has(t)) itemMap.set(t, new Set());
      itemMap.get(t).add(c);
    }
    for (const table of ['items_cotizacion_evento', 'items_cotizacion_version_evento']) {
      const set = itemMap.get(table) || new Set();
      if (!set.has('precio_unitario')) {
        await conn.query(`ALTER TABLE ${table} ADD COLUMN precio_unitario DECIMAL(12,2) NOT NULL DEFAULT 0`);
      }
      if (!set.has('modo_cantidad')) {
        await conn.query(`ALTER TABLE ${table} ADD COLUMN modo_cantidad VARCHAR(12) NOT NULL DEFAULT 'MANUAL'`);
      }
      if (!set.has('total_linea')) {
        await conn.query(`ALTER TABLE ${table} ADD COLUMN total_linea DECIMAL(12,2) NOT NULL DEFAULT 0`);
      }
    }

    const cotizacionColSet = await getTableColumns(conn, 'cotizaciones_evento');
    if (!cotizacionColSet.has('version_actual')) {
      await conn.query('ALTER TABLE cotizaciones_evento ADD COLUMN version_actual INT NOT NULL DEFAULT 1');
    }
    if (!cotizacionColSet.has('subtotal')) {
      await conn.query('ALTER TABLE cotizaciones_evento ADD COLUMN subtotal DECIMAL(12,2) NOT NULL DEFAULT 0');
    }
    if (!cotizacionColSet.has('descuento_tipo')) {
      await conn.query("ALTER TABLE cotizaciones_evento ADD COLUMN descuento_tipo VARCHAR(12) NOT NULL DEFAULT 'AMOUNT'");
    }
    if (!cotizacionColSet.has('descuento_valor')) {
      await conn.query('ALTER TABLE cotizaciones_evento ADD COLUMN descuento_valor DECIMAL(12,2) NOT NULL DEFAULT 0');
    }
    if (!cotizacionColSet.has('descuento_monto')) {
      await conn.query('ALTER TABLE cotizaciones_evento ADD COLUMN descuento_monto DECIMAL(12,2) NOT NULL DEFAULT 0');
    }
    if (!cotizacionColSet.has('total_neto')) {
      await conn.query('ALTER TABLE cotizaciones_evento ADD COLUMN total_neto DECIMAL(12,2) NOT NULL DEFAULT 0');
    }
    if (!cotizacionColSet.has('propina_tipo')) {
      await conn.query("ALTER TABLE cotizaciones_evento ADD COLUMN propina_tipo VARCHAR(12) NOT NULL DEFAULT 'PERCENT'");
    }
    if (!cotizacionColSet.has('propina_valor')) {
      await conn.query('ALTER TABLE cotizaciones_evento ADD COLUMN propina_valor DECIMAL(12,2) NOT NULL DEFAULT 0');
    }
    if (!cotizacionColSet.has('propina_monto')) {
      await conn.query('ALTER TABLE cotizaciones_evento ADD COLUMN propina_monto DECIMAL(12,2) NOT NULL DEFAULT 0');
    }

    const versionColSet = await getTableColumns(conn, 'cotizacion_versiones_evento');
    if (!versionColSet.has('subtotal')) {
      await conn.query('ALTER TABLE cotizacion_versiones_evento ADD COLUMN subtotal DECIMAL(12,2) NOT NULL DEFAULT 0');
    }
    if (!versionColSet.has('descuento_tipo')) {
      await conn.query("ALTER TABLE cotizacion_versiones_evento ADD COLUMN descuento_tipo VARCHAR(12) NOT NULL DEFAULT 'AMOUNT'");
    }
    if (!versionColSet.has('descuento_valor')) {
      await conn.query('ALTER TABLE cotizacion_versiones_evento ADD COLUMN descuento_valor DECIMAL(12,2) NOT NULL DEFAULT 0');
    }
    if (!versionColSet.has('descuento_monto')) {
      await conn.query('ALTER TABLE cotizacion_versiones_evento ADD COLUMN descuento_monto DECIMAL(12,2) NOT NULL DEFAULT 0');
    }
    if (!versionColSet.has('total_neto')) {
      await conn.query('ALTER TABLE cotizacion_versiones_evento ADD COLUMN total_neto DECIMAL(12,2) NOT NULL DEFAULT 0');
    }
    if (!versionColSet.has('propina_tipo')) {
      await conn.query("ALTER TABLE cotizacion_versiones_evento ADD COLUMN propina_tipo VARCHAR(12) NOT NULL DEFAULT 'PERCENT'");
    }
    if (!versionColSet.has('propina_valor')) {
      await conn.query('ALTER TABLE cotizacion_versiones_evento ADD COLUMN propina_valor DECIMAL(12,2) NOT NULL DEFAULT 0');
    }
    if (!versionColSet.has('propina_monto')) {
      await conn.query('ALTER TABLE cotizacion_versiones_evento ADD COLUMN propina_monto DECIMAL(12,2) NOT NULL DEFAULT 0');
    }
  });
}

export async function ensureQuotePropinasStructure() {
  await withConnection(async (conn) => {
    const cotizacionColSet = await getTableColumns(conn, 'cotizaciones_evento');
    if (!cotizacionColSet.has('propina_tipo')) {
      await conn.query("ALTER TABLE cotizaciones_evento ADD COLUMN propina_tipo VARCHAR(12) NOT NULL DEFAULT 'PERCENT'");
    }
    if (!cotizacionColSet.has('propina_valor')) {
      await conn.query('ALTER TABLE cotizaciones_evento ADD COLUMN propina_valor DECIMAL(12,2) NOT NULL DEFAULT 0');
    }
    if (!cotizacionColSet.has('propina_monto')) {
      await conn.query('ALTER TABLE cotizaciones_evento ADD COLUMN propina_monto DECIMAL(12,2) NOT NULL DEFAULT 0');
    }

    const versionColSet = await getTableColumns(conn, 'cotizacion_versiones_evento');
    if (!versionColSet.has('propina_tipo')) {
      await conn.query("ALTER TABLE cotizacion_versiones_evento ADD COLUMN propina_tipo VARCHAR(12) NOT NULL DEFAULT 'PERCENT'");
    }
    if (!versionColSet.has('propina_valor')) {
      await conn.query('ALTER TABLE cotizacion_versiones_evento ADD COLUMN propina_valor DECIMAL(12,2) NOT NULL DEFAULT 0');
    }
    if (!versionColSet.has('propina_monto')) {
      await conn.query('ALTER TABLE cotizacion_versiones_evento ADD COLUMN propina_monto DECIMAL(12,2) NOT NULL DEFAULT 0');
    }
  });
}

export async function ensureEventDateRangeStructure() {
  await withConnection(async (conn) => {
    const colSet = await getTableColumns(conn, 'eventos');
    if (!colSet.has('fecha_inicio_reserva')) {
      await conn.query('ALTER TABLE eventos ADD COLUMN fecha_inicio_reserva DATE NULL AFTER fecha_evento');
    }
    if (!colSet.has('fecha_fin_reserva')) {
      await conn.query('ALTER TABLE eventos ADD COLUMN fecha_fin_reserva DATE NULL AFTER fecha_inicio_reserva');
    }
  });
}

export async function ensurePaxCompartidoStructure() {
  await withConnection(async (conn) => {
    const colSet = await getTableColumns(conn, 'eventos');
    if (!colSet.has('pax_compartido')) {
      await conn.query('ALTER TABLE eventos ADD COLUMN pax_compartido TINYINT(1) NOT NULL DEFAULT 1 AFTER pax');
    }
  });
}

export async function ensureSlotPaxStructure() {
  await withConnection(async (conn) => {
    const colSet = await getTableColumns(conn, 'eventos');
    if (!colSet.has('slot_pax')) {
      await conn.query('ALTER TABLE eventos ADD COLUMN slot_pax INT NULL AFTER pax_compartido');
    }
  });
}

export async function ensureMainSalonStructure() {
  await withConnection(async (conn) => {
    const colSet = await getTableColumns(conn, 'eventos');
    if (!colSet.has('salon_principal')) {
      await conn.query('ALTER TABLE eventos ADD COLUMN salon_principal VARCHAR(200) NULL AFTER nombre_salon');
    }

    try {
      const [principalSlots] = await conn.query(`
        SELECT id, id_grupo, nombre_salon, salon_principal
        FROM eventos
        WHERE salon_principal IS NOT NULL
          AND TRIM(salon_principal) != ''
          AND TRIM(nombre_salon) = TRIM(salon_principal)
      `);
      for (const p of principalSlots) {
        const baseId = String(p.id_grupo || p.id).replace(/_(s|slot)\d+_\d{6,}$/, '');
        await conn.query(
          `UPDATE informes_eventos
           SET id_ocupacion = ?
           WHERE (id_ocupacion = ? OR id_ocupacion LIKE CONCAT(?, '_%'))
             AND id_ocupacion != ?
             AND id_ocupacion NOT IN (SELECT id FROM eventos)`,
          [p.id, baseId, baseId, p.id]
        );
      }
    } catch (alignErr) {
      console.warn('[Migration ensureMainSalonStructure align informes]', alignErr.message);
    }
  });
}

export async function ensureEventSlotIsPrincipalStructure() {
  await withConnection(async (conn) => {
    const colSet = await getTableColumns(conn, 'eventos');
    if (!colSet.has('es_principal')) {
      await conn.query(
        'ALTER TABLE eventos ADD COLUMN es_principal TINYINT(1) NOT NULL DEFAULT 0 AFTER salon_principal'
      );
    }

    try {
      await conn.query(`
        UPDATE eventos e
        INNER JOIN reserva_salones_fechas r ON r.id = e.id
        SET e.es_principal = 1
        WHERE r.is_principal = 1 AND e.es_principal = 0
      `);
    } catch {
      // reserva_salones_fechas puede no existir aún en BD vacía
    }

    try {
      await conn.query(`
        CREATE OR REPLACE VIEW tbl_seguimientocotizaciones AS
        SELECT
          e.id AS Idocupacion,
          e.nombre AS Institucion,
          e.pax AS Pax,
          e.pax_compartido AS PaxCompartido,
          CASE
            WHEN e.estado = 'Confirmado' THEN 4
            WHEN e.estado = 'Pre reserva' OR e.estado = 'Pre-reserva' THEN 7
            WHEN e.estado = 'Mantenimiento' OR e.estado = 'Mantenimiento Realizado' THEN 8
            ELSE 1
          END AS Estatuscotizacion,
          COALESCE(u.nombre, e.id_usuario) AS Vendedor,
          e.fecha_evento AS FechaEvento,
          e.fecha_fin_reserva AS FechaSalida,
          e.hora_inicio AS HoraI,
          e.hora_fin AS HoraF,
          CASE WHEN c.tipo_evento IN ('Social','Corporativo','Individual') THEN c.tipo_evento ELSE 'Social' END AS TipoEvento,
          c.telefono AS Telefono,
          e.nombre_salon AS Salon,
          e.salon_principal AS SalonPrincipal,
          e.es_principal AS EsPrincipal,
          c.nombre_encargado AS EncargadoEvento,
          c.codigo AS NoDoc
        FROM eventos e
        LEFT JOIN cotizaciones_evento c ON e.id = c.id_evento
        LEFT JOIN usuarios u ON e.id_usuario = u.id
      `);
    } catch (viewErr) {
      console.warn('[Migration EventSlotIsPrincipal view]', viewErr.message);
    }
  });
}

export async function ensureDiscountAuthStructure() {
  await withConnection(async (conn) => {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS solicitudes_autorizacion (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        evento_id VARCHAR(120) NOT NULL,
        cotizacion_id VARCHAR(120) NULL,
        solicitante_id VARCHAR(120) NOT NULL,
        autorizador_id VARCHAR(120) NULL,
        tipo_descuento VARCHAR(12) NOT NULL DEFAULT 'AMOUNT',
        valor_descuento DECIMAL(12,2) NOT NULL DEFAULT 0,
        monto_descuento DECIMAL(12,2) NOT NULL DEFAULT 0,
        estado VARCHAR(20) NOT NULL DEFAULT 'pendiente',
        evento_nombre VARCHAR(200) NULL,
        evento_cliente VARCHAR(200) NULL,
        evento_fecha VARCHAR(20) NULL,
        evento_salon VARCHAR(100) NULL,
        evento_total DECIMAL(12,2) NOT NULL DEFAULT 0,
        respuesta_motivo TEXT NULL,
        fecha_solicitud TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        fecha_respuesta TIMESTAMP NULL,
        editado TINYINT(1) NOT NULL DEFAULT 0,
        monto_anterior DECIMAL(12,2) NULL,
        PRIMARY KEY (id),
        KEY idx_solicitudes_evento (evento_id),
        KEY idx_solicitudes_estado (estado),
        KEY idx_solicitudes_autorizador (autorizador_id),
        KEY idx_solicitudes_solicitante (solicitante_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    try {
      await conn.query('ALTER TABLE solicitudes_autorizacion ADD COLUMN editado TINYINT(1) NOT NULL DEFAULT 0 AFTER estado');
    } catch { /* ya existe */ }
    try {
      await conn.query('ALTER TABLE solicitudes_autorizacion ADD COLUMN monto_anterior DECIMAL(12,2) NULL AFTER monto_descuento');
    } catch { /* ya existe */ }
  });
}

export async function ensureAdvancesStructure() {
  await withConnection(async (conn) => {
    const [idMetaRows] = await conn.query(
      `SELECT COLUMN_TYPE AS column_type, CHARACTER_SET_NAME AS character_set_name, COLLATION_NAME AS collation_name
       FROM information_schema.columns
       WHERE table_schema = ? AND table_name = 'eventos' AND column_name = 'id'
       LIMIT 1`,
      [DB_NAME]
    );
    const idMeta = idMetaRows?.[0] || {};
    const colType = String(idMeta.column_type || 'varchar(30)').trim();
    const charset = String(idMeta.character_set_name || '').trim();
    const collation = String(idMeta.collation_name || '').trim();
    const idEventoColumnSql = [
      colType,
      charset ? `CHARACTER SET ${charset}` : '',
      collation ? `COLLATE ${collation}` : '',
      'NOT NULL',
    ].filter(Boolean).join(' ');

    await conn.query(`
      CREATE TABLE IF NOT EXISTS anticipos_evento (
        id VARCHAR(100) NOT NULL,
        id_evento ${idEventoColumnSql},
        fecha_anticipo DATE NOT NULL,
        monto DECIMAL(12,2) NOT NULL DEFAULT 0,
        tipo_pago VARCHAR(40) NOT NULL DEFAULT 'Efectivo',
        descripcion VARCHAR(255) NULL,
        creado_en_iso VARCHAR(50) NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_anticipos_evento (id_evento, fecha_anticipo)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    try {
      await conn.query(`ALTER TABLE anticipos_evento MODIFY COLUMN id_evento ${idEventoColumnSql}`);
    } catch { /* mantener resiliencia */ }

    const [eventosTableRows] = await conn.query(
      `SELECT ENGINE AS engine FROM information_schema.tables WHERE table_schema = ? AND table_name = 'eventos' LIMIT 1`,
      [DB_NAME]
    );
    const eventosEngine = String(eventosTableRows?.[0]?.engine || '').trim().toUpperCase();
    const [fkRows] = await conn.query(
      `SELECT CONSTRAINT_NAME AS constraint_name
       FROM information_schema.table_constraints
       WHERE table_schema = ? AND table_name = 'anticipos_evento' AND constraint_type = 'FOREIGN KEY'`,
      [DB_NAME]
    );
    const fkSet = new Set((fkRows || []).map((r) => String(r.constraint_name || '').toLowerCase()));

    if (eventosEngine === 'INNODB' && !fkSet.has('fk_anticipos_evento')) {
      try {
        await conn.query(`
          ALTER TABLE anticipos_evento
          ADD CONSTRAINT fk_anticipos_evento
            FOREIGN KEY (id_evento) REFERENCES eventos(id)
            ON DELETE CASCADE
            ON UPDATE CASCADE
        `);
      } catch (fkError) {
        console.warn('No se pudo agregar FK fk_anticipos_evento:', fkError?.message || fkError);
      }
    }

    const migrationColumns = [
      { name: 'numero_boleta', sql: 'ALTER TABLE anticipos_evento ADD COLUMN numero_boleta VARCHAR(100) NULL' },
      { name: 'id_usuario_creador', sql: 'ALTER TABLE anticipos_evento ADD COLUMN id_usuario_creador VARCHAR(100) NULL' },
      { name: 'nombre_usuario_creador', sql: 'ALTER TABLE anticipos_evento ADD COLUMN nombre_usuario_creador VARCHAR(255) NULL' },
      { name: 'nombre_evidencia', sql: 'ALTER TABLE anticipos_evento ADD COLUMN nombre_evidencia VARCHAR(255) NULL' },
      { name: 'tipo_evidencia', sql: 'ALTER TABLE anticipos_evento ADD COLUMN tipo_evidencia VARCHAR(100) NULL' },
      { name: 'datos_evidencia', sql: 'ALTER TABLE anticipos_evento ADD COLUMN datos_evidencia MEDIUMTEXT NULL' },
      { name: 'editado_por_id', sql: 'ALTER TABLE anticipos_evento ADD COLUMN editado_por_id VARCHAR(100) NULL' },
      { name: 'editado_por_nombre', sql: 'ALTER TABLE anticipos_evento ADD COLUMN editado_por_nombre VARCHAR(255) NULL' },
      { name: 'editado_en_iso', sql: 'ALTER TABLE anticipos_evento ADD COLUMN editado_en_iso VARCHAR(50) NULL' },
    ];
    for (const col of migrationColumns) {
      try {
        const [exists] = await conn.query(
          `SELECT 1 FROM information_schema.columns WHERE table_schema = ? AND table_name = 'anticipos_evento' AND column_name = ? LIMIT 1`,
          [DB_NAME, col.name]
        );
        if (exists.length === 0) {
          await conn.query(col.sql);
        }
      } catch { /* ignorar */ }
    }

    await conn.query(`
      CREATE TABLE IF NOT EXISTS historial_anticipos (
        id VARCHAR(100) NOT NULL,
        id_anticipo VARCHAR(100) NOT NULL,
        id_evento ${idEventoColumnSql},
        accion VARCHAR(20) NOT NULL DEFAULT 'added',
        id_usuario_actor VARCHAR(100) NULL,
        nombre_usuario_actor VARCHAR(255) NULL,
        detalle TEXT NULL,
        creado_en_iso VARCHAR(50) NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_historial_anticipos_evento (id_evento),
        KEY idx_historial_anticipos_anticipo (id_anticipo)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  });
}

export async function ensureCleanPhantomAndContaminatedQuotes() {
  try {
    await withConnection(async (conn) => {
      await conn.query(`
        DELETE FROM eventos
         WHERE (nombre = '(sin nombre)' OR nombre IS NULL)
           AND (fecha_evento = '1970-01-01' OR fecha_evento LIKE '1970-01-01%')
      `);
      await conn.query(`
        UPDATE eventos
           SET cotizacion_json = NULL
         WHERE id NOT LIKE '25249%'
           AND (nombre IS NULL OR nombre NOT LIKE '%BURDIN%')
           AND cotizacion_json LIKE '%BURDIN VALENCIA%'
      `);
    });
  } catch (err) {
    console.error('[MIGRATIONS] Error en ensureCleanPhantomAndContaminatedQuotes:', err.message || err);
  }
}

export async function ensureQuoteItemPrimaryKeyColumnSize() {
  await withConnection(async (conn) => {
    const [cols] = await conn.query(
      `SELECT COLUMN_NAME AS column_name, CHARACTER_MAXIMUM_LENGTH AS character_maximum_length
       FROM information_schema.columns
       WHERE table_schema = ? AND table_name = 'items_cotizacion_evento' AND column_name = 'id'`,
      [DB_NAME]
    );
    if (cols.length > 0 && Number(cols[0].character_maximum_length) < 200) {
      await conn.query('ALTER TABLE items_cotizacion_evento MODIFY COLUMN id VARCHAR(200) NOT NULL');
    }
  });
}

export async function ensureQuoteItemNombreColumnSize() {
  await withConnection(async (conn) => {
    try {
      await conn.query('SET FOREIGN_KEY_CHECKS = 0');
      const targets = [
        { table: 'items_cotizacion_evento', column: 'nombre' },
        { table: 'items_cotizacion_version_evento', column: 'nombre' },
        { table: 'servicios', column: 'nombre' },
      ];
      for (const t of targets) {
        const [cols] = await conn.query(
          `SELECT COLUMN_NAME AS column_name, DATA_TYPE AS data_type
           FROM information_schema.columns
           WHERE table_schema = ? AND table_name = ? AND column_name = ?`,
          [DB_NAME, t.table, t.column]
        );
        if (cols.length > 0 && String(cols[0].data_type).toLowerCase() !== 'text') {
          try {
            await conn.query(`ALTER TABLE ${t.table} MODIFY COLUMN ${t.column} TEXT NOT NULL`);
            console.log(`[MIGRACIÓN] ${t.table}.${t.column} modificado a TEXT.`);
          } catch (alterErr) {
            console.warn(`[MIGRACIÓN] No se pudo alterar ${t.table}.${t.column}:`, alterErr.message);
          }
        }
      }
    } finally {
      try { await conn.query('SET FOREIGN_KEY_CHECKS = 1'); } catch { /* noop */ }
    }
  });
}

export async function ensureEncargadosEmpresaColumnSize() {
  await withConnection(async (conn) => {
    try {
      await conn.query('SET FOREIGN_KEY_CHECKS = 0');
      const [cols] = await conn.query(
        `SELECT COLUMN_NAME AS column_name, CHARACTER_MAXIMUM_LENGTH AS character_maximum_length
         FROM information_schema.columns
         WHERE table_schema = ? AND table_name = 'encargados_empresa' AND column_name IN ('id','id_empresa')`,
        [DB_NAME]
      );
      for (const col of cols) {
        if (Number(col.character_maximum_length) < 100) {
          try {
            await conn.query(`ALTER TABLE encargados_empresa MODIFY COLUMN ${col.column_name} VARCHAR(200) NOT NULL`);
          } catch (alterErr) {
            console.warn(`[MIGRACIÓN] No se pudo alterar encargados_empresa.${col.column_name}:`, alterErr.message);
          }
        }
      }
    } finally {
      try { await conn.query('SET FOREIGN_KEY_CHECKS = 1'); } catch { /* noop */ }
    }
  });
}

export async function ensureEmpresasColumnSize() {
  await withConnection(async (conn) => {
    try {
      await conn.query('SET FOREIGN_KEY_CHECKS = 0');
      const [cols] = await conn.query(
        `SELECT COLUMN_NAME AS column_name, CHARACTER_MAXIMUM_LENGTH AS character_maximum_length
         FROM information_schema.columns
         WHERE table_schema = ? AND table_name = 'empresas' AND column_name = 'id'`,
        [DB_NAME]
      );
      for (const col of cols) {
        if (Number(col.character_maximum_length) < 100) {
          try {
            try { await conn.query('ALTER TABLE encargados_empresa DROP FOREIGN KEY fk_encargados_empresa'); } catch { /* noop */ }
            await conn.query('ALTER TABLE empresas MODIFY COLUMN id VARCHAR(200) NOT NULL');
            await conn.query('ALTER TABLE encargados_empresa MODIFY COLUMN id_empresa VARCHAR(200) NOT NULL');
            try {
              await conn.query('ALTER TABLE encargados_empresa ADD CONSTRAINT fk_encargados_empresa FOREIGN KEY (id_empresa) REFERENCES empresas(id) ON DELETE CASCADE ON UPDATE CASCADE');
            } catch { /* noop */ }
            console.log('[MIGRACIÓN] ✅ empresas.id ampliado a VARCHAR(200)');
          } catch (alterErr) {
            console.warn('[MIGRACIÓN] No se pudo alterar empresas.id:', alterErr.message);
          }
        }
      }
    } finally {
      try { await conn.query('SET FOREIGN_KEY_CHECKS = 1'); } catch { /* noop */ }
    }
  });
}

export async function ensureCotizacionesEventoColumnSize() {
  await withConnection(async (conn) => {
    try {
      await conn.query('SET FOREIGN_KEY_CHECKS = 0');
      const [cols] = await conn.query(
        `SELECT COLUMN_NAME AS column_name, CHARACTER_MAXIMUM_LENGTH AS character_maximum_length
         FROM information_schema.columns
         WHERE table_schema = ? AND table_name = 'cotizaciones_evento' AND column_name IN ('id_empresa','id_encargado')`,
        [DB_NAME]
      );
      for (const col of cols) {
        if (Number(col.character_maximum_length) < 100) {
          try {
            await conn.query(`ALTER TABLE cotizaciones_evento MODIFY COLUMN ${col.column_name} VARCHAR(200) NOT NULL`);
          } catch (alterErr) {
            console.warn(`[MIGRACIÓN] No se pudo alterar cotizaciones_evento.${col.column_name}:`, alterErr.message);
          }
        }
      }
    } finally {
      try { await conn.query('SET FOREIGN_KEY_CHECKS = 1'); } catch { /* noop */ }
    }
  });
}

export async function ensureManagersFromOwnerMigration() {
  await withConnection(async (conn) => {
    try {
      await conn.beginTransaction();
      const [rows] = await conn.query(`
        SELECT e.id, e.nombre, e.encargado_principal, e.correo, e.telefono, e.direccion
        FROM empresas e
        LEFT JOIN (
          SELECT id_empresa, COUNT(*) AS total
          FROM encargados_empresa
          GROUP BY id_empresa
        ) m ON m.id_empresa = e.id
        WHERE e.encargado_principal IS NOT NULL
          AND TRIM(e.encargado_principal) <> ''
          AND (m.total IS NULL OR m.total = 0)
      `);
      if (rows.length === 0) {
        await conn.commit();
        return;
      }
      console.log(`[MIGRACIÓN] Generando manager para ${rows.length} empresa(s) con encargado_principal legacy...`);
      for (const row of rows) {
        const companyId = String(row.id || '').trim();
        if (!companyId) continue;
        const managerName = String(row.encargado_principal || '').trim();
        if (!managerName) continue;
        const managerId = `mgr_mig_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        await conn.query(
          `INSERT INTO encargados_empresa
            (id, id_empresa, nombre, telefono, correo, direccion)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            managerId,
            companyId,
            managerName,
            String(row.telefono || '').trim() || null,
            String(row.correo || '').trim() || null,
            String(row.direccion || '').trim() || null,
          ]
        );
        console.log(`[MIGRACIÓN]   - ${row.nombre} -> manager "${managerName}" (${managerId})`);
      }
      await conn.commit();
      console.log(`[MIGRACIÓN] ✅ ${rows.length} manager(s) generado(s) desde encargado_principal`);
    } catch (err) {
      try { await conn.rollback(); } catch { /* noop */ }
      console.error('[MIGRACIÓN] Error generando managers desde encargado_principal:', err.message);
    }
  });
}
