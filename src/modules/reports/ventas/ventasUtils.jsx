import { getEventSeries } from '../components/eventSeriesUtils';


// PAX correcto de una reserva, respetando paxCompartido y Salón Principal:
export function getReservationPax(reservation, allEvents) {
  const series = getEventSeries(reservation, allEvents);
  if (!series.length) return Number(reservation?.pax || 0) || 0;
  const first = series[0];
  const isPrincipal =
    first?.paxCompartido === 2 || first?.paxCompartido === 'principal' || first?.paxTipo === 'principal' ||
    first?.pax_compartido === 2 || first?.PaxCompartido === 2;
  if (isPrincipal) {
    const mainSlot = series.find(s => s.isPrincipal === true || (s.mainSalon && s.salon === s.mainSalon)) || first;
    return Number(mainSlot?.slotPax ?? mainSlot?.pax ?? 0) || 0;
  }
  const isShared =
    first?.paxCompartido === true || first?.PaxCompartido === true ||
    first?.paxCompartido === 1    || first?.PaxCompartido === 1;
  if (isShared) {
    const anyWithPax = series.find(s => Number(s.pax) > 0) || first;
    return Number(anyWithPax?.pax || anyWithPax?.quote?.people || 0) || 0;
  }
  return series.reduce((acc, s) => acc + (Math.max(0, Number(s?.pax)) || 0), 0);
}

// Helper: Formato de dinero en Quetzales
export const formatMoney = (amount) => {
  return new Intl.NumberFormat('es-GT', { style: 'currency', currency: 'GTQ' }).format(amount || 0);
};

// Helper: Escapar caracteres HTML para salida segura
export const escapeHtml = (unsafe) => {
  return String(unsafe ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
};

// Formato corto dd-mm-yy
export const formatDateShort = (dateStr) => {
  if (dateStr === null || dateStr === undefined || dateStr === '') return '';
  const asNum = typeof dateStr === 'number' ? dateStr : Number(dateStr);
  if (!Number.isNaN(asNum) && /^\d{9,}$/.test(String(asNum))) {
    const ms = asNum < 1e12 ? asNum * 1000 : asNum;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime()) && d.getFullYear() > 1970) {
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yy = String(d.getFullYear()).slice(-2);
      return `${dd}-${mm}-${yy}`;
    }
    return '';
  }
  const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    const year = Number(m[1]);
    if (year <= 1970) return '';
    return `${m[3]}-${m[2]}-${m[1].slice(2)}`;
  }
  const d = new Date(dateStr);
  if (!Number.isNaN(d.getTime()) && d.getFullYear() > 1970) {
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yy = String(d.getFullYear()).slice(-2);
    return `${dd}-${mm}-${yy}`;
  }
  return '';
};

// Paleta de avatares para vendedores
export const SELLER_COLORS = ['#3b82f6', '#8b5cf6', '#ec4899', '#10b981', '#f59e0b', '#06b6d4', '#6366f1'];
export function getAvatarColor(name) {
  let hash = 0;
  for (let i = 0; i < (name || '').length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return SELLER_COLORS[Math.abs(hash) % SELLER_COLORS.length];
}

export function getInitials(name) {
  if (!name || name === 'Sin asignar' || name === 'Sin vendedor') return 'SA';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// Estados comerciales disponibles
export const ALL_STATUSES = [
  'Confirmado',
  'Pre reserva',
  'Seguimiento',
  '1er Cotizacion',
  'Lista de Espera',
  'Reserva sin Cotizacion',
  'Cancelado',
  'Perdido'
];

export const STATUS_COLORS = {
  'Confirmado': { color: '#059669', bg: '#ecfdf5', border: '#a7f3d0' },
  'Pre reserva': { color: '#db2777', bg: '#fdf2f8', border: '#fbcfe8' },
  'Seguimiento': { color: '#d97706', bg: '#fffbeb', border: '#fde68a' },
  '1er Cotizacion': { color: '#0891b2', bg: '#ecfeff', border: '#a5f3fc' },
  'Lista de Espera': { color: '#ca8a04', bg: '#fefce8', border: '#fef08a' },
  'Reserva sin Cotizacion': { color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe' },
  'Cancelado': { color: '#dc2626', bg: '#fef2f2', border: '#fecaca' },
  'Perdido': { color: '#64748b', bg: '#f8fafc', border: '#e2e8f0' },
};

// Columnas configurables por defecto
export const DEFAULT_VISIBLE_COLUMNS = {
  estado: true,
  cotizacion: true,
  folio: true,
  institucion: true,
  vendedor: true,
  fechas: true,
  salon: true,
  pax: true,
  monto: true,
};

export const STORAGE_KEY_VENTAS_COLUMNS = 'crm_reports_ventas_columns_v1';

// Definición enriquecida de columnas para el modal ejecutivo
export const COLUMN_DEFINITIONS = [
  {
    key: 'estado',
    label: 'Estado del Evento',
    description: 'Etiqueta de avance comercial',
    iconColor: '#059669',
    iconBg: '#ecfdf5',
    icon: (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z" />
        <circle cx="7" cy="7" r="1.5" fill="currentColor" />
      </svg>
    ),
  },
  {
    key: 'cotizacion',
    label: 'Código de Cotización',
    description: 'Identificador único de cotización',
    iconColor: '#2563eb',
    iconBg: '#eff6ff',
    icon: (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
      </svg>
    ),
  },
  {
    key: 'folio',
    label: 'No. Folio / NOG',
    description: 'No. de contrato o folio oficial',
    iconColor: '#4f46e5',
    iconBg: '#eef2ff',
    icon: (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="4" y1="9" x2="20" y2="9" />
        <line x1="4" y1="15" x2="20" y2="15" />
        <line x1="10" y1="3" x2="8" y2="21" />
        <line x1="16" y1="3" x2="14" y2="21" />
      </svg>
    ),
  },
  {
    key: 'institucion',
    label: 'Institución / Cliente',
    description: 'Empresa, entidad o cliente',
    iconColor: '#0284c7',
    iconBg: '#f0f9ff',
    icon: (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="2" width="16" height="20" rx="2" ry="2" />
        <path d="M9 22v-4h6v4" />
        <line x1="8" y1="6" x2="8.01" y2="6" strokeWidth="2.5" />
        <line x1="16" y1="6" x2="16.01" y2="6" strokeWidth="2.5" />
        <line x1="8" y1="10" x2="8.01" y2="10" strokeWidth="2.5" />
        <line x1="16" y1="10" x2="16.01" y2="10" strokeWidth="2.5" />
        <line x1="8" y1="14" x2="8.01" y2="14" strokeWidth="2.5" />
        <line x1="16" y1="14" x2="16.01" y2="14" strokeWidth="2.5" />
      </svg>
    ),
  },
  {
    key: 'vendedor',
    label: 'Vendedor Asignado',
    description: 'Asesor comercial responsable',
    iconColor: '#7c3aed',
    iconBg: '#f5f3ff',
    icon: (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    ),
  },
  {
    key: 'fechas',
    label: 'Fechas (Inicio / Fin)',
    description: 'Calendario de inicio y cierre',
    iconColor: '#d97706',
    iconBg: '#fffbeb',
    icon: (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    ),
  },
  {
    key: 'salon',
    label: 'Salón / Espacio',
    description: 'Área reservada para montaje',
    iconColor: '#db2777',
    iconBg: '#fdf2f8',
    icon: (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    ),
  },
  {
    key: 'pax',
    label: 'Número de PAX',
    description: 'Cantidad total de personas',
    iconColor: '#0891b2',
    iconBg: '#ecfeff',
    icon: (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    key: 'monto',
    label: 'Monto Total',
    description: 'Total proyectado en GTQ / USD',
    iconColor: '#059669',
    iconBg: '#ecfdf5',
    icon: (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="12" y1="1" x2="12" y2="23" />
        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
      </svg>
    ),
  },
];

