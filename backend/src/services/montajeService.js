import pool from '../config/db.js';

const TIPOS_MONTAJE = [
  'Escuela', 'Imperial', 'Banquete', 'Cóctel', 'Auditorio',
  'Mesa redonda', 'Buffet', 'U', 'Presidencial', 'Personalizado',
];

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export function listTiposMontaje() {
  return TIPOS_MONTAJE;
}

export async function saveMontaje(diaId, body, userId = null) {
  const {
    tipo_montaje, num_personas, ubicacion, horario, observaciones,
    equipo_necesario, manteleria, cristaleria, mesas, sillas,
    estacion_cafe, estacion_bebidas, buffet, servicio_emplatado,
    desayunos, habitaciones,
  } = body;

  const montajeObj = {
    tipo_montaje, num_personas, ubicacion, horario, observaciones,
    equipo_necesario, manteleria, cristaleria, mesas, sillas,
    estacion_cafe, estacion_bebidas, buffet, servicio_emplatado,
    desayunos, habitaciones,
    actualizado: new Date().toISOString(),
  };

  await pool.query(
    'UPDATE informe_dias_detalle SET descripcion_montaje = ? WHERE id = ?',
    [JSON.stringify(montajeObj), diaId]
  );

  const [diaRow] = await pool.query(
    'SELECT informe_id FROM informe_dias_detalle WHERE id = ?',
    [diaId]
  );
  if (diaRow.length > 0 && userId) {
    await pool.query(
      'INSERT INTO informe_historial (informe_id, usuario_id, accion, descripcion) VALUES (?, ?, ?, ?)',
      [diaRow[0].informe_id, userId, 'montaje', 'Actualizó la descripción de montaje']
    );
  }

  return montajeObj;
}

export async function getMontaje(diaId) {
  const [rows] = await pool.query(
    'SELECT id, descripcion_montaje FROM informe_dias_detalle WHERE id = ?',
    [diaId]
  );
  if (rows.length === 0) {
    throw createHttpError(404, 'Día no encontrado');
  }

  let montaje = {};
  if (rows[0].descripcion_montaje) {
    try {
      montaje = JSON.parse(rows[0].descripcion_montaje);
    } catch {
      montaje = { descripcion: rows[0].descripcion_montaje };
    }
  }

  return { dia_id: Number(diaId), ...montaje };
}
