export const ESTADOS = [
  { key: 'pendiente',   label: 'Pendiente',   color: '#f59e0b' },
  { key: 'en_proceso',  label: 'En proceso',  color: '#3b82f6' },
  { key: 'ganada',      label: 'Ganada',      color: '#10b981' },
  { key: 'perdida',     label: 'Perdida',     color: '#ef4444' },
];
export const ESTADO_SET = new Set(ESTADOS.map(e => e.key));
export const ESTADO_BY_KEY = Object.fromEntries(ESTADOS.map(e => [e.key, e]));

export const PAX_BUCKETS = [
  { key: '0-50',     label: '0–50',     min: 0,   max: 50 },
  { key: '51-100',   label: '51–100',   min: 51,  max: 100 },
  { key: '101-200',  label: '101–200',  min: 101, max: 200 },
  { key: '201-500',  label: '201–500',  min: 201, max: 500 },
  { key: '500+',     label: '500+',     min: 501, max: Infinity },
];

export const STALE_DAYS = 7;
export const HOURS_MS = 3600 * 1000;
export const DAYS_MS = 24 * HOURS_MS;

export function getLocalDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function monthName(m) {
  return ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'][m] || '';
}

export function parseDateSafe(v) {
  if (!v) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  const s = String(v);
  // Acepta 'YYYY-MM-DD HH:MM:SS' y 'YYYY-MM-DDTHH:MM:SS'
  const norm = s.includes('T') ? s : s.replace(' ', 'T');
  const d = new Date(norm);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function getAssignmentDate(lead) {
  // asignadoEn puede ser null en posibles ventas históricas → fallback a creadoEn
  const a = parseDateSafe(lead.asignadoEn);
  if (a) return { date: a, isFallback: false };
  const c = parseDateSafe(lead.creadoEn);
  if (c) return { date: c, isFallback: true };
  return { date: null, isFallback: false };
}

export function getResponseMs(lead) {
  const { date: asignado } = getAssignmentDate(lead);
  const primer = parseDateSafe(lead.primerSeguimientoEn);
  if (!asignado || !primer) return null;
  const ms = primer.getTime() - asignado.getTime();
  return ms >= 0 ? ms : null;
}

export function formatDuration(ms) {
  if (ms === null || ms === undefined) return '—';
  if (ms < HOURS_MS) return `${Math.round(ms / 60000)} min`;
  if (ms < DAYS_MS) return `${(ms / HOURS_MS).toFixed(1)} h`;
  return `${(ms / DAYS_MS).toFixed(1)} d`;
}

export function bucketOf(ms) {
  if (ms === null || ms === undefined) return { key: 'none', label: 'Sin respuesta', color: '#94a3b8' };
  if (ms <= 4 * HOURS_MS) return { key: 'lt4h',   label: '≤ 4 h',   color: '#10b981' };
  if (ms <= 24 * HOURS_MS) return { key: 'lt24h', label: '≤ 24 h',  color: '#22c55e' };
  if (ms <= 72 * HOURS_MS) return { key: 'lt72h', label: '≤ 72 h',  color: '#f59e0b' };
  if (ms <= 7 * DAYS_MS)   return { key: 'lt7d',  label: '≤ 7 d',   color: '#f97316' };
  return { key: 'gt7d', label: '> 7 d', color: '#ef4444' };
}

export function daysSince(d) {
  if (!d) return null;
  return Math.floor((Date.now() - d.getTime()) / DAYS_MS);
}

export function median(arr) {
  if (!arr.length) return null;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function startOfWeek(d) {
  const x = new Date(d);
  const day = (x.getDay() + 6) % 7; // lunes = 0
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - day);
  return x;
}

export function startOfMonth(d) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function bucketKey(date, granularity) {
  if (granularity === 'day') return getLocalDateStr(date);
  if (granularity === 'week') {
    const w = startOfWeek(date);
    return getLocalDateStr(w);
  }
  // month
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function bucketLabel(key, granularity) {
  if (granularity === 'day') {
    const d = new Date(key + 'T00:00:00');
    return `${d.getDate()} ${monthName(d.getMonth())}`;
  }
  if (granularity === 'week') {
    const d = new Date(key + 'T00:00:00');
    return `${d.getDate()} ${monthName(d.getMonth())}`;
  }
  // month
  const [y, m] = key.split('-').map(Number);
  return `${monthName(m - 1)} ${y}`;
}

// ─── Descripciones y fórmulas de cada KPI (usadas en el tooltip) ────────
export const KPI_META = {
  total: {
    desc: 'Cantidad de posibles ventas del flujo comercial que recibieron un vendedor (o fueron creadas) en el rango de fechas seleccionado.',
    calc: 'COUNT(*) sobre posibles_ventas WHERE asignado_en ∈ [desde, hasta] (fallback: creado_en).',
  },
  tasaCierre: {
    desc: 'Porcentaje de posibles ventas cerradas que terminaron como ganada. Mide la efectividad de conversión del flujo comercial.',
    calc: 'ganada / (ganada + perdida) × 100. Sólo cuenta posibles ventas con estado final cerrado.',
  },
  respuestaProm: {
    desc: 'Tiempo promedio entre la asignación de la posible venta y el primer seguimiento del vendedor. Indica velocidad de reacción general del equipo.',
    calc: 'AVG(primer_seguimiento_en − asignado_en) sobre posibles ventas con seguimiento, en milisegundos.',
  },
  p90: {
    desc: 'Percentil 90 del tiempo de respuesta. Indica el tiempo en el que el 90% de las posibles ventas ya recibieron su primer seguimiento. Sirve para detectar la "cola larga" de respuestas tardías.',
    calc: 'p90 de (primer_seguimiento_en − asignado_en). Complementa al promedio, que se distorsiona con valores extremos.',
  },
  pax: {
    desc: 'Suma total y promedio de PAX de los eventos asignados en el rango. Da una idea del tamaño del flujo comercial en volumen de personas.',
    calc: 'SUM(pax) y AVG(pax) sobre el set filtrado.',
  },
  diasHastaEvento: {
    desc: 'Mediana de días que hay entre la asignación de la posible venta y la fecha del evento. Detecta asignaciones tardías (ej: posible venta asignada 2 días antes del evento).',
    calc: 'MEDIAN(fecha_evento − asignado_en), en días, sobre posibles ventas con ambos timestamps.',
  },
  velocidadCierre: {
    desc: 'Mediana de días que tarda una posible venta en pasar de "asignada" a un estado final (ganada o perdida).',
    calc: 'MEDIAN(actualizado_en − asignado_en) sobre posibles ventas con estado ganada o perdida.',
  },
  stale: {
    desc: 'Posibles ventas activas (pendiente o en_proceso) sin seguimiento en más de N días. Configurable con el filtro "Sin seguimiento (días)".',
    calc: 'COUNT(*) WHERE estado ∈ {pendiente, en_proceso} AND NOW() − COALESCE(ultimo_seguimiento_en, asignado_en) ≥ N días.',
  },
  huerfanos: {
    desc: 'Porcentaje de posibles ventas asignadas hace más de 24 horas que aún no recibieron ningún primer seguimiento.',
    calc: 'COUNT(WHERE primer_seguimiento_en IS NULL AND NOW() − asignado_en > 24h) / total × 100.',
  },
  recurrentes: {
    desc: 'Cantidad de posibles ventas cuyo teléfono o correo aparece en más de una del conjunto filtrado. Mide recurrencia de demanda.',
    calc: 'COUNT(DISTINCT id) WHERE telefono O correo aparece en > 1 posible venta del universo filtrado.',
  },
};