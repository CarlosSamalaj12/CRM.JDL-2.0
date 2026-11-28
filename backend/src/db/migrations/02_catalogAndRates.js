import { DB_NAME, str, withConnection } from './_helpers.js';

export async function ensureServiceCatalogStructure() {
  await withConnection(async (conn) => {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS categorias_servicio (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        nombre VARCHAR(200) NOT NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        activo TINYINT(1) NOT NULL DEFAULT 1,
        PRIMARY KEY (id),
        UNIQUE KEY uq_categorias_servicio_nombre (nombre)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS subcategorias_servicio (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        id_categoria BIGINT UNSIGNED NOT NULL,
        nombre VARCHAR(500) NOT NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        activo TINYINT(1) NOT NULL DEFAULT 1,
        PRIMARY KEY (id),
        UNIQUE KEY uq_subcategorias_servicio (id_categoria, nombre),
        KEY idx_subcategorias_servicio_categoria (id_categoria),
        CONSTRAINT fk_subcategorias_categoria FOREIGN KEY (id_categoria) REFERENCES categorias_servicio (id) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    try {
      await conn.query('ALTER TABLE subcategorias_servicio MODIFY COLUMN nombre VARCHAR(500) NOT NULL');
    } catch { /* ya actualizada */ }

    await conn.query(`
      CREATE TABLE IF NOT EXISTS servicios (
        id VARCHAR(30) NOT NULL,
        nombre VARCHAR(300) NOT NULL,
        precio DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        descripcion TEXT NULL,
        id_categoria BIGINT UNSIGNED NULL,
        id_subcategoria BIGINT UNSIGNED NULL,
        modo_cantidad VARCHAR(12) NOT NULL DEFAULT 'MANUAL',
        activo TINYINT(1) NOT NULL DEFAULT 1,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_servicios_categoria (id_categoria),
        KEY idx_servicios_subcategoria (id_subcategoria),
        CONSTRAINT fk_servicios_categoria FOREIGN KEY (id_categoria) REFERENCES categorias_servicio (id) ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT fk_servicios_subcategoria FOREIGN KEY (id_subcategoria) REFERENCES subcategorias_servicio (id) ON DELETE SET NULL ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    try {
      const [cols] = await conn.query(
        "SELECT COLUMN_NAME AS column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'servicios' AND column_name = 'activo'",
        [DB_NAME]
      );
      if (cols.length === 0) {
        await conn.query('ALTER TABLE servicios ADD COLUMN activo TINYINT(1) NOT NULL DEFAULT 1');
      }
    } catch { /* ignorar */ }

    try {
      await conn.query('ALTER TABLE servicios MODIFY COLUMN id VARCHAR(255) NOT NULL');
    } catch { /* ya ampliada */ }
  });
}

export async function ensureExchangeRateHistoryStructure() {
  try {
    await withConnection(async (conn) => {
      await conn.query(`
        CREATE TABLE IF NOT EXISTS tipo_cambio_historial (
          id VARCHAR(64) NOT NULL,
          fecha_vigencia DATE NOT NULL,
          tasa DECIMAL(10, 4) NOT NULL,
          notas VARCHAR(255) NULL,
          creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_tch_fecha_vigencia (fecha_vigencia)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      const [existingRows] = await conn.query('SELECT COUNT(*) AS total FROM tipo_cambio_historial');
      const total = Number(existingRows?.[0]?.total || 0);
      if (total === 0) {
        let initialRate = 7.75;
        try {
          const [kv] = await conn.query("SELECT valor_json FROM app_state_kv WHERE clave = 'exchangeRate' LIMIT 1");
          if (kv.length > 0 && kv[0].valor_json) {
            const parsed = Number(JSON.parse(kv[0].valor_json));
            if (Number.isFinite(parsed) && parsed > 0) initialRate = parsed;
          }
        } catch { /* fallback 7.75 */ }
        const initialId = 'tch_' + Date.now();
        await conn.query(
          "INSERT INTO tipo_cambio_historial (id, fecha_vigencia, tasa, notas) VALUES (?, '2024-01-01', ?, 'Tasa base inicial del sistema')",
          [initialId, initialRate]
        );
        console.log(`[ExchangeRate] Tabla tipo_cambio_historial inicializada con tasa Q ${initialRate} (vigente desde 2024-01-01)`);
      }
    });
  } catch (err) {
    console.error('[ExchangeRate] Error en ensureExchangeRateHistoryStructure:', err);
  }
}

export async function ensurePlantillasStructure() {
  await withConnection(async (conn) => {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS plantillas_cotizacion (
        id VARCHAR(255) NOT NULL,
        nombre VARCHAR(255) NOT NULL,
        activo TINYINT(1) NOT NULL DEFAULT 1,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS plantillas_cotizacion_items (
        id VARCHAR(255) NOT NULL,
        id_plantilla VARCHAR(255) NOT NULL,
        id_servicio VARCHAR(255) NULL,
        nombre_servicio VARCHAR(300) NULL,
        cantidad DECIMAL(12,2) NOT NULL DEFAULT 1.00,
        precio_unitario DECIMAL(12,2) NULL,
        modo_cantidad VARCHAR(20) NOT NULL DEFAULT 'MANUAL',
        orden INT NOT NULL DEFAULT 0,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_pci_plantilla (id_plantilla),
        KEY idx_pci_servicio (id_servicio),
        CONSTRAINT fk_pci_plantilla FOREIGN KEY (id_plantilla) REFERENCES plantillas_cotizacion (id) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT fk_pci_servicio FOREIGN KEY (id_servicio) REFERENCES servicios (id) ON DELETE SET NULL ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    const [existingRows] = await conn.query('SELECT COUNT(*) AS total FROM plantillas_cotizacion');
    const totalCount = Number(existingRows?.[0]?.total || 0);
    if (totalCount === 0) {
      const [kvRows] = await conn.query(
        "SELECT clave, valor_json FROM app_state_kv WHERE clave IN ('quoteServiceTemplates', 'quickTemplates') ORDER BY CASE WHEN clave = 'quoteServiceTemplates' THEN 1 ELSE 2 END"
      );
      let legacyTemplates = [];
      for (const r of kvRows) {
        if (r.valor_json) {
          try {
            const parsed = JSON.parse(r.valor_json);
            if (Array.isArray(parsed) && parsed.length > 0) {
              legacyTemplates = parsed;
              break;
            }
          } catch { /* ignorar JSON inválido */ }
        }
      }

      if (legacyTemplates.length > 0) {
        console.log(`[MIGRACIÓN] Migrando ${legacyTemplates.length} plantillas hacia tablas relacionales...`);
        for (const tpl of legacyTemplates) {
          const tplId = str(tpl.id).trim() || ('tpl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6));
          const tplName = str(tpl.name || 'Plantilla').trim();
          await conn.query(
            'INSERT INTO plantillas_cotizacion (id, nombre, activo) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE nombre = VALUES(nombre)',
            [tplId, tplName]
          );

          const items = Array.isArray(tpl.items) ? tpl.items : [];
          for (let idx = 0; idx < items.length; idx++) {
            const it = items[idx];
            const rawServiceId = str(it.serviceId || it.id || '').trim();
            const rawName = str(it.name || '').trim();
            let resolvedServiceId = null;

            if (rawServiceId) {
              const [svcById] = await conn.query('SELECT id FROM servicios WHERE id = ? LIMIT 1', [rawServiceId]);
              if (svcById.length > 0) {
                resolvedServiceId = str(svcById[0].id);
              }
            }
            if (!resolvedServiceId && rawName) {
              const [svcByName] = await conn.query('SELECT id FROM servicios WHERE LOWER(TRIM(nombre)) = LOWER(TRIM(?)) LIMIT 1', [rawName]);
              if (svcByName.length > 0) {
                resolvedServiceId = str(svcByName[0].id);
              }
            }

            const itemId = it.id && it.id !== rawServiceId
              ? str(it.id).trim()
              : `${tplId}_item_${idx + 1}_${Math.random().toString(36).slice(2, 6)}`;
            await conn.query(
              `INSERT INTO plantillas_cotizacion_items
                 (id, id_plantilla, id_servicio, nombre_servicio, cantidad, precio_unitario, modo_cantidad, orden)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE
                 id_servicio = VALUES(id_servicio),
                 nombre_servicio = VALUES(nombre_servicio),
                 cantidad = VALUES(cantidad),
                 precio_unitario = VALUES(precio_unitario),
                 modo_cantidad = VALUES(modo_cantidad),
                 orden = VALUES(orden)`,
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
        }
        console.log('[MIGRACIÓN] Plantillas migradas exitosamente a plantillas_cotizacion y plantillas_cotizacion_items.');
      }
    }
  });
}

export async function ensureMenuMontajeCatalogStructure() {
  // Catálogo legacy de menús y montajes deshabilitado / mantenido en registro por trazabilidad.
}
