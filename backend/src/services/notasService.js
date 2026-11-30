import pool from '../config/db.js';

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function parseReactions(raw) {
  try {
    return raw ? JSON.parse(raw) || {} : {};
  } catch {
    return {};
  }
}

function normalizeMencionIds(mencionAId) {
  if (!mencionAId) return [];
  if (Array.isArray(mencionAId)) {
    return mencionAId.map((id) => String(id).trim()).filter(Boolean);
  }
  if (typeof mencionAId === 'string') {
    return mencionAId.split(',').map((id) => id.trim()).filter(Boolean);
  }
  return [String(mencionAId).trim()].filter(Boolean);
}

export async function listNotasByOcupacion(idocupacion) {
  const [rows] = await pool.query(
    `SELECT n.*, u.nombre AS usuario_nombre
     FROM event_notas n
     LEFT JOIN usuarios u ON n.usuario_id = u.id
     WHERE n.idocupacion = ?
     ORDER BY n.created_at ASC`,
    [idocupacion]
  );

  for (const row of rows) {
    row.reacciones = parseReactions(row.reacciones);
    if (row.mencion_a_id) {
      const ids = row.mencion_a_id.split(',').filter(Boolean);
      if (ids.length > 0) {
        const placeholders = ids.map(() => '?').join(',');
        const [users] = await pool.query(`SELECT id, nombre FROM usuarios WHERE id IN (${placeholders})`, ids);
        row.menciones = users;
      } else {
        row.menciones = [];
      }
    } else {
      row.menciones = [];
    }
  }
  return rows;
}

export async function toggleReaccionNota(notaId, usuarioId, reaccion) {
  const [rows] = await pool.query('SELECT reacciones FROM event_notas WHERE id = ?', [notaId]);
  if (rows.length === 0) {
    throw createHttpError(404, 'Nota no encontrada');
  }

  const reacciones = parseReactions(rows[0].reacciones);
  if (!reacciones[reaccion]) reacciones[reaccion] = [];
  const idx = reacciones[reaccion].indexOf(usuarioId);
  if (idx >= 0) {
    reacciones[reaccion].splice(idx, 1);
    if (reacciones[reaccion].length === 0) delete reacciones[reaccion];
  } else {
    reacciones[reaccion].push(usuarioId);
  }

  const jsonStr = Object.keys(reacciones).length > 0 ? JSON.stringify(reacciones) : null;
  await pool.query('UPDATE event_notas SET reacciones = ? WHERE id = ?', [jsonStr, notaId]);

  const [updated] = await pool.query(
    `SELECT n.*, u.nombre AS usuario_nombre
     FROM event_notas n
     LEFT JOIN usuarios u ON n.usuario_id = u.id
     WHERE n.id = ?`,
    [notaId]
  );

  const nota = updated[0];
  if (nota) {
    nota.reacciones = parseReactions(nota.reacciones);
  }
  return nota;
}

export async function createNota({ idocupacion, usuarioId, contenido, mencionAId }) {
  const mencionIds = normalizeMencionIds(mencionAId);
  const mencionStr = mencionIds.length > 0 ? mencionIds.join(',') : null;

  const [result] = await pool.query(
    'INSERT INTO event_notas (idocupacion, usuario_id, contenido, mencion_a_id) VALUES (?, ?, ?, ?)',
    [idocupacion, usuarioId, contenido, mencionStr]
  );

  const dispatches = [];
  if (mencionIds.length > 0) {
    const [userRow] = await pool.query('SELECT nombre FROM usuarios WHERE id = ?', [usuarioId]);
    const nombreUsuario = userRow[0]?.nombre || 'Alguien';
    const notaId = result.insertId;

    const [informeRows] = await pool.query(
      'SELECT id FROM informes_eventos WHERE id_ocupacion = ? LIMIT 1',
      [idocupacion]
    );
    const redirectUrl = informeRows.length > 0
      ? `/informes/${informeRows[0].id}`
      : `/kanban?highlightEvento=${idocupacion}&notaId=${notaId}`;

    for (const mid of mencionIds) {
      const [notifResult] = await pool.query(
        'INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, idocupacion, comentario_id) VALUES (?, ?, ?, ?, ?, ?)',
        [mid, 'mencion', 'Te mencionaron en una nota', `${nombreUsuario} te mencionó en una nota del evento`, idocupacion, notaId]
      );
      dispatches.push({
        mid,
        socketPayload: {
          id: notifResult.insertId,
          usuario_id: parseInt(mid, 10),
          tipo: 'mencion',
          titulo: 'Te mencionaron en una nota',
          mensaje: `${nombreUsuario} te mencionó en una nota del evento`,
          informe_id: null,
          idocupacion,
          comentario_id: notaId,
          leido: 0,
          fecha_creacion: new Date(),
        },
        pushTitle: 'Te mencionaron en una nota',
        pushBody: `${nombreUsuario} te mencionó: "${contenido.slice(0, 100)}"`,
        redirectUrl,
      });
    }
  }

  const [newNota] = await pool.query(
    `SELECT n.*, u.nombre AS usuario_nombre
     FROM event_notas n
     LEFT JOIN usuarios u ON n.usuario_id = u.id
     WHERE n.id = ?`,
    [result.insertId]
  );

  return { nota: newNota[0], dispatches };
}
