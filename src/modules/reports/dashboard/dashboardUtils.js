export const STATUS = { CONFIRMADO: 'Confirmado', PRERESERVA: 'Pre reserva' };
export const USER_ROLES = { SELLER: 'vendedor', RECEPTIONIST: 'recepcionista' };
export const isGoalStatus = (s) => s === STATUS.CONFIRMADO;

export const SAT_RATING_LEVELS = [
  { value: 'malo', label: 'Malo', score: 2.5, color: '#ef4444', bg: '#fef2f2' },
  { value: 'regular', label: 'Regular', score: 5, color: '#eab308', bg: '#fffbeb' },
  { value: 'bueno', label: 'Bueno', score: 7.5, color: '#22c55e', bg: '#f0fdf4' },
  { value: 'excelente', label: 'Excelente', score: 10, color: '#a855f7', bg: '#faf5ff' },
];

export function getSatColor(avg) {
  if (avg >= 8.5) return '#22c55e';
  if (avg >= 7.0) return '#eab308';
  if (avg >= 5.0) return '#f97316';
  return '#ef4444';
}

export function getSatLabel(avg) {
  if (avg >= 8.5) return 'Excelente';
  if (avg >= 7.0) return 'Bueno';
  if (avg >= 5.0) return 'Regular';
  return 'Malo';
}

export const AVATAR_COLORS = [
  '#2563eb', // Blue
  '#9333ea', // Purple
  '#059669', // Emerald
  '#d97706', // Amber
  '#e11d48', // Rose
  '#0284c7', // Sky
  '#4f46e5', // Indigo
  '#0d9488', // Teal
  '#ea580c', // Orange
  '#db2777', // Pink
  '#475569', // Slate
  '#ca8a04', // Yellow-amber
  '#0891b2', // Cyan
  '#7c3aed', // Violet
  '#16a34a', // Green
  '#dc2626', // Red
];

export function formatMoneyGT(v) {
  return 'Q ' + Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
