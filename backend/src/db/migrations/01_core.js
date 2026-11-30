import { DB_NAME, REQUIRED_TABLES, withConnection, getTableColumns } from './_helpers.js';
import { ensurePasswordHash } from '../../helpers/password.js';

const BASE_USUARIOS_DDL = `
  CREATE TABLE IF NOT EXISTS usuarios (
    id VARCHAR(30) NOT NULL,
    nombre VARCHAR(160) NOT NULL,
    nombre_usuario VARCHAR(120) NULL,
    nombre_completo VARCHAR(200) NULL,
    correo VARCHAR(200) NULL,
    telefono VARCHAR(80) NULL,
    contrasena VARCHAR(255) NULL,
    firma_data_url LONGTEXT NULL,
    avatar_data_url LONGTEXT NULL,
    activo TINYINT(1) NOT NULL DEFAULT 1,
    influye_meta_ventas TINYINT(1) NOT NULL DEFAULT 0,
    metas_mensuales_json LONGTEXT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
`;

const BASE_REQUIRED_TABLES_DDL = [
  `CREATE TABLE IF NOT EXISTS salones (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    nombre VARCHAR(120) NOT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_salones_nombre (nombre)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  BASE_USUARIOS_DDL,
  `CREATE TABLE IF NOT EXISTS empresas (
    id VARCHAR(30) NOT NULL,
    nombre VARCHAR(200) NOT NULL,
    encargado_principal VARCHAR(200) NULL,
    correo VARCHAR(200) NULL,
    nit VARCHAR(64) NULL,
    razon_social VARCHAR(220) NULL,
    tipo_evento VARCHAR(120) NULL,
    direccion VARCHAR(300) NULL,
    telefono VARCHAR(80) NULL,
    notas TEXT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS encargados_empresa (
    id VARCHAR(30) NOT NULL,
    id_empresa VARCHAR(30) NOT NULL,
    nombre VARCHAR(200) NOT NULL,
    telefono VARCHAR(80) NULL,
    correo VARCHAR(200) NULL,
    direccion VARCHAR(300) NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_encargados_empresa (id_empresa)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS eventos (
    id VARCHAR(30) NOT NULL,
    id_grupo VARCHAR(120) NULL,
    nombre VARCHAR(240) NOT NULL,
    nombre_salon VARCHAR(120) NOT NULL,
    fecha_evento DATE NOT NULL,
    fecha_inicio_reserva DATE NULL,
    fecha_fin_reserva DATE NULL,
    hora_inicio TIME NOT NULL,
    hora_fin TIME NOT NULL,
    estado VARCHAR(80) NOT NULL,
    id_usuario VARCHAR(30) NULL,
    pax INT NULL,
    notas TEXT NULL,
    cotizacion_json LONGTEXT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_eventos_grupo (id_grupo),
    KEY idx_eventos_fecha_salon (fecha_evento, nombre_salon),
    KEY idx_eventos_usuario (id_usuario)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS cotizaciones_evento (
    id_evento VARCHAR(30) NOT NULL,
    id_empresa VARCHAR(30) NULL,
    id_encargado VARCHAR(30) NULL,
    nombre_empresa VARCHAR(200) NULL,
    nombre_encargado VARCHAR(200) NULL,
    contacto VARCHAR(200) NULL,
    correo VARCHAR(200) NULL,
    facturar_a VARCHAR(220) NULL,
    direccion VARCHAR(300) NULL,
    tipo_evento VARCHAR(120) NULL,
    lugar VARCHAR(160) NULL,
    horario_texto VARCHAR(180) NULL,
    codigo VARCHAR(120) NULL,
    fecha_documento DATE NULL,
    telefono VARCHAR(80) NULL,
    nit VARCHAR(64) NULL,
    personas INT NULL,
    fecha_evento DATE NULL,
    folio VARCHAR(120) NULL,
    fecha_fin DATE NULL,
    fecha_max_pago DATE NULL,
    tipo_pago VARCHAR(120) NULL,
    notas_internas TEXT NULL,
    notas TEXT NULL,
    cotizado_en_iso VARCHAR(50) NULL,
    json_crudo LONGTEXT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id_evento),
    KEY idx_cotizaciones_empresa (id_empresa),
    KEY idx_cotizaciones_encargado (id_encargado)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS items_cotizacion_evento (
    id VARCHAR(200) NOT NULL,
    id_evento VARCHAR(30) NOT NULL,
    id_servicio VARCHAR(30) NULL,
    fecha_servicio DATE NULL,
    cantidad DECIMAL(12,2) NOT NULL DEFAULT 0,
    precio DECIMAL(12,2) NOT NULL DEFAULT 0,
    nombre TEXT NOT NULL,
    descripcion TEXT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_items_cotizacion_evento (id_evento),
    KEY idx_items_cotizacion_servicio (id_servicio)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS historial_evento (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    clave_evento VARCHAR(120) NOT NULL,
    cambiado_en_iso VARCHAR(50) NULL,
    cambiado_en DATETIME NULL,
    id_usuario_actor VARCHAR(30) NULL,
    nombre_actor VARCHAR(200) NULL,
    cambio_texto TEXT NOT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_historial_clave_evento (clave_evento),
    KEY idx_historial_usuario_actor (id_usuario_actor)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS recordatorios_evento (
    id VARCHAR(30) NOT NULL,
    clave_evento VARCHAR(120) NOT NULL,
    fecha_recordatorio DATE NULL,
    hora_recordatorio TIME NULL,
    medio VARCHAR(80) NOT NULL,
    notas TEXT NULL,
    creado_en_iso VARCHAR(50) NULL,
    creado_en DATETIME NULL,
    id_usuario_creador VARCHAR(30) NULL,
    finalizado TINYINT(1) DEFAULT 0,
    creado_en_fila TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_recordatorios_clave_evento (clave_evento),
    KEY idx_recordatorios_fecha_hora (fecha_recordatorio, hora_recordatorio)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS anticipos_evento (
    id VARCHAR(30) NOT NULL,
    id_evento VARCHAR(30) NOT NULL,
    fecha_anticipo DATE NOT NULL,
    monto DECIMAL(12,2) NOT NULL DEFAULT 0,
    tipo_pago VARCHAR(40) NOT NULL DEFAULT 'Efectivo',
    descripcion VARCHAR(255) NULL,
    creado_en_iso VARCHAR(50) NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_anticipos_evento (id_evento, fecha_anticipo)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export async function ensureMigrationLogTable() {
  await withConnection(async (conn) => {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS migration_log (
        name VARCHAR(120) NOT NULL PRIMARY KEY,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  });
}

export async function ensureAppStateExtraStructure() {
  await withConnection(async (conn) => {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS app_state_kv (
        clave VARCHAR(120) NOT NULL,
        valor_json LONGTEXT NULL,
        actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (clave)
      )
    `);
    await conn.query(`
      CREATE TABLE IF NOT EXISTS checklists_evento (
        id_evento VARCHAR(120) NOT NULL PRIMARY KEY,
        checklist_json LONGTEXT NOT NULL,
        actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_checklist_actualizado (actualizado_en)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    await conn.query(`
      CREATE TABLE IF NOT EXISTS checklist_links_publicos (
        id VARCHAR(120) NOT NULL PRIMARY KEY,
        token VARCHAR(120) NOT NULL UNIQUE,
        id_evento VARCHAR(120) NOT NULL,
        datos_json LONGTEXT NOT NULL,
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_clp_token (token),
        INDEX idx_clp_evento (id_evento)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
  });
}

export async function ensureDocumentSequenceStructure() {
  await withConnection(async (conn) => {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS doc_sequence (
        scope VARCHAR(40) NOT NULL,
        last_value BIGINT UNSIGNED NOT NULL DEFAULT 0,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (scope)
      )
    `);
    await conn.query(
      `INSERT INTO doc_sequence (scope, last_value) VALUES ('COT', 0)
       ON DUPLICATE KEY UPDATE scope = VALUES(scope)`
    );
  });
}

export async function ensureUsersExtendedStructure() {
  await withConnection(async (conn) => {
    await conn.query(BASE_USUARIOS_DDL);
    const colSet = await getTableColumns(conn, 'usuarios');
    if (!colSet.has('nombre_usuario')) {
      await conn.query('ALTER TABLE usuarios ADD COLUMN nombre_usuario VARCHAR(120) NULL');
    }
    if (!colSet.has('nombre_completo')) {
      await conn.query('ALTER TABLE usuarios ADD COLUMN nombre_completo VARCHAR(200) NULL');
    }
    if (!colSet.has('correo')) {
      await conn.query('ALTER TABLE usuarios ADD COLUMN correo VARCHAR(200) NULL');
    }
    if (!colSet.has('telefono')) {
      await conn.query('ALTER TABLE usuarios ADD COLUMN telefono VARCHAR(80) NULL');
    }
    if (!colSet.has('contrasena')) {
      await conn.query('ALTER TABLE usuarios ADD COLUMN contrasena VARCHAR(255) NULL');
    }
    if (!colSet.has('firma_data_url')) {
      await conn.query('ALTER TABLE usuarios ADD COLUMN firma_data_url LONGTEXT NULL');
    }
    if (!colSet.has('avatar_data_url')) {
      await conn.query('ALTER TABLE usuarios ADD COLUMN avatar_data_url LONGTEXT NULL');
    }
    if (!colSet.has('activo')) {
      await conn.query('ALTER TABLE usuarios ADD COLUMN activo TINYINT(1) NOT NULL DEFAULT 1');
    }
    if (!colSet.has('influye_meta_ventas')) {
      await conn.query('ALTER TABLE usuarios ADD COLUMN influye_meta_ventas TINYINT(1) NOT NULL DEFAULT 0');
    }
    if (!colSet.has('metas_mensuales_json')) {
      await conn.query('ALTER TABLE usuarios ADD COLUMN metas_mensuales_json LONGTEXT NULL');
    }
    if (!colSet.has('tiers_comision_json')) {
      await conn.query('ALTER TABLE usuarios ADD COLUMN tiers_comision_json LONGTEXT NULL');
    }
    if (!colSet.has('rol')) {
      await conn.query("ALTER TABLE usuarios ADD COLUMN rol VARCHAR(50) NOT NULL DEFAULT 'vendedor'");
    }
    if (!colSet.has('equipo_id')) {
      await conn.query('ALTER TABLE usuarios ADD COLUMN equipo_id INT NULL');
    }
    if (!colSet.has('puede_autorizar_descuento')) {
      await conn.query('ALTER TABLE usuarios ADD COLUMN puede_autorizar_descuento TINYINT(1) NOT NULL DEFAULT 0');
    }
    if (!colSet.has('puede_usar_checklist')) {
      await conn.query('ALTER TABLE usuarios ADD COLUMN puede_usar_checklist TINYINT(1) NOT NULL DEFAULT 0');
    }
  });
}

export async function ensureEquiposTrabajoStructure() {
  await withConnection(async (conn) => {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS equipos_trabajo (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nombre VARCHAR(100) NOT NULL,
        descripcion TEXT,
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  });
}

export async function ensureRequiredTables() {
  await withConnection(async (conn) => {
    for (const ddl of BASE_REQUIRED_TABLES_DDL) {
      await conn.query(ddl);
    }
    const [rows] = await conn.query(
      `SELECT TABLE_NAME AS table_name FROM information_schema.tables WHERE table_schema = ?`,
      [DB_NAME]
    );
    const existing = new Set((rows || []).map((r) => String(r.table_name ?? r.TABLE_NAME ?? '').toLowerCase()));
    const missing = REQUIRED_TABLES.filter((t) => !existing.has(t));
    if (missing.length) {
      throw new Error(`Faltan tablas requeridas: ${missing.join(', ')}`);
    }
  });
}

export async function ensureDefaultUserCarlos() {
  await withConnection(async (conn) => {
    const username = 'csamalaj';
    const [existing] = await conn.query(
      'SELECT id FROM usuarios WHERE nombre_usuario = ? LIMIT 1',
      [username]
    );
    if (existing.length) return;
    const id = `usr_${Date.now()}`;
    const passwordHash = await ensurePasswordHash('12031991');
    await conn.query(
      `
        INSERT INTO usuarios
          (id, nombre, nombre_usuario, nombre_completo, correo, telefono, contrasena, firma_data_url, avatar_data_url, activo, rol)
        VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, 1, 'admin')
      `,
      [
        id,
        'Carlos Roberto Samalaj',
        username,
        'Carlos Roberto Samalaj',
        'sistemas@jardinesdellago.com',
        '54140195',
        passwordHash,
      ]
    );
  });
}
