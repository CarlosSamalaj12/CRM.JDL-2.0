export const DAY_START_HOUR = 6;
export const DAY_END_HOUR = 24; // 18 horas operativas (06:00 a 24:00)
export const MIN_SLOT_MINUTES = 60; // Mínimo 1 hora libre para mostrar botón '+ Reservar'

export function pad(num) {
  return String(num).padStart(2, '0');
}

export function formatDateIso(d) {
  if (!d) return '';
  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  return `${year}-${month}-${day}`;
}

export function timeToMinutes(t) {
  if (!t || typeof t !== 'string') return 0;
  const [h, m] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(m) {
  const h = Math.floor(m / 60);
  const min = m % 60;
  return `${pad(h)}:${pad(min)}`;
}

// Obtener lunes de la semana
export function getStartOfWeekMonday(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - (day === 0 ? 6 : day - 1);
  return new Date(d.setDate(diff));
}
