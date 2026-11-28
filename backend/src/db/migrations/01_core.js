import { DB_NAME, REQUIRED_TABLES, withConnection, getTableColumns } from './_helpers.js';
import { ensurePasswordHash } from '../../helpers/password.js';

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
