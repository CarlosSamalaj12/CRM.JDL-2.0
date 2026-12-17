import { withConnection, getTableColumns } from './_helpers.js';

/**
 * 4 alineaciones DDL que antes corrían inline en cada arranque de server.cjs (`start()`).
 * Ahora están versionadas dentro del registro `MIGRATIONS` y controladas por `migration_log`.
 */

export async function ensureInformeImagenesUrlMediumText() {
  try {
    await withConnection(async (conn) => {
      const [cols] = await conn.query(
        `SELECT COLUMN_TYPE AS column_type FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'informe_imagenes' AND COLUMN_NAME = 'url'`
      );
      const colType = String(cols?.[0]?.column_type ?? cols?.[0]?.COLUMN_TYPE ?? '').toLowerCase();
      if (cols.length > 0 && !colType.includes('text')) {
        await conn.query('ALTER TABLE informe_imagenes MODIFY COLUMN url MEDIUMTEXT NOT NULL');
        console.log('[MIGRACIÓN] informe_imagenes.url ampliada a MEDIUMTEXT para soportar Base64.');
      }
    });
  } catch (migErr) {
    console.warn('[MIGRACIÓN] No se pudo ampliar informe_imagenes.url:', migErr.message);
  }
}

export async function ensureRecordatoriosFinalizadoColumn() {
  try {
    await withConnection(async (conn) => {
      const colSet = await getTableColumns(conn, 'recordatorios_evento');
      if (!colSet.has('finalizado')) {
        await conn.query('ALTER TABLE recordatorios_evento ADD COLUMN finalizado TINYINT(1) DEFAULT 0');
        console.log('[MIGRACIÓN] Columna finalizado agregada a recordatorios_evento.');
      }
    });
  } catch (migErr) {
    console.warn('[MIGRACIÓN] No se pudo agregar columna finalizado:', migErr.message);
  }
}

export async function ensureHabitacionCatalogosMediaColumns() {
  try {
    await withConnection(async (conn) => {
      const colSet = await getTableColumns(conn, 'habitacion_catalogos');
      if (colSet.size === 0) return;
      if (!colSet.has('tipo_plantilla')) {
        await conn.query("ALTER TABLE habitacion_catalogos ADD COLUMN tipo_plantilla VARCHAR(50) NOT NULL DEFAULT 'confirmacion' AFTER descripcion");
        console.log('[MIGRACIÓN] Columna tipo_plantilla agregada a habitacion_catalogos.');
      }
      if (!colSet.has('imagen_url')) {
        await conn.query('ALTER TABLE habitacion_catalogos ADD COLUMN imagen_url MEDIUMTEXT NULL AFTER plantilla_correo_cuerpo');
        console.log('[MIGRACIÓN] Columna imagen_url agregada a habitacion_catalogos.');
      } else {
        try {
          await conn.query('ALTER TABLE habitacion_catalogos MODIFY COLUMN imagen_url MEDIUMTEXT NULL');
        } catch { /* ya MEDIUMTEXT */ }
      }
    });
  } catch (migErr) {
    console.warn('[MIGRACIÓN] Error asegurando columnas en habitacion_catalogos:', migErr.message);
  }
}

export async function ensureSeguimientoCotizacionesView() {
  try {
    await withConnection(async (conn) => {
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
      console.log('[MIGRACIÓN] Vista tbl_seguimientocotizaciones actualizada (incluye Mantenimiento como 8).');
    });
  } catch (viewErr) {
    console.warn('[MIGRACIÓN] No se pudo recrear vista tbl_seguimientocotizaciones:', viewErr.message);
  }
}
