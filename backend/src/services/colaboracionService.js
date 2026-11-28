import pool from '../config/db.js';
import { enviarNotificacionWebPush } from '../helpers/webPushHelper.js';

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export function parseMentionIds(mencion_a_id) {
  if (!mencion_a_id) return [];
  if (Array.isArray(mencion_a_id)) {
    return mencion_a_id.map((id) => String(id).trim()).filter(Boolean);
  }
  if (typeof mencion_a_id === 'string') {
    return mencion_a_id
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);
  }
  const single = String(mencion_a_id).trim();
  return single ? [single] : [];
}

export function buildCommentTree(rows) {
  const comentariosMap = {};
  const comentariosRaiz = [];

  for (const c of rows) {
    comentariosMap[c.id] = { ...c, respuestas: [] };
  }
  for (const c of rows) {
    if (c.parent_id && comentariosMap[c.parent_id]) {
      comentariosMap[c.parent_id].respuestas.push(comentariosMap[c.id]);
    } else {
      comentariosRaiz.push(comentariosMap[c.id]);
    }
  }
  return comentariosRaiz;
}

export function toggleReactionMap(reaccionesObj, reaccion, usuarioId) {
  const next = { ...(reaccionesObj && typeof reaccionesObj === 'object' ? reaccionesObj : {}) };
  const list = Array.isArray(next[reaccion]) ? [...next[reaccion]] : [];
  const idx = list.indexOf(usuarioId);
  if (idx >= 0) {
    list.splice(idx, 1);
    if (list.length === 0) {
      delete next[reaccion];
    } else {
      next[reaccion] = list;
    }
  } else {
    list.push(usuarioId);
    next[reaccion] = list;
  }
  return next;
}

// --- COMENTARIOS ---
export async function listComentarios(informeId) {
  const [rows] = await pool.query(
    `SELECT c.*, u.nombre AS usuario_nombre
     FROM informe_comentarios c
     LEFT JOIN usuarios u ON c.usuario_id = u.id
     WHERE c.informe_id = ?
     ORDER BY c.created_at ASC`,
    [informeId]
  );

  // Batch lookup de usuarios mencionados para evitar N+1
  const allMentionIds = new Set();
  for (const row of rows) {
    for (const mid of parseMentionIds(row.mencion_a_id)) {
      allMentionIds.add(mid);
    }
  }

  const usersById = new Map();
  if (allMentionIds.size > 0) {
    const ids = [...allMentionIds];
    const placeholders = ids.map(() => '?').join(',');
    const [users] = await pool.query(
      `SELECT id, nombre FROM usuarios WHERE id IN (${placeholders})`,
      ids
    );
    for (const u of users) {
      usersById.set(String(u.id), u);
    }
  }

  for (const row of rows) {
    try {
      row.reacciones = row.reacciones ? JSON.parse(row.reacciones) : {};
    } catch {
      row.reacciones = {};
    }
    const ids = parseMentionIds(row.mencion_a_id);
    row.menciones = ids.map((mid) => usersById.get(String(mid))).filter(Boolean);
  }

  return buildCommentTree(rows);
}

export async function createComentario(informeId, body, user) {
  const { contenido, dia_id, mencion_a_id, parent_id } = body;
  const usuario_id = user?.id;
  if (!usuario_id) {
    throw createHttpError(401, 'Debes iniciar sesión para comentar');
  }

  const mencionIds = parseMentionIds(mencion_a_id);
  const mencionStr = mencionIds.length > 0 ? mencionIds.join(',') : null;

  const [result] = await pool.query(
    'INSERT INTO informe_comentarios (informe_id, dia_id, parent_id, usuario_id, contenido, mencion_a_id) VALUES (?, ?, ?, ?, ?, ?)',
    [informeId, dia_id || null, parent_id || null, usuario_id, contenido, mencionStr]
  );

  await pool.query(
    'INSERT INTO informe_historial (informe_id, usuario_id, accion, descripcion) VALUES (?, ?, ?, ?)',
    [
      informeId,
      usuario_id,
      'comentario',
      parent_id ? 'Respondió a un comentario' : 'Agregó un comentario al informe',
    ]
  );

  const [infRow] = await pool.query('SELECT id_ocupacion FROM informes_eventos WHERE id = ?', [
    informeId,
  ]);
  const idOcupacion = infRow.length > 0 ? infRow[0].id_ocupacion : null;

  const socketNotifications = [];
  let cachedAuthorName = null;
  const getAuthorName = async () => {
    if (cachedAuthorName !== null) return cachedAuthorName;
    const [userRow] = await pool.query('SELECT nombre FROM usuarios WHERE id = ?', [usuario_id]);
    cachedAuthorName = userRow[0]?.nombre || 'Alguien';
    return cachedAuthorName;
  };

  // Si es una respuesta, notificar al autor del comentario padre
  if (parent_id) {
    const [parentComment] = await pool.query(
      'SELECT usuario_id FROM informe_comentarios WHERE id = ?',
      [parent_id]
    );
    if (parentComment.length > 0 && parentComment[0].usuario_id !== usuario_id) {
      const nombreUsuario = await getAuthorName();
      const [notifResult] = await pool.query(
        'INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, informe_id, idocupacion, comentario_id) VALUES (?, ?, ?, ?, ?, (SELECT id_ocupacion FROM informes_eventos WHERE id = ?), ?)',
        [
          parentComment[0].usuario_id,
          'respuesta',
          `${nombreUsuario} respondió a tu comentario`,
          `${nombreUsuario} respondió a tu comentario en el informe`,
          informeId,
          informeId,
          result.insertId,
        ]
      );

      socketNotifications.push({
        targetUserId: parentComment[0].usuario_id,
        payload: {
          id: notifResult.insertId,
          usuario_id: parentComment[0].usuario_id,
          tipo: 'respuesta',
          titulo: `${nombreUsuario} respondió a tu comentario`,
          mensaje: `${nombreUsuario} respondió a tu comentario en el informe`,
          informe_id: parseInt(informeId, 10),
          idocupacion: idOcupacion,
          comentario_id: result.insertId,
          leido: 0,
          fecha_creacion: new Date(),
        },
      });

      enviarNotificacionWebPush(
        parentComment[0].usuario_id,
        `${nombreUsuario} respondió a tu comentario`,
        `${nombreUsuario} respondió: "${String(contenido || '').slice(0, 100)}"`,
        { url: `/informes/${informeId}`, autorId: usuario_id }
      ).catch((err) => console.error('[WebPush] Error enviando push respuesta:', err));
    }
  }

  // Si hay menciones, crear notificaciones
  if (mencionIds.length > 0) {
    const nombreUsuario = await getAuthorName();
    for (const mid of mencionIds) {
      const [notifResult] = await pool.query(
        'INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, informe_id, idocupacion, comentario_id) VALUES (?, ?, ?, ?, ?, (SELECT id_ocupacion FROM informes_eventos WHERE id = ?), ?)',
        [
          mid,
          'mencion',
          'Te mencionaron en un comentario',
          `${nombreUsuario} te mencionó en el informe`,
          informeId,
          informeId,
          result.insertId,
        ]
      );

      socketNotifications.push({
        targetUserId: mid,
        payload: {
          id: notifResult.insertId,
          usuario_id: parseInt(mid, 10),
          tipo: 'mencion',
          titulo: 'Te mencionaron en un comentario',
          mensaje: `${nombreUsuario} te mencionó en el informe`,
          informe_id: parseInt(informeId, 10),
          idocupacion: idOcupacion,
          comentario_id: result.insertId,
          leido: 0,
          fecha_creacion: new Date(),
        },
      });

      enviarNotificacionWebPush(
        mid,
        'Te mencionaron en un comentario',
        `${nombreUsuario} te mencionó: "${String(contenido || '').slice(0, 100)}"`,
        { url: `/informes/${informeId}`, autorId: usuario_id }
      ).catch((err) => console.error('[WebPush] Error enviando push mencion:', err));
    }
  }

  const [newComment] = await pool.query(
    `SELECT c.*, u.nombre AS usuario_nombre
     FROM informe_comentarios c
     LEFT JOIN usuarios u ON c.usuario_id = u.id
     WHERE c.id = ?`,
    [result.insertId]
  );

  return {
    comentario: newComment[0],
    informeId: parseInt(informeId, 10),
    idOcupacion,
    socketNotifications,
  };
}

// --- LECTURAS ---
export async function marcarLeido(informeId, user) {
  const usuario_id = user?.id;
  if (!usuario_id) throw createHttpError(401, 'No autenticado');

  await pool.query(
    'INSERT INTO informe_lecturas (informe_id, usuario_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE leido_at = CURRENT_TIMESTAMP',
    [informeId, usuario_id]
  );
  await pool.query(
    'INSERT INTO informe_historial (informe_id, usuario_id, accion, descripcion) VALUES (?, ?, ?, ?)',
    [informeId, usuario_id, 'lectura', 'Marcó el informe como leído']
  );
  return { message: 'ok' };
}

export async function listLecturas(informeId) {
  const [rows] = await pool.query(
    `SELECT l.*, u.nombre AS usuario_nombre
     FROM informe_lecturas l
     JOIN usuarios u ON l.usuario_id = u.id
     WHERE l.informe_id = ?
     ORDER BY l.leido_at ASC`,
    [informeId]
  );
  return rows;
}

// --- DESTACADOS ---
export async function toggleDestacado(informeId, { dia_id, razon } = {}, user) {
  const usuario_id = user?.id;
  if (!usuario_id) throw createHttpError(401, 'No autenticado');

  const [existing] = await pool.query(
    'SELECT id FROM informe_destacados WHERE informe_id = ? AND dia_id IS NULL AND usuario_id = ?',
    [informeId, usuario_id]
  );

  if (existing.length > 0) {
    await pool.query('DELETE FROM informe_destacados WHERE id = ?', [existing[0].id]);
    return { destacado: false };
  }

  await pool.query(
    'INSERT INTO informe_destacados (informe_id, dia_id, usuario_id, razon) VALUES (?, ?, ?, ?)',
    [informeId, dia_id || null, usuario_id, razon || null]
  );
  await pool.query(
    'INSERT INTO informe_historial (informe_id, usuario_id, accion, descripcion) VALUES (?, ?, ?, ?)',
    [informeId, usuario_id, 'destacado', 'Destacó una sección del informe']
  );
  return { destacado: true };
}

export async function listDestacados(informeId) {
  const [rows] = await pool.query(
    `SELECT d.*, u.nombre AS usuario_nombre
     FROM informe_destacados d
     JOIN usuarios u ON d.usuario_id = u.id
     WHERE d.informe_id = ?
     ORDER BY d.created_at DESC`,
    [informeId]
  );
  return rows;
}

// --- HISTORIAL ---
export async function listHistorial(informeId) {
  const [rows] = await pool.query(
    `SELECT h.*, u.nombre AS usuario_nombre
     FROM informe_historial h
     JOIN usuarios u ON h.usuario_id = u.id
     WHERE h.informe_id = ?
     ORDER BY h.created_at DESC
     LIMIT 50`,
    [informeId]
  );
  return rows;
}

// --- REACCIONES ---
export async function toggleReaccion(informeId, comentarioId, reaccion, user) {
  const usuario_id = user?.id;
  if (!usuario_id) throw createHttpError(401, 'No autenticado');
  if (!reaccion) throw createHttpError(400, 'Reacción requerida');

  const [rows] = await pool.query(
    'SELECT reacciones FROM informe_comentarios WHERE id = ? AND informe_id = ?',
    [comentarioId, informeId]
  );
  if (rows.length === 0) throw createHttpError(404, 'Comentario no encontrado');

  let current;
  try {
    current = JSON.parse(rows[0].reacciones) || {};
  } catch {
    current = {};
  }
  const reacciones = toggleReactionMap(current, reaccion, usuario_id);
  const jsonStr = Object.keys(reacciones).length > 0 ? JSON.stringify(reacciones) : null;

  await pool.query('UPDATE informe_comentarios SET reacciones = ? WHERE id = ?', [
    jsonStr,
    comentarioId,
  ]);

  const [[updated], [inf]] = await Promise.all([
    pool.query(
      `SELECT c.*, u.nombre AS usuario_nombre
       FROM informe_comentarios c
       LEFT JOIN usuarios u ON c.usuario_id = u.id
       WHERE c.id = ?`,
      [comentarioId]
    ),
    pool.query('SELECT id_ocupacion FROM informes_eventos WHERE id = ?', [informeId]),
  ]);

  return {
    comentario: updated[0],
    idOcupacion: inf.length > 0 ? inf[0].id_ocupacion : null,
  };
}

// --- USUARIOS PARA MENCIONES ---
export async function listUsuariosMenciones() {
  const [rows] = await pool.query(
    'SELECT id, nombre, correo AS email, rol FROM usuarios WHERE activo = 1 ORDER BY nombre'
  );
  return rows;
}
