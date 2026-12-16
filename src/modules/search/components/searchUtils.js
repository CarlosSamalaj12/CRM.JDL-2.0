import { STATUS_META } from '../../calendar/constants';
export const STATUS_DESCRIPTIONS = {
  'Reserva sin Cotizacion': 'Cliente potencial recién agregado, sin cotización creada',
  '1er Cotizacion': 'Se generó la primera cotización, pendiente de revisión',
  'Seguimiento': 'Cotización enviada, en proceso de seguimiento con el cliente',
  'Lista de Espera': 'Cliente interesado pero sin fecha confirmada, en espera',
  'Pre reserva': 'Apartado provisional, pendiente de confirmación final',
  'Perdido': 'Oportunidad cerrada, el cliente no concretó',
  'Confirmado': 'Reserva confirmada y asegurada',
  'Cancelado': 'Reserva cancelada por el cliente o el sistema',
  'Mantenimiento': 'Salón en mantenimiento programado',
  'Mantenimiento Realizado': 'Mantenimiento completado',
};

export const ALL_STATUS_KEYS = Object.keys(STATUS_META);

// Helpers para sincronizar con sessionStorage
export const readSetFromSession = (key) => {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw || raw === 'all' || raw === '') return new Set();
    if (raw.startsWith('[')) {
      const arr = JSON.parse(raw);
      return new Set(Array.isArray(arr) ? arr : []);
    }
    return new Set([raw]);
  } catch {
    return new Set();
  }
};

export const writeSetToSession = (key, set) => {
  if (!set || set.size === 0) sessionStorage.removeItem(key);
  else sessionStorage.setItem(key, JSON.stringify([...set]));
};

export const isUsdCurrency = (currency) => String(currency || '').trim().toUpperCase() === 'USD';

export const formatCurrency = (val, currency = 'GTQ') => {
  const num = Number(val || 0);
  const prefix = isUsdCurrency(currency) ? '$ ' : 'Q ';
  return prefix + num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

export const getInitials = (name) => {
  if (!name || typeof name !== 'string') return '—';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '—';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};