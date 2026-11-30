import { DB_NAME, withConnection, createIndexSafe } from './_helpers.js';

export async function ensurePushSubscriptionsTable() {
  await withConnection(async (conn) => {
    await conn.query('DROP TABLE IF EXISTS usuarios_fcm_tokens');
    await conn.query('DROP TABLE IF EXISTS usuarios_push_subscriptions');
    await conn.query(`
      CREATE TABLE IF NOT EXISTS push_subscriptions (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        usuario_id VARCHAR(120) NOT NULL,
        endpoint TEXT NOT NULL,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        user_agent VARCHAR(500) NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_push_subscriptions_usuario (usuario_id),
        UNIQUE KEY uq_push_endpoint (endpoint(500))
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  });
}

export async function ensureUnifyPushSubscriptions() {
  await withConnection(async (conn) => {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS push_subscriptions (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        usuario_id VARCHAR(120) NOT NULL,
        endpoint TEXT NOT NULL,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        user_agent VARCHAR(500) DEFAULT NULL,
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_push_endpoint (endpoint(255)),
        KEY idx_push_subscriptions_usuario (usuario_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    const [tblCheck] = await conn.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema = ? AND table_name = 'usuarios_push_subscriptions' LIMIT 1",
      [DB_NAME]
    );
    if (tblCheck.length > 0) {
      const [rows] = await conn.query('SELECT usuario_id, endpoint, p256dh, auth, creado_en FROM usuarios_push_subscriptions');
      let count = 0;
      for (const r of rows) {
        if (!r.endpoint) continue;
        await conn.query(
          `INSERT INTO push_subscriptions (usuario_id, endpoint, p256dh, auth, creado_en)
           VALUES (?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             usuario_id = VALUES(usuario_id),
             p256dh = VALUES(p256dh),
             auth = VALUES(auth)`,
          [String(r.usuario_id).trim(), String(r.endpoint).trim(), String(r.p256dh).trim(), String(r.auth).trim(), r.creado_en]
        );
        count++;
      }
      await conn.query('DROP TABLE IF EXISTS usuarios_push_subscriptions');
      console.log(`[MIGRATION] ${count} suscripciones push migradas y usuarios_push_subscriptions eliminada`);
    }
  });
}

export async function ensureChecklistsEventoTableAndMigration() {
  await withConnection(async (conn) => {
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

    const [countRows] = await conn.query('SELECT COUNT(*) AS total FROM checklists_evento');
    const currentCount = Number(countRows?.[0]?.total || 0);

    if (currentCount === 0) {
      const [kvRows] = await conn.query("SELECT valor_json FROM app_state_kv WHERE clave = 'eventChecklists' LIMIT 1");
      if (kvRows && kvRows.length > 0 && kvRows[0].valor_json) {
        try {
          const map = JSON.parse(kvRows[0].valor_json);
          const entries = Object.entries(map || {});
          for (const [evtId, val] of entries) {
            if (!evtId || !val) continue;
            const jsonStr = typeof val === 'object' ? JSON.stringify(val) : String(val);
            await conn.query(
              `INSERT INTO checklists_evento (id_evento, checklist_json)
               VALUES (?, ?)
               ON DUPLICATE KEY UPDATE checklist_json = VALUES(checklist_json)`,
              [String(evtId).trim(), jsonStr]
            );
          }
          console.log(`[MIGRATION] ${entries.length} checklists migrados automáticamente a checklists_evento`);
          await conn.query("UPDATE app_state_kv SET valor_json = '{}' WHERE clave = 'eventChecklists'");
        } catch (pErr) {
          console.warn('[MIGRATION] Error migrando checklists:', pErr.message);
        }
      }
    }

    const [countLinkRows] = await conn.query('SELECT COUNT(*) AS total FROM checklist_links_publicos');
    const currentLinkCount = Number(countLinkRows?.[0]?.total || 0);

    if (currentLinkCount === 0) {
      const [linkKvRows] = await conn.query("SELECT valor_json FROM app_state_kv WHERE clave = 'checklistPublicLinks' LIMIT 1");
      if (linkKvRows && linkKvRows.length > 0 && linkKvRows[0].valor_json) {
        try {
          const linksMap = JSON.parse(linkKvRows[0].valor_json);
          let linkCount = 0;
          for (const link of Object.values(linksMap || {})) {
            if (!link || !link.id || !link.token) continue;
            await conn.query(
              `INSERT INTO checklist_links_publicos (id, token, id_evento, datos_json)
               VALUES (?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE token = VALUES(token), id_evento = VALUES(id_evento), datos_json = VALUES(datos_json)`,
              [link.id, link.token, String(link.eventoId || '').trim(), JSON.stringify(link)]
            );
            linkCount++;
          }
          console.log(`[MIGRATION] ${linkCount} links públicos migrados automáticamente a checklist_links_publicos`);
          await conn.query("UPDATE app_state_kv SET valor_json = '{}' WHERE clave = 'checklistPublicLinks'");
        } catch (linkErr) {
          console.warn('[MIGRATION] Error migrando links públicos:', linkErr.message);
        }
      }
    }

    await conn.query("DELETE FROM app_state_kv WHERE clave IN ('checklistTemplateItems', 'checklistTemplateSections')");
  });
}

const BASE_NOTIFICACIONES_DDL = `
  CREATE TABLE IF NOT EXISTS notificaciones (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    usuario_id VARCHAR(120) NULL,
    tipo VARCHAR(60) NOT NULL DEFAULT 'informe',
    titulo VARCHAR(255) NOT NULL,
    mensaje TEXT NULL,
    informe_id BIGINT UNSIGNED NULL,
    idocupacion VARCHAR(120) NULL,
    comentario_id VARCHAR(80) NULL,
    leido TINYINT(1) NOT NULL DEFAULT 0,
    fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
`;

export async function ensureNotificacionesIndexes() {
  await withConnection(async (conn) => {
    await conn.query(BASE_NOTIFICACIONES_DDL);
    await createIndexSafe(conn, 'notificaciones', 'idx_notificaciones_usuario_leido', 'usuario_id, leido, fecha_creacion DESC');
    await createIndexSafe(conn, 'notificaciones', 'idx_notificaciones_fecha', 'fecha_creacion DESC');
  });
}

export async function ensureNotificacionesComentarioId() {
  await withConnection(async (conn) => {
    await conn.query(BASE_NOTIFICACIONES_DDL);
    await conn.query("DELETE FROM notificaciones WHERE tipo = 'informe'");
    try {
      await conn.query('ALTER TABLE notificaciones ADD COLUMN comentario_id VARCHAR(80) NULL AFTER idocupacion');
    } catch { /* ya existe */ }
  });
}

export async function ensurePerformanceIndexes() {
  await withConnection(async (conn) => {
    await createIndexSafe(conn, 'empresas', 'idx_empresas_creado_en', 'creado_en');
    await createIndexSafe(conn, 'empresas', 'idx_empresas_nit', 'nit');
    await createIndexSafe(conn, 'empresas', 'idx_empresas_correo', 'correo');
    await createIndexSafe(conn, 'usuarios', 'idx_usuarios_nombre_usuario', 'nombre_usuario');
    await createIndexSafe(conn, 'usuarios', 'idx_usuarios_correo', 'correo');
  });
}

export async function ensureOcupacionPerformanceIndexes() {
  await withConnection(async (conn) => {
    await createIndexSafe(conn, 'event_notas', 'idx_event_notas_idocupacion', 'idocupacion');
    await createIndexSafe(conn, 'informes_eventos', 'idx_informes_eventos_id_ocupacion', 'id_ocupacion');

    try {
      await conn.query('ALTER TABLE eventos DROP COLUMN IF EXISTS `Columna 19`');
    } catch {
      const [colCheck] = await conn.query(
        "SELECT 1 FROM information_schema.columns WHERE table_schema = ? AND table_name = 'eventos' AND column_name = 'Columna 19' LIMIT 1",
        [DB_NAME]
      );
      if (colCheck.length > 0) {
        await conn.query('ALTER TABLE eventos DROP COLUMN `Columna 19`');
      }
    }
  });
}
