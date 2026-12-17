

export const DEFAULT_EMPTY_STATE = {
  salones: [
    'Arenal',
    'Santa Isabel',
    'Rancho Grande',
    'Jardincito',
    'Casa Flores',
    'Hotel Principal',
  ],
  users: [
    { id: 'usr_carlos', name: 'Carlos' },
    { id: 'usr_ana', name: 'Ana' },
    { id: 'usr_recepcion', name: 'Recepcion' },
    { id: 'usr_ventas', name: 'Ventas' },
  ],
  companies: [],
  services: [],
  events: [],
  changeHistory: {},
  reminders: {},
};

export const PERDIDO_AUTO_STATUSES = new Set([
  'Reserva sin Cotizacion',
  '1er Cotizacion',
  'Seguimiento',
  'Lista de Espera',
  'Pre reserva',
]);

export function str(value) {
  if (value === null || value === undefined) return '';
  return String(value);
}

export function sanitizeForLog(obj) {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') {
    if (obj.length > 800) {
      return `${obj.slice(0, 800)}... [Truncado por tamaño]`;
    }
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(sanitizeForLog);
  }
  if (typeof obj === 'object') {
    const res = {};
    for (const key of Object.getOwnPropertyNames(obj)) {
      try {
        res[key] = sanitizeForLog(obj[key]);
      } catch {
        // noop
      }
    }
    return res;
  }
  return obj;
}

export function toIsoDate(value) {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    const clean = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(clean)) return clean.slice(0, 10);
    return '';
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function toHHmm(value) {
  if (!value) return '';
  const raw = String(value);
  return raw.length >= 5 ? raw.slice(0, 5) : raw;
}

export function asTime(value) {
  const v = String(value || '').trim();
  if (!v) return null;
  const match = v.match(/^(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (match) {
    return `${match[1]}:${match[2]}:${match[3] || '00'}`;
  }
  return null;
}

export function asDateTime(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
}

export function sanitizeUtf16String(value) {
  return String(value || '')
    .split('\0')
    .join('')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g, '')
    .replace(/(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1');
}

export function sanitizeJsonValue(value) {
  if (typeof value === 'string') return sanitizeUtf16String(value);
  if (Array.isArray(value)) return value.map((v) => sanitizeJsonValue(v));
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    out[sanitizeUtf16String(k)] = sanitizeJsonValue(v);
  }
  return out;
}

export function safeJsonStringify(value) {
  try {
    return JSON.stringify(sanitizeJsonValue(value));
  } catch {
    return null;
  }
}

export function normalizeQuantityMode(mode) {
  return String(mode || '').trim().toUpperCase() === 'PAX' ? 'PAX' : 'MANUAL';
}

export function normalizeDiscountType(type) {
  return String(type || '').trim().toUpperCase() === 'PERCENT' ? 'PERCENT' : 'AMOUNT';
}

export function normalizeTipType(type) {
  return String(type || '').trim().toUpperCase() === 'AMOUNT' ? 'AMOUNT' : 'PERCENT';
}

export function parseQuoteCodeNumber(rawCode) {
  const m = String(rawCode || '')
    .trim()
    .toUpperCase()
    .match(/^COT-(\d{1,})$/);
  if (!m) return 0;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function formatQuoteCode(num) {
  const n = Math.max(1, Number(num || 1));
  return `COT-${String(Math.floor(n)).padStart(3, '0')}`;
}

export async function ensureDocSequenceAtLeast(conn, scope, minValue) {
  const safeMin = Math.max(0, Number(minValue || 0));
  await conn.query(
    `UPDATE doc_sequence
     SET last_value = GREATEST(last_value, ?)
     WHERE scope = ?`,
    [safeMin, String(scope || 'COT').trim() || 'COT']
  );
}

export async function reserveNextDocCodeInConn(conn, scope = 'COT') {
  const key = String(scope || 'COT').trim() || 'COT';
  await conn.query(
    `INSERT INTO doc_sequence (scope, last_value) VALUES (?, 0)
     ON DUPLICATE KEY UPDATE scope = VALUES(scope)`,
    [key]
  );
  await conn.query(
    `UPDATE doc_sequence
     SET last_value = last_value + 1
     WHERE scope = ?`,
    [key]
  );
  const [rows] = await conn.query(
    'SELECT last_value FROM doc_sequence WHERE scope = ? LIMIT 1',
    [key]
  );
  const value = Number(rows?.[0]?.last_value || 1);
  return formatQuoteCode(value);
}

export function buildQuoteItemPrimaryKey(eventId, item, idx) {
  const e = str(eventId).trim() || 'ev';
  const raw = str(item?.rowId).trim() || `row_${idx + 1}`;
  return `${e.slice(0, 100)}__${raw.slice(0, 50)}__${idx + 1}`.slice(0, 200);
}

export function calculateQuoteTotals(quote) {
  const q = quote && typeof quote === 'object' ? quote : {};
  const items = Array.isArray(q.items) ? q.items : [];
  const subtotal = items.reduce(
    (acc, x) => acc + Number(x?.qty || 0) * Number(x?.price || 0),
    0
  );
  const discountType = normalizeDiscountType(q.discountType);
  const discountValueRaw = Math.max(0, Number(q.discountValue || 0));
  const discountValue = Number.isFinite(discountValueRaw) ? discountValueRaw : 0;
  const discountAmount =
    discountType === 'PERCENT'
      ? Math.max(0, Math.min(subtotal, (subtotal * Math.min(100, discountValue)) / 100))
      : Math.max(0, Math.min(subtotal, discountValue));
  const netSubtotal = Math.max(0, subtotal - discountAmount);

  const tipType = normalizeTipType(q.tipType);
  const tipValueRaw = Math.max(0, Number(q.tipValue || 0));
  const tipValue = Number.isFinite(tipValueRaw) ? tipValueRaw : 0;
  const tipAmount =
    tipType === 'PERCENT'
      ? Math.round(((netSubtotal * Math.max(0, tipValue)) / 100) * 100) / 100
      : Math.round(tipValue * 100) / 100;

  const total = Math.max(0, netSubtotal + tipAmount);
  return {
    subtotal,
    discountType,
    discountValue,
    discountAmount,
    netSubtotal,
    tipType,
    tipValue,
    tipAmount,
    total,
  };
}

export function isEventUnchanged(e, oldEvent) {
  if (!e || !oldEvent) return false;
  if (String(e.id || '') !== String(oldEvent.id || '')) return false;
  if (String(e.name || '').trim() !== String(oldEvent.name || '').trim()) return false;
  if (String(e.salon || '').trim() !== String(oldEvent.salon || '').trim()) return false;
  if (String(e.mainSalon || '').trim() !== String(oldEvent.mainSalon || '').trim()) return false;
  if (Boolean(e.isPrincipal) !== Boolean(oldEvent.isPrincipal)) return false;
  if (String(e.date || '').slice(0, 10) !== String(oldEvent.date || '').slice(0, 10)) return false;
  if (
    String(e.eventDateStart || '').slice(0, 10) !==
    String(oldEvent.eventDateStart || '').slice(0, 10)
  ) {
    return false;
  }
  if (
    String(e.eventDateEnd || '').slice(0, 10) !==
    String(oldEvent.eventDateEnd || '').slice(0, 10)
  ) {
    return false;
  }
  if (String(e.status || '').trim() !== String(oldEvent.status || '').trim()) return false;
  if (String(e.userId || '').trim() !== String(oldEvent.userId || '').trim()) return false;
  if (Number(e.pax || 0) !== Number(oldEvent.pax || 0)) return false;
  if (String(e.startTime || '').trim() !== String(oldEvent.startTime || '').trim()) return false;
  if (String(e.endTime || '').trim() !== String(oldEvent.endTime || '').trim()) return false;
  if (String(e.notes || '').trim() !== String(oldEvent.notes || '').trim()) return false;
  if (String(e.groupId || '').trim() !== String(oldEvent.groupId || '').trim()) return false;

  const qA = e.quote;
  const qB = oldEvent.quote;
  if (!qA && !qB) return true;
  if (!qA || !qB) return false;
  return JSON.stringify(qA) === JSON.stringify(qB);
}

export async function upsertKv(conn, key, value) {
  await conn.query(
    `INSERT INTO app_state_kv (clave, valor_json)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
    [key, JSON.stringify(value)]
  );
}
