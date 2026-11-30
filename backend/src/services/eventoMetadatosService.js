import pool from '../config/db.js';

export async function getMetadatos(id) {
  const [rows] = await pool.query('SELECT * FROM evento_metadatos WHERE id_ocupacion = ?', [id]);
  if (rows.length === 0) return { id_ocupacion: id };
  return rows[0];
}

export async function saveMetadatos(id, { desayunos = 0, habitaciones = 0, tiene_alertas, alertas_text = null }) {
  const normalizedDesayunos = desayunos || 0;
  const normalizedHabitaciones = habitaciones || 0;
  const normalizedHasAlerts = Boolean(tiene_alertas);
  const normalizedAlertText = alertas_text || null;

  await pool.query(
    'INSERT INTO evento_metadatos (id_ocupacion, desayunos, habitaciones, tiene_alertas, alertas_text) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE desayunos = VALUES(desayunos), habitaciones = VALUES(habitaciones), tiene_alertas = VALUES(tiene_alertas), alertas_text = VALUES(alertas_text)',
    [id, normalizedDesayunos, normalizedHabitaciones, normalizedHasAlerts ? 1 : 0, normalizedAlertText]
  );

  return {
    id_ocupacion: id,
    desayunos: normalizedDesayunos,
    habitaciones: normalizedHabitaciones,
    tiene_alertas: normalizedHasAlerts,
    alertas_text: normalizedAlertText,
  };
}
