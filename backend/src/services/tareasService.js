import pool from '../config/db.js';

export async function listTareasUsuario(idOcupacion, usuarioId) {
  const [rows] = await pool.query(
    'SELECT * FROM tareas_evento WHERE id_ocupacion = ? AND usuario_id = ? ORDER BY fecha_creacion DESC',
    [idOcupacion, usuarioId]
  );
  return rows;
}

export async function listTareasEvento(idOcupacion) {
  const [rows] = await pool.query(
    'SELECT * FROM tareas_evento WHERE id_ocupacion = ? ORDER BY usuario_id, fecha_creacion DESC',
    [idOcupacion]
  );
  return rows;
}

export async function createTarea({ idOcupacion, usuarioId, usuarioNombre, contenido, creadorId, creadorNombre }) {
  const [result] = await pool.query(
    'INSERT INTO tareas_evento (id_ocupacion, usuario_id, usuario_nombre, contenido) VALUES (?, ?, ?, ?)',
    [idOcupacion, usuarioId, usuarioNombre || null, contenido.trim()]
  );

  let notificationDispatch = null;
  if (usuarioId && String(usuarioId) !== String(creadorId)) {
    const assignerName = usuarioNombre || creadorNombre || 'Un administrador';
    const contenidoCorto = contenido.trim().slice(0, 120);
    const mensajeNotif = `${assignerName} te asignó: "${contenidoCorto}"`;

    let targetFecha = '';
    try {
      const [evRows] = await pool.query(
        'SELECT FechaEvento FROM tbl_seguimientocotizaciones WHERE Idocupacion = ? LIMIT 1',
        [idOcupacion]
      );
      if (evRows.length > 0 && evRows[0].FechaEvento) {
        targetFecha = String(evRows[0].FechaEvento).slice(0, 10);
      }
    } catch { /* no-op */ }

    const [notifResult] = await pool.query(
      'INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, idocupacion, comentario_id) VALUES (?, ?, ?, ?, ?, ?)',
      [usuarioId, 'tarea_asignada', 'Nueva tarea asignada', mensajeNotif, idOcupacion, result.insertId]
    );

    notificationDispatch = {
      usuarioId,
      mensajeNotif,
      targetFecha,
      socketPayload: {
        id: notifResult.insertId,
        usuario_id: usuarioId,
        tipo: 'tarea_asignada',
        titulo: 'Nueva tarea asignada',
        mensaje: mensajeNotif,
        informe_id: null,
        idocupacion: idOcupacion,
        comentario_id: result.insertId,
        fecha_tarea: targetFecha || null,
        source: 'evento',
        leido: 0,
        fecha_creacion: new Date(),
      },
      pushUrl: `/kanban?viewMode=tareas${targetFecha ? `&fecha=${targetFecha}` : ''}&highlightEvento=${idOcupacion}`,
    };
  }

  const [newTarea] = await pool.query('SELECT * FROM tareas_evento WHERE id = ?', [result.insertId]);
  return { created: newTarea[0], notificationDispatch };
}

export async function updateTarea(id, { completada, contenido }) {
  const fields = [];
  const params = [];

  if (completada !== undefined) {
    fields.push('completada = ?');
    params.push(completada ? 1 : 0);
  }
  if (contenido !== undefined) {
    fields.push('contenido = ?');
    params.push(contenido.trim());
  }

  params.push(id);
  await pool.query(`UPDATE tareas_evento SET ${fields.join(', ')} WHERE id = ?`, params);
  const [updated] = await pool.query('SELECT * FROM tareas_evento WHERE id = ?', [id]);
  return updated[0];
}

export async function deleteTarea(id) {
  await pool.query('DELETE FROM tareas_evento WHERE id = ?', [id]);
  return { message: 'Tarea eliminada' };
}
