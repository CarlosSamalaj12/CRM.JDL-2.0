export function isHabitacionInStatusFilter(habEstado, statusFilter) {
  if (!statusFilter || statusFilter.size === 0) return true;
  const raw = String(habEstado || '').trim().toLowerCase();
  for (const sf of statusFilter) {
    const s = String(sf).trim().toLowerCase();
    if (raw === s) return true;
    if (s === 'confirmado' && (raw === 'confirmada' || raw === 'confirmado')) return true;
    if (s === 'confirmada' && (raw === 'confirmada' || raw === 'confirmado')) return true;
    if (s === 'pre reserva' && (raw === 'pre reserva' || raw === 'pre-reserva' || raw === 'prereserva')) return true;
    if (s === 'cancelado' && (raw === 'cancelada' || raw === 'cancelado')) return true;
  }
  return false;
}

export function getLocalDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getMonthName(m) {
  return ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'][m] || '';
}

export function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

export const ALL_STATUSES = [
  'Pre reserva', 'Reserva sin Cotizacion', '1er Cotizacion', 'Seguimiento',
  'Lista de Espera', 'Confirmado', 'Cancelado', 'Perdido'
];

// Estados que cuentan como "potencial a cerrar" (lo que se podría sumar a la venta confirmada
// si se logra convertir el evento). La venta confirmada viene solo de "Confirmado".
export const POTENTIAL_STATUSES = ['Pre reserva', '1er Cotizacion', 'Seguimiento', 'Lista de Espera'];
export const CONFIRMED_STATUS = 'Confirmado';

export const STATUS_COLORS = {
  'Pre reserva': { bg: '#fef3c7', text: '#92400e', border: '#fcd34d' },
  'Reserva sin Cotizacion': { bg: '#f1f5f9', text: '#475569', border: '#cbd5e1' },
  '1er Cotizacion': { bg: '#dbeafe', text: '#1e40af', border: '#93c5fd' },
  'Seguimiento': { bg: '#e0e7ff', text: '#3730a3', border: '#a5b4fc' },
  'Lista de Espera': { bg: '#fef3c7', text: '#92400e', border: '#fcd34d' },
  'Confirmado': { bg: '#d1fae5', text: '#065f46', border: '#6ee7b7' },
  'Cancelado': { bg: '#fee2e2', text: '#991b1b', border: '#fca5a5' },
  'Mantenimiento': { bg: '#f3e8ff', text: '#6b21a8', border: '#c4b5fd' },
  'Perdido': { bg: '#fce7f3', text: '#9d174d', border: '#f9a8d4' },
  'Realizado': { bg: '#d1fae5', text: '#065f46', border: '#6ee7b7' },
};

export const TEAM_THEMES = [
  { color: '#10b981', bg: '#dcfce7', textColor: '#065f46', icon: 'briefcase' },
  { color: '#3b82f6', bg: '#dbeafe', textColor: '#1e40af', icon: 'trending-up' },
  { color: '#8b5cf6', bg: '#ede9fe', textColor: '#5b21b6', icon: 'award' },
  { color: '#f59e0b', bg: '#fef3c7', textColor: '#92400e', icon: 'star' },
  { color: '#ec4899', bg: '#fce7f3', textColor: '#9d174d', icon: 'target' },
  { color: '#06b6d4', bg: '#cffafe', textColor: '#155e75', icon: 'users' },
  { color: '#ef4444', bg: '#fee2e2', textColor: '#991b1b', icon: 'award' },
  { color: '#84cc16', bg: '#ecfccb', textColor: '#3f6212', icon: 'calendar' },
];