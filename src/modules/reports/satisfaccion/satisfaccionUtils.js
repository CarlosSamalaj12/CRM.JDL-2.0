// ─── Rating Levels Configuration ───
export const RATING_LEVELS = [
  { value: 'excelente', label: 'Excelente', score: 10, color: '#10b981', dot: '#10b981', bg: '#ecfdf5', text: '#059669' },
  { value: 'bueno', label: 'Bueno', score: 7.5, color: '#06b6d4', dot: '#06b6d4', bg: '#ecfeff', text: '#0891b2' },
  { value: 'regular', label: 'Regular', score: 5, color: '#f59e0b', dot: '#f59e0b', bg: '#fffbeb', text: '#d97706' },
  { value: 'malo', label: 'Malo', score: 2.5, color: '#ef4444', dot: '#ef4444', bg: '#fef2f2', text: '#dc2626' },
  { value: 'muy_malo', label: 'Muy malo', score: 1, color: '#b91c1c', dot: '#b91c1c', bg: '#fef2f2', text: '#991b1b' },
  { value: 'no_aplica', label: 'N/A', score: 0, color: '#94a3b8', dot: '#94a3b8', bg: '#f8fafc', text: '#64748b' },
];

export const RATING_SCORE_MAP = Object.fromEntries(RATING_LEVELS.map(r => [r.value, r.score]));

export const OPERATIVA_STATUS = {
  cumplido: { label: 'Cumplido', color: '#10b981', dot: '#10b981', bg: '#ecfdf5', text: '#059669' },
  en_proceso: { label: 'En proceso', color: '#f59e0b', dot: '#f59e0b', bg: '#fffbeb', text: '#d97706' },
  pendiente: { label: 'Pendiente', color: '#94a3b8', dot: '#94a3b8', bg: '#f8fafc', text: '#64748b' },
  no_aplica: { label: 'N/A', color: '#64748b', dot: '#64748b', bg: '#f1f5f9', text: '#475569' },
};

export const MONTH_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

export function getRatingColor(avg) {
  if (avg >= 8.75) return '#10b981';
  if (avg >= 7.0) return '#06b6d4';
  if (avg >= 5.0) return '#f59e0b';
  return '#ef4444';
}

export function getRatingLabel(avg) {
  if (avg >= 8.75) return 'Excelente';
  if (avg >= 7.0) return 'Bueno';
  if (avg >= 5.0) return 'Regular';
  return 'Malo';
}

export function fmtMonth(yyyymm) {
  if (!yyyymm || !yyyymm.includes('-')) return yyyymm;
  const [y, m] = yyyymm.split('-');
  return `${MONTH_SHORT[parseInt(m, 10) - 1]} '${y.slice(2)}`;
}