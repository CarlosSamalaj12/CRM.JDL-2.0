import { withConnection, getTableColumns, hasIndex, createIndexSafe } from './_helpers.js';

export async function ensureRepairDesyncedInformes() {
  try {
    await withConnection(async (conn) => {
      const [inf1146] = await conn.query(
        "SELECT id, id_ocupacion FROM informes_eventos WHERE id = 1146 OR id_ocupacion LIKE '%10dcf44a%'"
      );
      for (const inf of inf1146) {
        await conn.query("UPDATE informes_eventos SET id_ocupacion = 'evt_10dcf44a' WHERE id = ?", [inf.id]);

        const [dias] = await conn.query(
          'SELECT id, fecha_evento, descripcion_montaje FROM informe_dias_detalle WHERE informe_id = ? ORDER BY id ASC LIMIT 1',
          [inf.id]
        );
        if (dias.length > 0) {
          const d1 = dias[0];
          let parsed;
          try {
            parsed = typeof d1.descripcion_montaje === 'string'
              ? JSON.parse(d1.descripcion_montaje)
              : (d1.descripcion_montaje || {});
          } catch {
            parsed = {};
          }
          parsed._v = 2;
          parsed.salon = 'Mesa Reservada';
          parsed.horario = '19:00:00 - 21:00:00';
          if (Array.isArray(parsed.montajes) && parsed.montajes.length > 0) {
            parsed.montajes[0].salon = 'Mesa Reservada';
            parsed.montajes[0].horario = '19:00:00 - 21:00:00';
          } else {
            parsed.montajes = [{ salon: 'Mesa Reservada', horario: '19:00:00 - 21:00:00', tipo: 'Personalizado' }];
          }
          await conn.query(
            "UPDATE informe_dias_detalle SET fecha_evento = '2026-09-24', descripcion_montaje = ? WHERE id = ?",
            [JSON.stringify(parsed), d1.id]
          );
          console.log(`[MIGRACIÓN] Informe #${inf.id} reparado: Día 1 en 2026-09-24 (Mesa Reservada 19:00 - 21:00).`);
        }
      }
    });
  } catch (err) {
    console.warn('[ensureRepairDesyncedInformes]', err.message);
  }
}

export async function ensureInformeConflictGuardStructure() {
  try {
    await withConnection(async (conn) => {
      await conn.query(`
        CREATE TABLE IF NOT EXISTS reserva_salones_fechas (
          id VARCHAR(64) PRIMARY KEY,
          reserva_id VARCHAR(64) NOT NULL,
          salon VARCHAR(100) NOT NULL,
          fecha_inicio DATE NOT NULL,
          fecha_fin DATE NOT NULL,
          hora_inicio TIME NOT NULL,
          hora_fin TIME NOT NULL,
          is_principal TINYINT(1) DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          deleted_at DATETIME NULL,
          INDEX idx_reserva_id (reserva_id),
          INDEX idx_fechas_salon (fecha_inicio, fecha_fin, salon),
          INDEX idx_deleted_at (deleted_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      const infColSet = await getTableColumns(conn, 'informes_eventos');
      if (!infColSet.has('id_reserva_origen')) {
        await conn.query('ALTER TABLE informes_eventos ADD COLUMN id_reserva_origen VARCHAR(64) NULL AFTER id_ocupacion');
      }
      if (!infColSet.has('estado')) {
        await conn.query("ALTER TABLE informes_eventos ADD COLUMN estado VARCHAR(32) DEFAULT 'activo' AFTER version");
      }
      if (!infColSet.has('deleted_at')) {
        await conn.query('ALTER TABLE informes_eventos ADD COLUMN deleted_at DATETIME NULL AFTER estado');
      }
      if (!infColSet.has('deleted_by')) {
        await conn.query('ALTER TABLE informes_eventos ADD COLUMN deleted_by INT NULL AFTER deleted_at');
      }

      const diasColSet = await getTableColumns(conn, 'informe_dias_detalle');
      if (!diasColSet.has('slot_detalle_id')) {
        await conn.query('ALTER TABLE informe_dias_detalle ADD COLUMN slot_detalle_id VARCHAR(64) NULL AFTER informe_id');
      }

      const histColSet = await getTableColumns(conn, 'informe_historial');
      if (!histColSet.has('rol_usuario')) {
        await conn.query('ALTER TABLE informe_historial ADD COLUMN rol_usuario VARCHAR(50) NULL AFTER usuario_id');
      }

      try {
        await conn.query(
          'ALTER TABLE cotizaciones_evento MODIFY COLUMN id_empresa VARCHAR(200) NULL DEFAULT NULL, MODIFY COLUMN id_encargado VARCHAR(200) NULL DEFAULT NULL'
        );
      } catch { /* ya nullable */ }

      try {
        await createIndexSafe(conn, 'informes_eventos', 'idx_informes_id_reserva_origen', 'id_reserva_origen');
        await createIndexSafe(conn, 'informes_eventos', 'idx_informes_estado', 'estado');
        await createIndexSafe(conn, 'informes_eventos', 'idx_informes_deleted_at', 'deleted_at');
        await createIndexSafe(conn, 'informe_dias_detalle', 'idx_informe_dias_slot', 'slot_detalle_id');
        await createIndexSafe(conn, 'informe_dias_detalle', 'idx_informe_dias_fecha', 'fecha_evento');
      } catch { /* índices ya creados */ }
    });
  } catch (err) {
    console.warn('[ensureInformeConflictGuardStructure]', err.message);
  }
}

export async function ensurePosiblesVentasStructure() {
  await withConnection(async (conn) => {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS posibles_ventas (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        nombre_cliente VARCHAR(200) NOT NULL,
        telefono VARCHAR(80) NULL,
        correo VARCHAR(200) NULL,
        fecha_evento DATE NULL,
        salones_json TEXT NULL,
        pax INT NULL,
        servicios_json TEXT NULL,
        notas TEXT NULL,
        vendedor_id VARCHAR(120) NULL,
        creado_por_id VARCHAR(120) NULL,
        estado VARCHAR(30) NOT NULL DEFAULT 'pendiente',
        ultimo_seguimiento_en TIMESTAMP NULL DEFAULT NULL,
        evento_id VARCHAR(120) NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        deleted_at TIMESTAMP NULL DEFAULT NULL,
        deleted_por_id VARCHAR(120) NULL,
        deleted_por_nombre VARCHAR(200) NULL,
        PRIMARY KEY (id),
        KEY idx_posibles_ventas_vendedor (vendedor_id),
        KEY idx_posibles_ventas_creador (creado_por_id),
        KEY idx_posibles_ventas_estado (estado),
        KEY idx_posibles_ventas_deleted_at (deleted_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  });
}

export async function ensurePosiblesVentasSoftDelete() {
  await withConnection(async (conn) => {
    const colSet = await getTableColumns(conn, 'posibles_ventas');
    if (!colSet.has('deleted_at')) {
      await conn.query('ALTER TABLE posibles_ventas ADD COLUMN deleted_at TIMESTAMP NULL DEFAULT NULL');
    }
    if (!colSet.has('deleted_por_id')) {
      await conn.query('ALTER TABLE posibles_ventas ADD COLUMN deleted_por_id VARCHAR(120) NULL');
    }
    if (!colSet.has('deleted_por_nombre')) {
      await conn.query('ALTER TABLE posibles_ventas ADD COLUMN deleted_por_nombre VARCHAR(200) NULL');
    }
    if (!(await hasIndex(conn, 'posibles_ventas', 'idx_posibles_ventas_deleted_at'))) {
      await conn.query('ALTER TABLE posibles_ventas ADD KEY idx_posibles_ventas_deleted_at (deleted_at)');
    }
  });
}

export async function ensureHistorialPosiblesVentas() {
  await withConnection(async (conn) => {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS historial_posibles_ventas (
        id VARCHAR(100) NOT NULL,
        id_posible_venta BIGINT UNSIGNED NOT NULL,
        accion VARCHAR(40) NOT NULL,
        id_usuario_actor VARCHAR(120) NULL,
        nombre_usuario_actor VARCHAR(200) NULL,
        snapshot_json LONGTEXT NULL,
        detalle TEXT NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_hist_pv_id (id_posible_venta),
        KEY idx_hist_pv_accion (accion),
        KEY idx_hist_pv_fecha (creado_en)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  });
}

export async function ensurePosiblesVentasSeguimiento() {
  await withConnection(async (conn) => {
    const colSet = await getTableColumns(conn, 'posibles_ventas');
    if (!colSet.has('ultimo_seguimiento_en')) {
      await conn.query('ALTER TABLE posibles_ventas ADD COLUMN ultimo_seguimiento_en TIMESTAMP NULL DEFAULT NULL');
    }
  });
}

export async function ensurePosiblesVentasEventoId() {
  await withConnection(async (conn) => {
    const colSet = await getTableColumns(conn, 'posibles_ventas');
    if (!colSet.has('evento_id')) {
      await conn.query('ALTER TABLE posibles_ventas ADD COLUMN evento_id VARCHAR(120) NULL');
    }
  });
}

export async function ensurePosiblesVentasPrimerSeguimiento() {
  await withConnection(async (conn) => {
    const colSet = await getTableColumns(conn, 'posibles_ventas');
    if (!colSet.has('primer_seguimiento_en')) {
      await conn.query('ALTER TABLE posibles_ventas ADD COLUMN primer_seguimiento_en TIMESTAMP NULL DEFAULT NULL');
    }
  });
}

export async function ensurePosiblesVentasAsignadoEn() {
  await withConnection(async (conn) => {
    const colSet = await getTableColumns(conn, 'posibles_ventas');
    if (!colSet.has('asignado_en')) {
      await conn.query('ALTER TABLE posibles_ventas ADD COLUMN asignado_en TIMESTAMP NULL DEFAULT NULL');
    }
    if (!(await hasIndex(conn, 'posibles_ventas', 'idx_posibles_ventas_asignado_en'))) {
      await conn.query('ALTER TABLE posibles_ventas ADD KEY idx_posibles_ventas_asignado_en (asignado_en)');
    }
    await conn.query('UPDATE posibles_ventas SET asignado_en = creado_en WHERE asignado_en IS NULL AND vendedor_id IS NOT NULL');
    try {
      await conn.query(`
        UPDATE posibles_ventas pv
        JOIN eventos e ON e.id = pv.evento_id OR e.id = SUBSTRING_INDEX(pv.evento_id, '_s', 1)
        SET pv.primer_seguimiento_en = COALESCE(pv.primer_seguimiento_en, e.creado_en),
            pv.ultimo_seguimiento_en = COALESCE(pv.ultimo_seguimiento_en, e.actualizado_en, e.creado_en)
        WHERE pv.evento_id IS NOT NULL AND pv.primer_seguimiento_en IS NULL
      `);
    } catch { /* ignorar si no aplica */ }
  });
}

export async function ensurePosiblesVentasNotificacionesRenombradas() {
  await withConnection(async (conn) => {
    await conn.query(
      `UPDATE notificaciones
          SET titulo = 'Nuevo evento asignado'
        WHERE tipo = 'posible_venta'
          AND titulo IN ('Nueva posible venta asignada', 'Nueva posible venta', 'Posible venta asignada')`
    );
    await conn.query(
      `UPDATE notificaciones
          SET titulo = 'Evento reasignado'
        WHERE tipo = 'posible_venta'
          AND titulo IN ('Reasignación de posible venta', 'Posible venta reasignada', 'Reasignada')`
    );
  });
}
