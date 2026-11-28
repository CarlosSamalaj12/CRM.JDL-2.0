import pool from '../config/db.js';
import { asDate, normalizeQuoteFinancials } from '../helpers/quoteFinancials.js';
import { ensurePasswordHash } from '../helpers/password.js';
import { listPlantillas } from './serviceCatalogService.js';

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

const PERDIDO_AUTO_STATUSES = new Set([
  'Reserva sin Cotizacion',
  '1er Cotizacion',
  'Seguimiento',
  'Lista de Espera',
  'Pre reserva',
]);

function str(value) {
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

function toIsoDate(value) {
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

function toHHmm(value) {
  if (!value) return '';
  const raw = String(value);
  return raw.length >= 5 ? raw.slice(0, 5) : raw;
}

function asTime(value) {
  const v = String(value || '').trim();
  if (!v) return null;
  const match = v.match(/^(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (match) {
    return `${match[1]}:${match[2]}:${match[3] || '00'}`;
  }
  return null;
}

function asDateTime(value) {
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

function sanitizeUtf16String(value) {
  return String(value || '')
    .split('\0')
    .join('')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g, '')
    .replace(/(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1');
}

function sanitizeJsonValue(value) {
  if (typeof value === 'string') return sanitizeUtf16String(value);
  if (Array.isArray(value)) return value.map((v) => sanitizeJsonValue(v));
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    out[sanitizeUtf16String(k)] = sanitizeJsonValue(v);
  }
  return out;
}

function safeJsonStringify(value) {
  try {
    return JSON.stringify(sanitizeJsonValue(value));
  } catch {
    return null;
  }
}

function normalizeQuantityMode(mode) {
  return String(mode || '').trim().toUpperCase() === 'PAX' ? 'PAX' : 'MANUAL';
}

function normalizeDiscountType(type) {
  return String(type || '').trim().toUpperCase() === 'PERCENT' ? 'PERCENT' : 'AMOUNT';
}

function normalizeTipType(type) {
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

async function ensureDocSequenceAtLeast(conn, scope, minValue) {
  const safeMin = Math.max(0, Number(minValue || 0));
  await conn.query(
    `UPDATE doc_sequence
     SET last_value = GREATEST(last_value, ?)
     WHERE scope = ?`,
    [safeMin, String(scope || 'COT').trim() || 'COT']
  );
}

async function reserveNextDocCodeInConn(conn, scope = 'COT') {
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

function buildQuoteItemPrimaryKey(eventId, item, idx) {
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

async function upsertKv(conn, key, value) {
  await conn.query(
    `INSERT INTO app_state_kv (clave, valor_json)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE valor_json = VALUES(valor_json)`,
    [key, JSON.stringify(value)]
  );
}

export async function readStateFromTables() {
  const conn = await pool.getConnection();
  try {
    const [
      [salones],
      [usuarios],
      [empresas],
      [encargados],
      [eventos],
      [historial],
      [recordatorios],
      [appStateRows],
      [dbAnticipos],
    ] = await Promise.all([
      conn.query('SELECT id, nombre FROM salones ORDER BY id'),
      conn.query(
        'SELECT id, nombre, nombre_usuario, nombre_completo, correo, telefono, contrasena, activo, influye_meta_ventas, metas_mensuales_json, tiers_comision_json, rol, equipo_id, NULL AS firma_data_url, NULL AS avatar_data_url, puede_autorizar_descuento, puede_usar_checklist FROM usuarios ORDER BY creado_en, id'
      ),
      conn.query(
        'SELECT id, nombre, encargado_principal, correo, nit, razon_social, tipo_evento, direccion, telefono, notas FROM empresas ORDER BY creado_en, id'
      ),
      conn.query(
        'SELECT id, id_empresa, nombre, telefono, correo, direccion FROM encargados_empresa ORDER BY creado_en, id'
      ),
      conn.query(
        'SELECT id, id_grupo, nombre, nombre_salon, salon_principal, fecha_evento, fecha_inicio_reserva, fecha_fin_reserva, hora_inicio, hora_fin, estado, id_usuario, pax, pax_compartido, slot_pax, notas, cotizacion_json FROM eventos ORDER BY fecha_evento, hora_inicio, id'
      ),
      conn.query(
        'SELECT clave_evento, cambiado_en_iso, id_usuario_actor, nombre_actor, cambio_texto FROM historial_evento ORDER BY id DESC'
      ),
      conn.query(
        'SELECT id, clave_evento, fecha_recordatorio, hora_recordatorio, medio, notas, creado_en_iso, id_usuario_creador, finalizado FROM recordatorios_evento ORDER BY id'
      ),
      conn.query(
        "SELECT clave, valor_json FROM app_state_kv WHERE clave IN ('services','serviceCategories','quickTemplates','quoteServiceTemplates','contractTemplates','disabledCompanies','disabledServices','disabledManagers','disabledSalones','globalMonthlyGoals','checklistTemplates','checklistTemplateItems','checklistTemplateSections','menuMontajeSections','menuMontajeBebidas','eventChecklists','occupancyWeeklyOps','salonCapacities','salonOccupancyEnabled','salonConflictDisabled','exchangeRate','appointmentReminderOffset','pastEventEditGraceDays','informe_tiempos_orden','informe_tipos_montaje','maintenanceMode')"
      ),
      conn.query(
        "SELECT id, id_evento, fecha_anticipo, monto, tipo_pago, descripcion, numero_boleta, id_usuario_creador, nombre_usuario_creador, nombre_evidencia, tipo_evidencia, (datos_evidencia IS NOT NULL AND datos_evidencia != '') AS tiene_evidencia, creado_en_iso FROM anticipos_evento ORDER BY fecha_anticipo, id"
      ),
    ]);

    // Auto-transición de eventos expirados a "Perdido"
    const todayStr = new Date().toISOString().slice(0, 10);
    const expiredEvents = eventos.filter((e) => {
      const eventDate = toIsoDate(e.fecha_evento);
      return (
        eventDate &&
        eventDate < todayStr &&
        e.estado &&
        PERDIDO_AUTO_STATUSES.has(String(e.estado).trim())
      );
    });
    if (expiredEvents.length > 0) {
      const expiredIds = expiredEvents.map((e) => e.id);
      await conn.query(
        `UPDATE eventos SET estado = 'Perdido' WHERE id IN (${expiredIds.map(() => '?').join(',')})`,
        expiredIds
      );
      const expiredSet = new Set(expiredIds);
      for (const e of eventos) {
        if (expiredSet.has(e.id)) e.estado = 'Perdido';
      }
      console.log(
        `[${new Date().toLocaleTimeString()}] [LegacyState] ${expiredEvents.length} evento(s) expirado(s) marcado(s) como Perdido.`
      );
    }

    let dbServicesList = [];
    let dbServiceCategories = null;
    try {
      const [svcRows] = await conn.query(
        'SELECT s.id, s.nombre, s.precio, s.descripcion, s.id_categoria, s.id_subcategoria, s.modo_cantidad, s.activo, c.nombre AS cat_nombre, sc.nombre AS sub_nombre FROM servicios s LEFT JOIN categorias_servicio c ON c.id = s.id_categoria LEFT JOIN subcategorias_servicio sc ON sc.id = s.id_subcategoria ORDER BY s.id'
      );
      dbServicesList = svcRows.map((r) => ({
        id: str(r.id),
        name: str(r.nombre).trim(),
        price: Number(r.precio || 0),
        description: str(r.descripcion || '').trim(),
        category: str(r.cat_nombre || '').trim() || 'General',
        subcategory: str(r.sub_nombre || '').trim(),
        quantityMode: String(r.modo_cantidad || 'MANUAL').trim(),
        active: Number(r.activo) !== 0,
      }));
      const [catRows] = await conn.query(
        'SELECT c.id, c.nombre, c.activo, sc.id AS sc_id, sc.nombre AS sc_nombre, sc.activo AS sc_activo FROM categorias_servicio c LEFT JOIN subcategorias_servicio sc ON sc.id_categoria = c.id ORDER BY c.id, sc.id'
      );
      const catMap = {};
      for (const r of catRows) {
        const catId = String(r.id);
        if (!catMap[catId]) {
          catMap[catId] = { id: catId, name: str(r.nombre).trim(), subcategories: [] };
        }
        if (r.sc_id) {
          catMap[catId].subcategories.push({
            id: String(r.sc_id),
            name: str(r.sc_nombre).trim(),
          });
        }
      }
      dbServiceCategories = Object.values(catMap);
    } catch {
      try {
        const servicesRow = appStateRows.find((r) => String(r.clave) === 'services');
        if (servicesRow?.valor_json) {
          const parsed = JSON.parse(servicesRow.valor_json);
          if (Array.isArray(parsed)) {
            dbServicesList = parsed.map((s) => ({
              id: String(s.id),
              name: String(s.name),
              price: Number(s.price || 0),
              description: String(s.description || s.desc || ''),
              category: String(s.category || 'General'),
              subcategory: String(s.subcategory || ''),
              quantityMode: String(s.quantityMode || 'MANUAL'),
              active: s.active !== false,
            }));
          }
        }
      } catch {
        // noop
      }
    }

    let dbPlantillasList = [];
    try {
      dbPlantillasList = await listPlantillas();
    } catch {
      try {
        const tplRow = appStateRows.find(
          (r) => str(r.clave) === 'quickTemplates' || str(r.clave) === 'quoteServiceTemplates'
        );
        if (tplRow?.valor_json) {
          const parsed = JSON.parse(tplRow.valor_json);
          if (Array.isArray(parsed)) dbPlantillasList = parsed;
        }
      } catch {
        // noop
      }
    }

    let dbExchangeRateHistory = [];
    try {
      const [tchRows] = await conn.query(
        'SELECT id, fecha_vigencia, tasa, notas, creado_en FROM tipo_cambio_historial ORDER BY fecha_vigencia ASC, creado_en ASC'
      );
      dbExchangeRateHistory = tchRows.map((r) => ({
        id: str(r.id),
        fechaVigencia: toIsoDate(r.fecha_vigencia) || str(r.fecha_vigencia).slice(0, 10),
        tasa: Number(r.tasa),
        notas: str(r.notas || ''),
      }));
    } catch {
      // noop
    }

    const hasData = salones.length || usuarios.length || empresas.length || eventos.length;
    if (!hasData) return null;

    const managersByCompany = new Map();
    for (const m of encargados) {
      const companyId = str(m.id_empresa);
      if (!companyId) continue;
      if (!managersByCompany.has(companyId)) managersByCompany.set(companyId, []);
      managersByCompany.get(companyId).push({
        id: str(m.id),
        name: str(m.nombre),
        phone: str(m.telefono),
        email: str(m.correo),
        address: str(m.direccion),
      });
    }

    const kvByKey = new Map(appStateRows.map((r) => [str(r.clave), r]));
    const getKvRow = (k) => kvByKey.get(k);

    const state = {
      salones: salones.map((r) => str(r.nombre)).filter(Boolean),
      users: usuarios
        .map((u) => {
          let monthlyGoals = [];
          try {
            const parsed = JSON.parse(str(u.metas_mensuales_json) || '[]');
            if (Array.isArray(parsed)) {
              monthlyGoals = parsed
                .map((g) => ({
                  month: str(g?.month),
                  amount: Number(g?.amount || 0),
                }))
                .filter(
                  (g) => /^\d{4}-\d{2}$/.test(g.month) && Number.isFinite(g.amount) && g.amount > 0
                );
            }
          } catch {
            // noop
          }
          let goalTiers = [];
          try {
            const parsed = JSON.parse(str(u.tiers_comision_json) || '[]');
            if (Array.isArray(parsed)) {
              goalTiers = parsed
                .map((t) => ({
                  name: str(t?.name || ''),
                  amount: Math.max(0, Number(t?.amount || 0)),
                  percentage: Math.max(0, Number(t?.percentage || 0)),
                }))
                .filter((t) => t.amount > 0);
            }
          } catch {
            // noop
          }
          return {
            id: str(u.id),
            name: str(u.nombre || u.nombre_completo),
            username: str(u.nombre_usuario),
            fullName: str(u.nombre_completo || u.nombre),
            email: str(u.correo),
            phone: str(u.telefono),
            password: str(u.contrasena),
            signatureDataUrl: str(u.firma_data_url),
            avatarDataUrl: str(u.avatar_data_url),
            active: Number(u.activo) !== 0,
            salesTargetEnabled: Number(u.influye_meta_ventas) !== 0,
            monthlyGoals,
            goalTiers,
            role: str(u.rol || 'vendedor'),
            teamId: u.equipo_id ? Number(u.equipo_id) : null,
            canAuthorizeDiscount: Number(u.puede_autorizar_descuento) !== 0,
            canUseChecklist: Number(u.puede_usar_checklist) !== 0,
          };
        })
        .filter((u) => u.id && (u.name || u.fullName)),
      companies: empresas.map((c) => ({
        id: str(c.id),
        name: str(c.nombre),
        owner: str(c.encargado_principal),
        email: str(c.correo),
        nit: str(c.nit) || 'CF',
        businessName: str(c.razon_social) || str(c.nombre),
        billTo: str(c.razon_social) || str(c.nombre),
        eventType: str(c.tipo_evento) || 'Social',
        address: str(c.direccion),
        phone: str(c.telefono),
        notes: str(c.notas || c.notes),
        managers: managersByCompany.get(str(c.id)) || [],
      })),
      services: dbServicesList,
      quickTemplates: dbPlantillasList,
      quoteServiceTemplates: dbPlantillasList,
      contractTemplates: [],
      disabledCompanies: [],
      disabledServices: [],
      disabledManagers: [],
      disabledSalones: [],
      globalMonthlyGoals: [],
      checklistTemplates: [],
      checklistTemplateItems: [],
      checklistTemplateSections: ['General'],
      menuMontajeSections: ['General'],
      menuMontajeBebidas: [],
      menuCatalog: [],
      menuSuggestions: [],
      eventChecklists: {},
      occupancyWeeklyOps: {},
      salonCapacities: {},
      changeHistory: {},
      reminders: {},
      events: (() => {
        const advancesByBaseEvent = new Map();
        for (const a of dbAnticipos) {
          const eid = str(a.id_evento);
          if (!eid) continue;
          const baseId = eid.replace(/_(s|slot)\d+_\d{6,}$/, '');
          if (!advancesByBaseEvent.has(baseId)) advancesByBaseEvent.set(baseId, []);
          advancesByBaseEvent.get(baseId).push({
            id: str(a.id),
            amount: Number(a.monto),
            paymentType: str(a.tipo_pago),
            date: toIsoDate(a.fecha_anticipo),
            voucherNumber: str(a.numero_boleta || ''),
            description: str(a.descripcion || ''),
            evidenceDataUrl:
              Number(a.tiene_evidencia) !== 0 ? `/api/anticipos/${a.id}/evidencia` : '',
            evidenceName: str(a.nombre_evidencia || ''),
            evidenceType: str(a.tipo_evidencia || ''),
            createdAt: str(a.creado_en_iso || ''),
            createdByUserId: str(a.id_usuario_creador || ''),
            createdByName: str(a.nombre_usuario_creador || ''),
          });
        }

        const exchangeRateRow = getKvRow('exchangeRate');
        let activeExchangeRate = 7.75;
        try {
          if (exchangeRateRow?.valor_json) {
            const parsedRate = Number(JSON.parse(exchangeRateRow.valor_json));
            if (Number.isFinite(parsedRate) && parsedRate > 0) activeExchangeRate = parsedRate;
          }
        } catch {
          // noop
        }

        function resolveRateForEvent(evDateStr) {
          if (!dbExchangeRateHistory.length) {
            return { rate: activeExchangeRate, effectiveDate: null };
          }
          const d = String(evDateStr || '').trim().slice(0, 10);
          if (!d) {
            const last = dbExchangeRateHistory[dbExchangeRateHistory.length - 1];
            return { rate: last.tasa, effectiveDate: last.fechaVigencia };
          }
          let match = null;
          for (const row of dbExchangeRateHistory) {
            if (row.fechaVigencia <= d) match = row;
            else break;
          }
          if (!match) match = dbExchangeRateHistory[0];
          return { rate: match.tasa, effectiveDate: match.fechaVigencia };
        }

        const quotesByBaseEvent = new Map();
        for (const ev of eventos) {
          if (ev.cotizacion_json) {
            try {
              const parsed = JSON.parse(ev.cotizacion_json);
              if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
                const bId = str(ev.id).replace(/_(s|slot)\d+.*$/, '');
                const gId = str(ev.id_grupo || '').trim();
                if (bId && !quotesByBaseEvent.has(bId)) quotesByBaseEvent.set(bId, parsed);
                if (gId && !quotesByBaseEvent.has(gId)) quotesByBaseEvent.set(gId, parsed);
              }
            } catch {
              // noop
            }
          }
        }

        return eventos.map((e) => {
          let quote = null;
          if (e.cotizacion_json) {
            try {
              quote = JSON.parse(e.cotizacion_json);
            } catch {
              quote = null;
            }
          }
          const baseId = str(e.id).replace(/_(s|slot)\d+.*$/, '');
          const groupId = str(e.id_grupo || '').trim();
          const hasOwnItems = quote && Array.isArray(quote.items) && quote.items.length > 0;
          if (!hasOwnItems) {
            const inherited =
              quotesByBaseEvent.get(baseId) || (groupId ? quotesByBaseEvent.get(groupId) : null);
            if (inherited) {
              quote = JSON.parse(JSON.stringify(inherited));
            }
          }
          const tableAdvances = advancesByBaseEvent.get(baseId);
          if (!quote || typeof quote !== 'object') quote = {};
          const advancesMap = new Map();
          if (Array.isArray(quote.advances)) {
            for (const adv of quote.advances) {
              if (adv && adv.id) advancesMap.set(str(adv.id), adv);
            }
          }
          if (tableAdvances && tableAdvances.length > 0) {
            for (const adv of tableAdvances) {
              if (adv && adv.id) advancesMap.set(str(adv.id), adv);
            }
          }
          quote.advances = Array.from(advancesMap.values());
          const eventDateForRate =
            toIsoDate(e.fecha_inicio_reserva) ||
            toIsoDate(e.fecha_evento) ||
            toIsoDate(e.fecha_fin_reserva) ||
            '';
          const resolvedRate = resolveRateForEvent(eventDateForRate);
          if (quote && typeof quote === 'object') {
            normalizeQuoteFinancials(quote, resolvedRate);
          }
          return {
            id: str(e.id),
            groupId: e.id_grupo ? str(e.id_grupo) : null,
            name: str(e.nombre),
            salon: str(e.nombre_salon),
            mainSalon: str(e.salon_principal || e.nombre_salon || ''),
            date: toIsoDate(e.fecha_evento),
            eventDateStart: toIsoDate(e.fecha_inicio_reserva) || toIsoDate(e.fecha_evento),
            eventDateEnd:
              toIsoDate(e.fecha_fin_reserva) ||
              toIsoDate(e.fecha_inicio_reserva) ||
              toIsoDate(e.fecha_evento),
            endDate:
              toIsoDate(e.fecha_fin_reserva) ||
              toIsoDate(e.fecha_inicio_reserva) ||
              toIsoDate(e.fecha_evento),
            status: str(e.estado),
            startTime: toHHmm(e.hora_inicio),
            endTime: toHHmm(e.hora_fin),
            userId: str(e.id_usuario),
            pax: e.pax === null || e.pax === undefined ? null : Number(e.pax),
            paxCompartido:
              Number(e.pax_compartido) === 2 ? 'principal' : Number(e.pax_compartido) === 1,
            paxTipo:
              Number(e.pax_compartido) === 2
                ? 'principal'
                : Number(e.pax_compartido) === 1
                  ? 'compartido'
                  : 'no_compartido',
            pax_compartido: Number(e.pax_compartido),
            slotPax: e.slot_pax === null || e.slot_pax === undefined ? null : Number(e.slot_pax),
            notes: str(e.notas || e.notes),
            quote,
          };
        });
      })(),
    };

    for (const row of historial) {
      const key = str(row.clave_evento);
      if (!key) continue;
      if (!Array.isArray(state.changeHistory[key])) state.changeHistory[key] = [];
      state.changeHistory[key].push({
        at: str(row.cambiado_en_iso) || new Date().toISOString(),
        actorUserId: str(row.id_usuario_actor),
        actorName: str(row.nombre_actor) || 'Sistema',
        change: str(row.cambio_texto),
      });
    }

    if (!state.quickTemplates || state.quickTemplates.length === 0) {
      const row = getKvRow('quickTemplates');
      if (row?.valor_json) {
        try {
          const parsed = JSON.parse(row.valor_json);
          state.quickTemplates = Array.isArray(parsed) ? parsed : [];
        } catch {
          state.quickTemplates = [];
        }
      }
    }
    if (!state.quoteServiceTemplates || state.quoteServiceTemplates.length === 0) {
      const row = getKvRow('quoteServiceTemplates');
      if (row?.valor_json) {
        try {
          const parsed = JSON.parse(row.valor_json);
          state.quoteServiceTemplates = Array.isArray(parsed) ? parsed : [];
        } catch {
          state.quoteServiceTemplates = [];
        }
      }
    }
    if (
      (!state.quoteServiceTemplates || state.quoteServiceTemplates.length === 0) &&
      state.quickTemplates?.length > 0
    ) {
      state.quoteServiceTemplates = state.quickTemplates;
    }
    if (
      (!state.quickTemplates || state.quickTemplates.length === 0) &&
      state.quoteServiceTemplates?.length > 0
    ) {
      state.quickTemplates = state.quoteServiceTemplates;
    }

    const contractTemplatesRow = getKvRow('contractTemplates');
    if (contractTemplatesRow?.valor_json) {
      try {
        const parsed = JSON.parse(contractTemplatesRow.valor_json);
        state.contractTemplates = Array.isArray(parsed) ? parsed : [];
      } catch {
        state.contractTemplates = [];
      }
    }
    if (!state.contractTemplates.length) {
      state.contractTemplates = [
        {
          id: 'ctpl_jardines',
          name: 'Jardines',
          filename: 'Jardines.html',
          headerImage: 'Encabezadojdl.png',
          footerImage: '',
        },
        {
          id: 'ctpl_servihosp',
          name: 'ServiHosp',
          filename: 'ServiHosp.html',
          headerImage: 'EncabezadoServ.jpg',
          footerImage: 'piedepaginajdl.png',
        },
      ];
    }

    const parseStringArray = (row) => {
      if (!row?.valor_json) return [];
      try {
        const parsed = JSON.parse(row.valor_json);
        return Array.isArray(parsed) ? parsed.map((x) => str(x)).filter(Boolean) : [];
      } catch {
        return [];
      }
    };

    state.disabledCompanies = parseStringArray(getKvRow('disabledCompanies'));
    state.disabledServices = parseStringArray(getKvRow('disabledServices'));
    state.disabledManagers = parseStringArray(getKvRow('disabledManagers'));
    state.disabledSalones = parseStringArray(getKvRow('disabledSalones'));

    try {
      const parsed = JSON.parse(str(getKvRow('globalMonthlyGoals')?.valor_json) || '[]');
      state.globalMonthlyGoals = Array.isArray(parsed)
        ? parsed
            .map((g) => ({
              month: str(g?.month),
              amount: Math.max(0, Number(g?.amount || 0)),
              active: g?.active !== false,
            }))
            .filter((g) => /^\d{4}-\d{2}$/.test(g.month))
            .sort((a, b) => a.month.localeCompare(b.month))
        : [];
    } catch {
      state.globalMonthlyGoals = [];
    }

    try {
      const parsed = JSON.parse(str(getKvRow('checklistTemplates')?.valor_json) || '[]');
      state.checklistTemplates = Array.isArray(parsed) ? parsed : [];
    } catch {
      state.checklistTemplates = [];
    }

    try {
      const parsed = JSON.parse(str(getKvRow('checklistTemplateItems')?.valor_json) || '[]');
      state.checklistTemplateItems = Array.isArray(parsed) ? parsed : [];
    } catch {
      state.checklistTemplateItems = [];
    }

    try {
      const parsed = JSON.parse(
        str(getKvRow('checklistTemplateSections')?.valor_json) || '["General"]'
      );
      state.checklistTemplateSections = Array.isArray(parsed)
        ? parsed.map((s) => str(s)).filter(Boolean)
        : ['General'];
      if (!state.checklistTemplateSections.length) state.checklistTemplateSections = ['General'];
    } catch {
      state.checklistTemplateSections = ['General'];
    }

    try {
      const parsed = JSON.parse(
        str(getKvRow('menuMontajeSections')?.valor_json) || '["General"]'
      );
      state.menuMontajeSections = Array.isArray(parsed)
        ? parsed.map((s) => str(s)).filter(Boolean)
        : ['General'];
      if (!state.menuMontajeSections.length) state.menuMontajeSections = ['General'];
    } catch {
      state.menuMontajeSections = ['General'];
    }

    try {
      const parsed = JSON.parse(str(getKvRow('menuMontajeBebidas')?.valor_json) || '[]');
      state.menuMontajeBebidas = Array.isArray(parsed)
        ? parsed
            .map((b) => ({
              id: str(b?.id),
              nombre: str(b?.nombre || b?.name),
              activo: b?.activo !== false,
            }))
            .filter((b) => b.id && b.nombre)
        : [];
    } catch {
      state.menuMontajeBebidas = [];
    }

    try {
      const [chRows] = await conn.query('SELECT id_evento, checklist_json FROM checklists_evento');
      if (chRows && chRows.length > 0) {
        const map = {};
        for (const r of chRows) {
          try {
            map[r.id_evento] =
              typeof r.checklist_json === 'string'
                ? JSON.parse(r.checklist_json)
                : r.checklist_json;
          } catch {
            // noop
          }
        }
        state.eventChecklists = map;
      } else {
        const parsed = JSON.parse(str(getKvRow('eventChecklists')?.valor_json) || '{}');
        state.eventChecklists = parsed && typeof parsed === 'object' ? parsed : {};
      }
    } catch {
      state.eventChecklists = {};
    }

    const parseJsonOrDefault = (key, fallback, validator) => {
      try {
        const raw = getKvRow(key)?.valor_json;
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        return validator ? (validator(parsed) ? parsed : fallback) : parsed;
      } catch {
        return fallback;
      }
    };

    state.occupancyWeeklyOps = parseJsonOrDefault(
      'occupancyWeeklyOps',
      {},
      (p) => p && typeof p === 'object' && !Array.isArray(p)
    );
    state.salonCapacities = parseJsonOrDefault(
      'salonCapacities',
      {},
      (p) => p && typeof p === 'object' && !Array.isArray(p)
    );
    state.salonOccupancyEnabled = parseJsonOrDefault('salonOccupancyEnabled', [], Array.isArray);
    state.salonConflictDisabled = parseJsonOrDefault('salonConflictDisabled', [], Array.isArray);

    if (dbServiceCategories && dbServiceCategories.length > 0) {
      state.serviceCategories = dbServiceCategories;
    } else {
      state.serviceCategories = parseJsonOrDefault('serviceCategories', [], Array.isArray);
    }

    state.exchangeRate = Number(parseJsonOrDefault('exchangeRate', 7.75)) || 7.75;
    state.exchangeRateHistory = dbExchangeRateHistory;
    state.appointmentReminderOffset =
      Number(parseJsonOrDefault('appointmentReminderOffset', 0)) || 0;
    state.pastEventEditGraceDays = Number(parseJsonOrDefault('pastEventEditGraceDays', 0)) || 0;
    state.maintenanceMode = Boolean(parseJsonOrDefault('maintenanceMode', false));
    state.informe_tiempos_orden = parseJsonOrDefault('informe_tiempos_orden', null);
    state.informe_tipos_montaje = parseJsonOrDefault('informe_tipos_montaje', null);

    for (const row of recordatorios) {
      const key = str(row.clave_evento);
      if (!key) continue;
      if (!Array.isArray(state.reminders[key])) state.reminders[key] = [];
      state.reminders[key].push({
        id: str(row.id),
        date: toIsoDate(row.fecha_recordatorio),
        time: toHHmm(row.hora_recordatorio),
        channel: str(row.medio),
        notes: str(row.notas),
        createdAt: str(row.creado_en_iso) || new Date().toISOString(),
        createdByUserId: str(row.id_usuario_creador),
        finalizado: !!row.finalizado,
      });
    }

    try {
      const [solicitudes] = await conn.query(
        'SELECT * FROM solicitudes_autorizacion ORDER BY fecha_solicitud DESC LIMIT 200'
      );
      state.discountAuthRequests = solicitudes.map((r) => ({
        id: Number(r.id),
        eventoId: str(r.evento_id),
        cotizacionId: str(r.cotizacion_id),
        solicitanteId: str(r.solicitante_id),
        autorizadorId: str(r.autorizador_id),
        tipoDescuento: str(r.tipo_descuento),
        valorDescuento: Number(r.valor_descuento),
        montoDescuento: Number(r.monto_descuento),
        estado: str(r.estado),
        eventoNombre: str(r.evento_nombre),
        eventoCliente: str(r.evento_cliente),
        eventoFecha: str(r.evento_fecha),
        eventoSalon: str(r.evento_salon),
        eventoTotal: Number(r.evento_total),
        respuestaMotivo: r.respuesta_motivo || null,
        fechaSolicitud: r.fecha_solicitud,
        fechaRespuesta: r.fecha_respuesta,
      }));
    } catch {
      state.discountAuthRequests = [];
    }

    return { state, updatedAt: new Date().toISOString() };
  } finally {
    conn.release();
  }
}

export async function cleanupNotificacionesPorSeguimiento(oldState, newState, io = null) {
  if (!oldState || !newState) return;
  const oldEvents = Array.isArray(oldState.events) ? oldState.events : [];
  const newEvents = Array.isArray(newState.events) ? newState.events : [];

  const oldById = new Map();
  for (const e of oldEvents) {
    if (e && e.id != null) oldById.set(String(e.id), e);
  }

  const baseIdsToSeg = new Set();
  const sampleSlotIdByBaseId = new Map();
  for (const e of newEvents) {
    if (!e || e.id == null) continue;
    if (String(e.status || '').trim() !== 'Seguimiento') continue;
    const oldE = oldById.get(String(e.id));
    if (oldE && String(oldE.status || '').trim() === 'Seguimiento') continue;
    const rawId = String(e.id);
    const baseId = rawId.replace(/_(s|slot)\d+_\d{6,}$/, '') || rawId;
    baseIdsToSeg.add(baseId);
    if (!sampleSlotIdByBaseId.has(baseId)) sampleSlotIdByBaseId.set(baseId, rawId);
  }

  if (baseIdsToSeg.size === 0) return;

  const conn = await pool.getConnection();
  try {
    let totalDeleted = 0;
    for (const baseId of baseIdsToSeg) {
      const [result] = await conn.query(
        `DELETE n
           FROM notificaciones n
           INNER JOIN posibles_ventas pv ON pv.id = n.idocupacion
          WHERE n.tipo = 'posible_venta'
            AND pv.evento_id IS NOT NULL
            AND (
              pv.evento_id = ?
              OR pv.evento_id = SUBSTRING_INDEX(?, '_s', 1)
              OR SUBSTRING_INDEX(pv.evento_id, '_s', 1) = ?
              OR SUBSTRING_INDEX(pv.evento_id, '_s', 1) = SUBSTRING_INDEX(?, '_s', 1)
            )`,
        [baseId, baseId, baseId, baseId]
      );

      await conn
        .query(
          `UPDATE posibles_ventas
              SET primer_seguimiento_en = COALESCE(primer_seguimiento_en, CURRENT_TIMESTAMP),
                  ultimo_seguimiento_en = CURRENT_TIMESTAMP
            WHERE evento_id IS NOT NULL
              AND (
                evento_id = ?
                OR evento_id = SUBSTRING_INDEX(?, '_s', 1)
                OR SUBSTRING_INDEX(evento_id, '_s', 1) = ?
                OR SUBSTRING_INDEX(evento_id, '_s', 1) = SUBSTRING_INDEX(?, '_s', 1)
              )`,
          [baseId, baseId, baseId, baseId]
        )
        .catch(() => {});

      if (result.affectedRows > 0) {
        totalDeleted += result.affectedRows;
        if (io) {
          const slotId = sampleSlotIdByBaseId.get(baseId) || baseId;
          io.emit('entity:changed', {
            entity: 'evento_status',
            action: 'updated',
            data: { id: slotId, estado: 'Seguimiento' },
            timestamp: new Date().toISOString(),
          });
        }
      }
    }
    if (totalDeleted > 0) {
      console.log(
        `[${new Date().toLocaleTimeString()}] [LegacyState] ${totalDeleted} notificación(es) de posible_venta limpiadas por paso a Seguimiento.`
      );
    }
  } catch (err) {
    console.warn(
      '[LegacyState] No se pudo limpiar notificaciones de posible_venta:',
      err.message || err
    );
  } finally {
    conn.release();
  }
}

export async function writeStateToTables(state, oldStateOpt = null) {
  const conn = await pool.getConnection();
  let fkDisabled = false;
  try {
    await conn.beginTransaction();
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    fkDisabled = true;

    let oldEvents = [];
    let oldCompanies = [];
    let oldUsers = [];
    let oldChangeHistory = {};
    let oldReminders = {};

    if (oldStateOpt && typeof oldStateOpt === 'object' && !Array.isArray(oldStateOpt)) {
      const cur = oldStateOpt.state || oldStateOpt;
      oldEvents = cur.events || [];
      oldCompanies = cur.companies || [];
      oldUsers = cur.users || [];
      oldChangeHistory = cur.changeHistory || {};
      oldReminders = cur.reminders || {};
    } else if (Array.isArray(oldStateOpt)) {
      oldEvents = oldStateOpt;
    } else {
      try {
        const currentResult = await readStateFromTables();
        if (currentResult && currentResult.state) {
          const cur = currentResult.state;
          oldEvents = cur.events || [];
          oldCompanies = cur.companies || [];
          oldUsers = cur.users || [];
          oldChangeHistory = cur.changeHistory || {};
          oldReminders = cur.reminders || {};
        }
      } catch {
        // noop
      }
    }

    const salones = Array.isArray(state.salones) ? state.salones : [];
    const users = Array.isArray(state.users) ? state.users : [];
    const companies = Array.isArray(state.companies) ? state.companies : [];
    const services = Array.isArray(state.services) ? state.services : [];
    const serviceCategories = Array.isArray(state.serviceCategories)
      ? state.serviceCategories
      : [];
    const quickTemplates = Array.isArray(state.quickTemplates) ? state.quickTemplates : [];
    const quoteServiceTemplates = Array.isArray(state.quoteServiceTemplates)
      ? state.quoteServiceTemplates
      : [];
    const contractTemplates = Array.isArray(state.contractTemplates)
      ? state.contractTemplates
      : [];
    const disabledCompanies = Array.isArray(state.disabledCompanies)
      ? state.disabledCompanies
      : [];
    const disabledServices = Array.isArray(state.disabledServices) ? state.disabledServices : [];
    const disabledManagers = Array.isArray(state.disabledManagers) ? state.disabledManagers : [];
    const disabledSalones = Array.isArray(state.disabledSalones) ? state.disabledSalones : [];
    const globalMonthlyGoals = Array.isArray(state.globalMonthlyGoals)
      ? state.globalMonthlyGoals
      : [];
    const checklistTemplates = Array.isArray(state.checklistTemplates)
      ? state.checklistTemplates
      : [];
    const checklistTemplateItems = Array.isArray(state.checklistTemplateItems)
      ? state.checklistTemplateItems
      : [];
    const checklistTemplateSections = Array.isArray(state.checklistTemplateSections)
      ? state.checklistTemplateSections
      : [];
    const menuMontajeSections = Array.isArray(state.menuMontajeSections)
      ? state.menuMontajeSections
      : [];
    const menuMontajeBebidas = Array.isArray(state.menuMontajeBebidas)
      ? state.menuMontajeBebidas
      : [];
    const eventChecklists =
      state.eventChecklists && typeof state.eventChecklists === 'object'
        ? state.eventChecklists
        : {};
    const occupancyWeeklyOps =
      state.occupancyWeeklyOps && typeof state.occupancyWeeklyOps === 'object'
        ? state.occupancyWeeklyOps
        : {};
    const salonCapacities =
      state.salonCapacities && typeof state.salonCapacities === 'object'
        ? state.salonCapacities
        : {};
    const salonOccupancyEnabled = Array.isArray(state.salonOccupancyEnabled)
      ? state.salonOccupancyEnabled
      : [];
    const salonConflictDisabled = Array.isArray(state.salonConflictDisabled)
      ? state.salonConflictDisabled
      : [];
    const events = Array.isArray(state.events)
      ? state.events.map((e) => ({ ...e, salon: e?.salon ?? '' }))
      : [];
    const changeHistory =
      state.changeHistory && typeof state.changeHistory === 'object' ? state.changeHistory : {};
    const reminders =
      state.reminders && typeof state.reminders === 'object' ? state.reminders : {};
    const usedQuoteCodes = new Set();

    let maxDesiredQuoteCodeNum = 0;
    for (const e of events) {
      const q = e?.quote && typeof e.quote === 'object' ? e.quote : null;
      if (!q) continue;
      const codeNum = parseQuoteCodeNumber(q.code);
      if (codeNum > maxDesiredQuoteCodeNum) maxDesiredQuoteCodeNum = codeNum;
    }
    if (maxDesiredQuoteCodeNum > 0) {
      await ensureDocSequenceAtLeast(conn, 'COT', maxDesiredQuoteCodeNum);
    }

    // Salones
    await conn.query('DELETE FROM salones');
    if (salones.length > 0) {
      const salonValues = [];
      const salonParams = [];
      for (const roomName of salones) {
        const nombre = str(roomName).trim();
        if (!nombre) continue;
        salonValues.push('(?)');
        salonParams.push(nombre);
      }
      if (salonValues.length > 0) {
        await conn.query(
          `INSERT INTO salones (nombre) VALUES ${salonValues.join(',')}`,
          salonParams
        );
      }
    }

    // Usuarios
    const incomingUserIds = users.map((u) => str(u?.id).trim()).filter(Boolean);
    if (incomingUserIds.length > 0) {
      const placeholders = incomingUserIds.map(() => '?').join(',');
      await conn.query(`DELETE FROM usuarios WHERE id NOT IN (${placeholders})`, incomingUserIds);
    }

    const seenEmails = new Set();
    const seenIds = new Set();
    for (const u of users) {
      const id = str(u?.id).trim();
      if (!id || seenIds.has(id)) continue;
      seenIds.add(id);

      const oldUser = oldUsers.find((o) => String(o.id) === id);
      if (oldUser && JSON.stringify(u) === JSON.stringify(oldUser)) continue;

      const emailCheck = str(u?.email).trim().toLowerCase();
      if (emailCheck && seenEmails.has(emailCheck)) {
        console.warn(`[writeStateToTables] Email duplicado omitido: "${emailCheck}"`);
        continue;
      }
      if (emailCheck) seenEmails.add(emailCheck);

      const nombre = str(u?.name || u?.fullName).trim();
      if (!nombre) continue;
      const username = str(u?.username).trim() || null;
      const fullName = str(u?.fullName || u?.name).trim() || null;
      const email = str(u?.email).trim() || null;
      const phone = str(u?.phone).trim() || null;
      const passwordRaw = str(u?.password || u?.passwordHash).trim() || null;
      const password = passwordRaw ? await ensurePasswordHash(passwordRaw) : null;
      const signatureDataUrl = str(u?.signatureDataUrl).trim() || null;
      const avatarDataUrl = str(u?.avatarDataUrl).trim() || null;
      const active = u?.active === false ? 0 : 1;
      const salesTargetEnabled = u?.salesTargetEnabled === true ? 1 : 0;
      const monthlyGoals = Array.isArray(u?.monthlyGoals)
        ? u.monthlyGoals
            .map((g) => ({
              month: str(g?.month),
              amount: Math.max(0, Number(g?.amount || 0)),
            }))
            .filter(
              (g) => /^\d{4}-\d{2}$/.test(g.month) && Number.isFinite(g.amount) && g.amount > 0
            )
        : [];
      const goalTiers = Array.isArray(u?.goalTiers)
        ? u.goalTiers
            .map((t) => ({
              name: str(t?.name || ''),
              amount: Math.max(0, Number(t?.amount || 0)),
              percentage: Math.max(0, Number(t?.percentage || 0)),
            }))
            .filter((t) => t.amount > 0)
        : [];
      const rol = str(u?.role || u?.rol || 'vendedor').trim();
      const equipoId = u?.teamId ? Number(u.teamId) : null;
      const puedeAutorizar = u?.canAuthorizeDiscount === true ? 1 : 0;
      const puedeUsarChecklist = u?.canUseChecklist === true ? 1 : 0;

      await conn.query(
        `INSERT INTO usuarios
          (id, nombre, nombre_usuario, nombre_completo, correo, telefono, contrasena, firma_data_url, avatar_data_url, activo, influye_meta_ventas, metas_mensuales_json, tiers_comision_json, rol, equipo_id, puede_autorizar_descuento, puede_usar_checklist)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          nombre = VALUES(nombre),
          nombre_usuario = VALUES(nombre_usuario),
          nombre_completo = VALUES(nombre_completo),
          correo = VALUES(correo),
          telefono = VALUES(telefono),
          contrasena = VALUES(contrasena),
          firma_data_url = IF(VALUES(firma_data_url) IS NULL OR VALUES(firma_data_url) = '', firma_data_url, VALUES(firma_data_url)),
          avatar_data_url = IF(VALUES(avatar_data_url) IS NULL OR VALUES(avatar_data_url) = '', avatar_data_url, VALUES(avatar_data_url)),
          activo = VALUES(activo),
          influye_meta_ventas = VALUES(influye_meta_ventas),
          metas_mensuales_json = VALUES(metas_mensuales_json),
          tiers_comision_json = VALUES(tiers_comision_json),
          rol = VALUES(rol),
          equipo_id = VALUES(equipo_id),
          puede_autorizar_descuento = VALUES(puede_autorizar_descuento),
          puede_usar_checklist = VALUES(puede_usar_checklist)`,
        [
          id,
          nombre,
          username,
          fullName,
          email,
          phone,
          password,
          signatureDataUrl,
          avatarDataUrl,
          active,
          salesTargetEnabled,
          JSON.stringify(monthlyGoals),
          JSON.stringify(goalTiers),
          rol,
          equipoId,
          puedeAutorizar,
          puedeUsarChecklist,
        ]
      );
    }

    // Empresas y encargados
    for (const c of companies) {
      const id = str(c?.id).trim();
      if (!id) continue;
      const oldCompany = oldCompanies.find((o) => String(o.id) === id);
      if (oldCompany && JSON.stringify(c) === JSON.stringify(oldCompany)) continue;

      await conn.query(
        `INSERT INTO empresas
          (id, nombre, encargado_principal, correo, nit, razon_social, tipo_evento, direccion, telefono, notas)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          nombre = VALUES(nombre),
          encargado_principal = VALUES(encargado_principal),
          correo = VALUES(correo),
          nit = VALUES(nit),
          razon_social = VALUES(razon_social),
          tipo_evento = VALUES(tipo_evento),
          direccion = VALUES(direccion),
          telefono = VALUES(telefono),
          notas = VALUES(notas)`,
        [
          id,
          str(c?.name).trim() || 'Empresa',
          str(c?.owner).trim() || null,
          str(c?.email).trim() || null,
          str(c?.nit).trim() || null,
          str(c?.businessName).trim() || null,
          str(c?.eventType).trim() || null,
          str(c?.address).trim() || null,
          str(c?.phone).trim() || null,
          str(c?.notes).trim() || null,
        ]
      );

      await conn.query('DELETE FROM encargados_empresa WHERE id_empresa = ?', [id]);
      const managers = Array.isArray(c?.managers) ? c.managers : [];
      for (const m of managers) {
        const managerId = str(m?.id).trim();
        const managerName = str(m?.name).trim();
        if (!managerId || !managerName) continue;
        await conn.query(
          `INSERT INTO encargados_empresa
            (id, id_empresa, nombre, telefono, correo, direccion)
           VALUES (?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            nombre = VALUES(nombre),
            telefono = VALUES(telefono),
            correo = VALUES(correo),
            direccion = VALUES(direccion)`,
          [
            managerId,
            id,
            managerName,
            str(m?.phone).trim() || null,
            str(m?.email).trim() || null,
            str(m?.address).trim() || null,
          ]
        );
      }
    }

    const incomingCompanyIds = new Set(companies.map((c) => str(c?.id).trim()).filter(Boolean));
    const removedCompanyIds = oldCompanies
      .map((o) => str(o?.id).trim())
      .filter((id) => id && !incomingCompanyIds.has(id));
    if (removedCompanyIds.length > 0) {
      const placeholders = removedCompanyIds.map(() => '?').join(',');
      await conn.query(
        `DELETE FROM encargados_empresa WHERE id_empresa IN (${placeholders})`,
        removedCompanyIds
      );
      await conn.query(
        `DELETE FROM empresas WHERE id IN (${placeholders})`,
        removedCompanyIds
      );
    }

    // Eventos huérfanos de grupos
    const incomingEventIds = new Set();
    const incomingGroupIds = new Set();
    for (const e of events) {
      const eid = str(e?.id).trim();
      const gid = str(e?.groupId).trim();
      if (eid) incomingEventIds.add(eid);
      if (gid) incomingGroupIds.add(gid);
    }
    if (incomingEventIds.size > 0 && incomingGroupIds.size > 0) {
      const idList = [...incomingEventIds];
      const groupList = [...incomingGroupIds];
      const idPlaceholders = idList.map(() => '?').join(',');
      const groupPlaceholders = groupList.map(() => '?').join(',');
      await conn.query(
        `DELETE FROM eventos WHERE id_grupo IN (${groupPlaceholders}) AND id NOT IN (${idPlaceholders})`,
        [...groupList, ...idList]
      );
    }

    // Upsert eventos, anticipos y cotizaciones
    for (const e of events) {
      const id = str(e?.id).trim();
      if (!id) continue;

      const oldEvent = oldEvents.find((o) => String(o.id) === id);
      if (
        oldEvent &&
        (isEventUnchanged(e, oldEvent) || JSON.stringify(e) === JSON.stringify(oldEvent))
      ) {
        if (e?.quote?.code) {
          const codeNum = parseQuoteCodeNumber(e.quote.code);
          const desiredCode = codeNum > 0 ? formatQuoteCode(codeNum) : '';
          if (desiredCode) usedQuoteCodes.add(desiredCode);
        }
        continue;
      }

      await conn.query(
        `INSERT INTO eventos
          (id, id_grupo, nombre, nombre_salon, salon_principal, fecha_evento, fecha_inicio_reserva, fecha_fin_reserva, hora_inicio, hora_fin, estado, id_usuario, pax, pax_compartido, slot_pax, notas, cotizacion_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          id_grupo = VALUES(id_grupo),
          nombre = VALUES(nombre),
          nombre_salon = VALUES(nombre_salon),
          salon_principal = VALUES(salon_principal),
          fecha_evento = VALUES(fecha_evento),
          fecha_inicio_reserva = VALUES(fecha_inicio_reserva),
          fecha_fin_reserva = VALUES(fecha_fin_reserva),
          hora_inicio = VALUES(hora_inicio),
          hora_fin = VALUES(hora_fin),
          estado = VALUES(estado),
          id_usuario = VALUES(id_usuario),
          pax = VALUES(pax),
          pax_compartido = VALUES(pax_compartido),
          slot_pax = VALUES(slot_pax),
          notas = VALUES(notas),
          cotizacion_json = CASE
            WHEN VALUES(cotizacion_json) IS NOT NULL AND JSON_VALID(VALUES(cotizacion_json)) AND JSON_LENGTH(JSON_EXTRACT(VALUES(cotizacion_json), '$.items')) > 0
              THEN VALUES(cotizacion_json)
            WHEN eventos.cotizacion_json IS NOT NULL AND JSON_VALID(eventos.cotizacion_json) AND JSON_LENGTH(JSON_EXTRACT(eventos.cotizacion_json, '$.items')) > 0
              THEN eventos.cotizacion_json
            ELSE COALESCE(VALUES(cotizacion_json), eventos.cotizacion_json)
          END`,
        [
          id,
          str(e?.groupId).trim() || null,
          str(e?.name).trim() || '(sin nombre)',
          str(e?.salon).trim() || '(sin salon)',
          str(e?.mainSalon).trim() || str(e?.salon).trim() || null,
          asDate(e?.date) || '1970-01-01',
          asDate(e?.eventDateStart || e?.reservationDateStart || e?.seriesDateStart || e?.date) ||
            '1970-01-01',
          asDate(
            e?.eventDateEnd ||
              e?.reservationDateEnd ||
              e?.seriesDateEnd ||
              e?.endDate ||
              e?.eventDateStart ||
              e?.reservationDateStart ||
              e?.seriesDateStart ||
              e?.date
          ) || '1970-01-01',
          asTime(e?.startTime) || '00:00:00',
          asTime(e?.endTime) || '00:30:00',
          str(e?.status).trim() || 'Lista de Espera',
          str(e?.userId).trim() || null,
          e?.pax === null || e?.pax === undefined || e?.pax === ''
            ? null
            : Math.max(0, Number(e.pax)),
          e?.paxCompartido === 'principal' ||
          e?.paxCompartido === 2 ||
          e?.paxTipo === 'principal' ||
          Number(e?.pax_compartido) === 2
            ? 2
            : e?.paxCompartido === true ||
                Number(e?.paxCompartido) === 1 ||
                Number(e?.pax_compartido) === 1
              ? 1
              : 0,
          e?.slotPax === null || e?.slotPax === undefined || e?.slotPax === ''
            ? null
            : Math.max(0, Number(e.slotPax)),
          str(e?.notes).trim() || null,
          e?.quote && typeof e.quote === 'object'
            ? JSON.stringify(normalizeQuoteFinancials(e.quote))
            : null,
        ]
      );

      // Anticipos (solo para el ID base principal)
      const baseId = id.replace(/_(s|slot)\d+_\d{6,}$/, '');
      if (id === baseId) {
        const existingAdvancesById = new Map();
        try {
          const [dbExisting] = await conn.query(
            'SELECT id, creado_en_iso, id_usuario_creador, nombre_usuario_creador, datos_evidencia FROM anticipos_evento WHERE id_evento = ? OR id_evento = ?',
            [baseId, id]
          );
          for (const ea of dbExisting) {
            existingAdvancesById.set(str(ea.id), {
              createdAt: str(ea.creado_en_iso || ''),
              createdByUserId: str(ea.id_usuario_creador || ''),
              createdByName: str(ea.nombre_usuario_creador || ''),
              datos_evidencia: str(ea.datos_evidencia || ''),
            });
          }
        } catch {
          // noop
        }

        const advanceLogs = Array.isArray(e?.quote?.advanceLogs) ? e.quote.advanceLogs : [];
        const nowIso = new Date().toISOString();

        if (e?.quote && typeof e.quote === 'object' && Array.isArray(e.quote.advances)) {
          const incomingAdvances = e.quote.advances;
          const incomingIds = new Set(incomingAdvances.map((a) => str(a.id)));

          for (const existingId of existingAdvancesById.keys()) {
            if (!incomingIds.has(existingId)) {
              const delLog = advanceLogs.findLast((l) => str(l.tone) === 'deleted');
              const actorId = str(delLog?.actorId || '').trim() || null;
              const actorName = str(delLog?.actorName || 'Sistema').trim();
              const detalle = str(delLog?.change || 'Anticipo eliminado').trim();
              const logAt = str(delLog?.at || nowIso).trim();
              await conn.query(
                `INSERT INTO historial_anticipos (id, id_anticipo, id_evento, accion, id_usuario_actor, nombre_usuario_actor, detalle, creado_en_iso)
                 VALUES (?, ?, ?, 'deleted', ?, ?, ?, ?)`,
                [
                  `ha_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                  existingId,
                  baseId,
                  actorId,
                  actorName,
                  detalle,
                  logAt,
                ]
              );
            }
          }

          const deleteIds = [...existingAdvancesById.keys()].filter((eid) => !incomingIds.has(eid));
          if (deleteIds.length > 0) {
            const placeholders = deleteIds.map(() => '?').join(',');
            await conn.query(
              `DELETE FROM anticipos_evento WHERE (id_evento = ? OR id_evento = ?) AND id IN (${placeholders})`,
              [baseId, id, ...deleteIds]
            );
          }

          for (const adv of incomingAdvances) {
            const advId =
              str(adv.id).trim() || `adv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
            const existingMeta = existingAdvancesById.get(advId);
            let editadoPorId = null;
            let editadoPorNombre = null;
            let editadoEnIso = null;
            if (existingMeta) {
              const editedLog = advanceLogs.findLast((l) => str(l.tone) === 'edited');
              editadoPorId = str(editedLog?.actorId || '').trim() || null;
              editadoPorNombre = str(editedLog?.actorName || '').trim() || null;
              editadoEnIso = str(editedLog?.at || '').trim() || null;
            }

            let datosEvidencia = null;
            const incomingUrl = str(adv.evidenceDataUrl || '').trim();
            if (incomingUrl.startsWith('data:')) {
              datosEvidencia = incomingUrl;
            } else if (incomingUrl.startsWith('/api/anticipos/') && existingMeta?.datos_evidencia) {
              datosEvidencia = existingMeta.datos_evidencia;
            }

            await conn.query(
              `INSERT INTO anticipos_evento
                (id, id_evento, fecha_anticipo, monto, tipo_pago, descripcion, numero_boleta, id_usuario_creador, nombre_usuario_creador, nombre_evidencia, tipo_evidencia, datos_evidencia, creado_en_iso, editado_por_id, editado_por_nombre, editado_en_iso)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE
                id_evento = VALUES(id_evento),
                fecha_anticipo = VALUES(fecha_anticipo),
                monto = VALUES(monto),
                tipo_pago = VALUES(tipo_pago),
                descripcion = VALUES(descripcion),
                numero_boleta = VALUES(numero_boleta),
                id_usuario_creador = COALESCE(VALUES(id_usuario_creador), anticipos_evento.id_usuario_creador),
                nombre_usuario_creador = COALESCE(VALUES(nombre_usuario_creador), anticipos_evento.nombre_usuario_creador),
                nombre_evidencia = VALUES(nombre_evidencia),
                tipo_evidencia = VALUES(tipo_evidencia),
                datos_evidencia = VALUES(datos_evidencia),
                editado_por_id = VALUES(editado_por_id),
                editado_por_nombre = VALUES(editado_por_nombre),
                editado_en_iso = VALUES(editado_en_iso)`,
              [
                advId,
                baseId,
                asDate(adv.date || ''),
                Math.max(0, Number(adv.amount || 0)),
                str(adv.paymentType || 'Efectivo').trim(),
                str(adv.description || '').trim() || null,
                str(adv.voucherNumber || '').trim() || null,
                str(adv.createdByUserId || '').trim() || existingMeta?.createdByUserId || null,
                str(adv.createdByName || '').trim() || existingMeta?.createdByName || null,
                str(adv.evidenceName || '').trim() || null,
                str(adv.evidenceType || '').trim() || null,
                datosEvidencia,
                existingMeta?.createdAt || str(adv.createdAt || '').trim() || null,
                editadoPorId,
                editadoPorNombre,
                editadoEnIso,
              ]
            );

            const accion = existingMeta ? 'edited' : 'added';
            const logEntry = advanceLogs.findLast((l) => str(l.tone) === accion);
            const haActorId = logEntry
              ? str(logEntry.actorId || '').trim() || null
              : str(adv.createdByUserId || '').trim() || null;
            const haActorName = logEntry
              ? str(logEntry.actorName || '').trim() || 'Sistema'
              : str(adv.createdByName || '').trim() || 'Sistema';
            const haDetalle = logEntry
              ? str(logEntry.change || '').trim()
              : `${accion === 'added' ? 'Agregado' : 'Editado'} anticipo: Q ${Math.max(0, Number(adv.amount || 0)).toFixed(2)}`;
            const haAt = logEntry
              ? str(logEntry.at || '').trim() || nowIso
              : str(adv.createdAt || '').trim() || nowIso;

            await conn.query(
              `INSERT INTO historial_anticipos (id, id_anticipo, id_evento, accion, id_usuario_actor, nombre_usuario_actor, detalle, creado_en_iso)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                `ha_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                advId,
                id,
                accion,
                haActorId,
                haActorName,
                haDetalle,
                haAt,
              ]
            );
          }
        }
      }

      // Cotizaciones (solo para el ID base principal)
      const hasIncomingQuoteItems =
        e?.quote &&
        typeof e.quote === 'object' &&
        Array.isArray(e.quote.items) &&
        e.quote.items.length > 0;
      if (id === baseId && e?.quote && typeof e.quote === 'object') {
        let canOverwriteRelationalQuote = hasIncomingQuoteItems;
        if (!canOverwriteRelationalQuote) {
          try {
            const [existingItemsCheck] = await conn.query(
              'SELECT COUNT(*) AS cnt FROM items_cotizacion_evento WHERE id_evento = ?',
              [id]
            );
            if (Number(existingItemsCheck?.[0]?.cnt || 0) === 0) {
              canOverwriteRelationalQuote = true;
            }
          } catch {
            canOverwriteRelationalQuote = false;
          }
        }

        if (canOverwriteRelationalQuote) {
          const q = e.quote;
          const desiredCodeNum = parseQuoteCodeNumber(q.code);
          const desiredCode = desiredCodeNum > 0 ? formatQuoteCode(desiredCodeNum) : '';
          if (desiredCode && !usedQuoteCodes.has(desiredCode)) {
            q.code = desiredCode;
            usedQuoteCodes.add(desiredCode);
          } else {
            let nextCode = '';
            for (let guard = 0; guard < 5000; guard++) {
              const candidate = await reserveNextDocCodeInConn(conn, 'COT');
              if (!usedQuoteCodes.has(candidate)) {
                nextCode = candidate;
                break;
              }
            }
            if (!nextCode) {
              throw new Error('No se pudo reservar un codigo de cotizacion unico.');
            }
            q.code = nextCode;
            usedQuoteCodes.add(nextCode);
          }

          const quoteTotals = calculateQuoteTotals(q);
          const currentVersion = Math.max(1, Number(q.version || 1));
          await conn.query(
            `INSERT INTO cotizaciones_evento
              (id_evento, id_empresa, id_encargado, nombre_empresa, nombre_encargado, contacto, correo, facturar_a, direccion, tipo_evento, lugar, horario_texto, codigo, fecha_documento, telefono, nit, personas, fecha_evento, folio, fecha_fin, fecha_max_pago, tipo_pago, notas_internas, notas, version_actual, subtotal, descuento_tipo, descuento_valor, descuento_monto, propina_tipo, propina_valor, propina_monto, total_neto, cotizado_en_iso, json_crudo)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
              id_empresa = VALUES(id_empresa),
              id_encargado = VALUES(id_encargado),
              nombre_empresa = VALUES(nombre_empresa),
              nombre_encargado = VALUES(nombre_encargado),
              contacto = VALUES(contacto),
              correo = VALUES(correo),
              facturar_a = VALUES(facturar_a),
              direccion = VALUES(direccion),
              tipo_evento = VALUES(tipo_evento),
              lugar = VALUES(lugar),
              horario_texto = VALUES(horario_texto),
              codigo = VALUES(codigo),
              fecha_documento = VALUES(fecha_documento),
              telefono = VALUES(telefono),
              nit = VALUES(nit),
              personas = VALUES(personas),
              fecha_evento = VALUES(fecha_evento),
              folio = VALUES(folio),
              fecha_fin = VALUES(fecha_fin),
              fecha_max_pago = VALUES(fecha_max_pago),
              tipo_pago = VALUES(tipo_pago),
              notas_internas = VALUES(notas_internas),
              notas = VALUES(notas),
              version_actual = VALUES(version_actual),
              subtotal = VALUES(subtotal),
              descuento_tipo = VALUES(descuento_tipo),
              descuento_valor = VALUES(descuento_valor),
              descuento_monto = VALUES(descuento_monto),
              propina_tipo = VALUES(propina_tipo),
              propina_valor = VALUES(propina_valor),
              propina_monto = VALUES(propina_monto),
              total_neto = VALUES(total_neto),
              cotizado_en_iso = VALUES(cotizado_en_iso),
              json_crudo = VALUES(json_crudo)`,
            [
              id,
              str(q.companyId).trim() || null,
              str(q.managerId).trim() || null,
              str(q.companyName).trim() || null,
              str(q.managerName).trim() || null,
              str(q.contact).trim() || null,
              str(q.email).trim() || null,
              str(q.billTo).trim() || null,
              str(q.address).trim() || null,
              str(q.eventType).trim() || null,
              str(q.venue).trim() || null,
              str(q.schedule).trim() || null,
              str(q.code).trim() || null,
              asDate(q.docDate),
              str(q.phone).trim() || null,
              str(q.nit).trim() || null,
              q.people === null || q.people === undefined || q.people === ''
                ? null
                : Math.max(0, Number(q.people)),
              asDate(q.eventDate),
              str(q.folio).trim() || null,
              asDate(q.endDate),
              asDate(q.dueDate),
              str(q.paymentType).trim() || null,
              str(q.internalNotes).trim() || null,
              str(q.notes).trim() || null,
              currentVersion,
              Number(quoteTotals.subtotal || 0),
              normalizeDiscountType(q.discountType),
              Number(quoteTotals.discountValue || 0),
              Number(quoteTotals.discountAmount || 0),
              normalizeTipType(q.tipType),
              Number(quoteTotals.tipValue || 0),
              Number(quoteTotals.tipAmount || 0),
              Number(quoteTotals.total || 0),
              str(q.quotedAt).trim() || null,
              safeJsonStringify(q),
            ]
          );

          const items = Array.isArray(q.items) ? q.items : [];
          const incomingItemIds = [];
          const itemValues = [];
          const itemParams = [];
          for (let itemIdx = 0; itemIdx < items.length; itemIdx++) {
            const item = items[itemIdx];
            const itemId = buildQuoteItemPrimaryKey(id, item, itemIdx);
            incomingItemIds.push(itemId);
            itemValues.push('(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
            itemParams.push(
              itemId,
              id,
              str(item?.serviceId).trim() || null,
              asDate(item?.serviceDate),
              Number(item?.qty || 0),
              Number(item?.price || 0),
              Number(item?.unitPrice || item?.price || 0),
              normalizeQuantityMode(item?.quantityMode),
              Number(item?.qty || 0) * Number(item?.price || 0),
              str(item?.name || item?.description).trim() || '(sin descripcion)',
              str(item?.description).trim() || null
            );
          }

          const [existingItemRows] = await conn.query(
            'SELECT id FROM items_cotizacion_evento WHERE id_evento = ?',
            [id]
          );
          const existingItemIds = existingItemRows.map((r) => String(r.id));
          const incomingSet = new Set(incomingItemIds);
          const toDelete = existingItemIds.filter((eid) => !incomingSet.has(eid));

          if (toDelete.length > 0) {
            await conn.query(
              `DELETE FROM items_cotizacion_evento WHERE id_evento = ? AND id IN (${toDelete.map(() => '?').join(',')})`,
              [id, ...toDelete]
            );
          }

          if (itemValues.length > 0) {
            await conn.query(
              `INSERT INTO items_cotizacion_evento
                (id, id_evento, id_servicio, fecha_servicio, cantidad, precio, precio_unitario, modo_cantidad, total_linea, nombre, descripcion)
               VALUES ${itemValues.join(',')}
               ON DUPLICATE KEY UPDATE
                id_evento = VALUES(id_evento),
                id_servicio = VALUES(id_servicio),
                fecha_servicio = VALUES(fecha_servicio),
                cantidad = VALUES(cantidad),
                precio = VALUES(precio),
                precio_unitario = VALUES(precio_unitario),
                modo_cantidad = VALUES(modo_cantidad),
                total_linea = VALUES(total_linea),
                nombre = VALUES(nombre),
                descripcion = VALUES(descripcion)`,
              itemParams
            );
          }

          const versionRows = [];
          const rawVersions = Array.isArray(q.versions) ? q.versions : [];
          for (const v of rawVersions) {
            if (!v || typeof v !== 'object') continue;
            const versionNum = Math.max(1, Number(v.version || 0));
            versionRows.push({
              version: versionNum,
              snapshot: { ...v, version: versionNum, versions: [] },
            });
          }
          const currentVersionForRows = Math.max(1, Number(q.version || versionRows.length + 1));
          if (!versionRows.some((x) => Number(x.version) === currentVersionForRows)) {
            versionRows.push({
              version: currentVersionForRows,
              snapshot: { ...q, version: currentVersionForRows, versions: [] },
            });
          }
          versionRows.sort((a, b) => Number(a.version) - Number(b.version));

          if (versionRows.length > 0) {
            const versionValues = [];
            const versionParams = [];
            const versionItemValues = [];
            const versionItemParams = [];

            for (const v of versionRows) {
              const vTotals = calculateQuoteTotals(v.snapshot);
              versionValues.push('(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
              versionParams.push(
                id,
                Number(v.version),
                Number(vTotals.subtotal || 0),
                normalizeDiscountType(v.snapshot?.discountType),
                Number(vTotals.discountValue || 0),
                Number(vTotals.discountAmount || 0),
                normalizeTipType(v.snapshot?.tipType),
                Number(vTotals.tipValue || 0),
                Number(vTotals.tipAmount || 0),
                Number(vTotals.total || 0),
                str(v.snapshot?.quotedAt).trim() || null,
                safeJsonStringify(v.snapshot)
              );

              const itemsVersion = Array.isArray(v.snapshot?.items) ? v.snapshot.items : [];
              for (let idx = 0; idx < itemsVersion.length; idx++) {
                const item = itemsVersion[idx];
                versionItemValues.push('(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
                versionItemParams.push(
                  id,
                  Number(v.version),
                  idx + 1,
                  str(item?.serviceId).trim() || null,
                  asDate(item?.serviceDate),
                  Number(item?.qty || 0),
                  Number(item?.price || 0),
                  Number(item?.unitPrice || item?.price || 0),
                  normalizeQuantityMode(item?.quantityMode),
                  Number(item?.qty || 0) * Number(item?.price || 0),
                  str(item?.name || item?.description).trim() || '(sin descripcion)',
                  str(item?.description).trim() || null
                );
              }
            }

            if (versionValues.length > 0) {
              await conn.query(
                `INSERT INTO cotizacion_versiones_evento
                  (id_evento, version_num, subtotal, descuento_tipo, descuento_valor, descuento_monto, propina_tipo, propina_valor, propina_monto, total_neto, cotizado_en_iso, json_crudo)
                 VALUES ${versionValues.join(',')}
                 ON DUPLICATE KEY UPDATE
                  subtotal = VALUES(subtotal),
                  descuento_tipo = VALUES(descuento_tipo),
                  descuento_valor = VALUES(descuento_valor),
                  descuento_monto = VALUES(descuento_monto),
                  propina_tipo = VALUES(propina_tipo),
                  propina_valor = VALUES(propina_valor),
                  propina_monto = VALUES(propina_monto),
                  total_neto = VALUES(total_neto),
                  cotizado_en_iso = VALUES(cotizado_en_iso),
                  json_crudo = VALUES(json_crudo)`,
                versionParams
              );
            }

            if (versionItemValues.length > 0) {
              await conn.query(
                `INSERT INTO items_cotizacion_version_evento
                  (id_evento, version_num, fila_num, id_servicio, fecha_servicio, cantidad, precio, precio_unitario, modo_cantidad, total_linea, nombre, descripcion)
                 VALUES ${versionItemValues.join(',')}
                 ON DUPLICATE KEY UPDATE
                  id_servicio = VALUES(id_servicio),
                  fecha_servicio = VALUES(fecha_servicio),
                  cantidad = VALUES(cantidad),
                  precio = VALUES(precio),
                  precio_unitario = VALUES(precio_unitario),
                  modo_cantidad = VALUES(modo_cantidad),
                  total_linea = VALUES(total_linea),
                  nombre = VALUES(nombre),
                  descripcion = VALUES(descripcion)`,
                versionItemParams
              );
            }
          }

          const serializedQ = JSON.stringify(q);
          await conn.query(
            `UPDATE eventos SET cotizacion_json = CASE
              WHEN ? IS NOT NULL AND JSON_VALID(?) AND JSON_LENGTH(JSON_EXTRACT(?, '$.items')) > 0
                THEN ?
              WHEN eventos.cotizacion_json IS NOT NULL AND JSON_VALID(eventos.cotizacion_json) AND JSON_LENGTH(JSON_EXTRACT(eventos.cotizacion_json, '$.items')) > 0
                THEN eventos.cotizacion_json
              ELSE COALESCE(?, eventos.cotizacion_json)
            END WHERE id = ?`,
            [serializedQ, serializedQ, serializedQ, serializedQ, serializedQ, id]
          );
        }

        await conn
          .query(
            `UPDATE posibles_ventas
                SET primer_seguimiento_en = COALESCE(primer_seguimiento_en, CURRENT_TIMESTAMP),
                    ultimo_seguimiento_en = CURRENT_TIMESTAMP
              WHERE evento_id IS NOT NULL
                AND (
                  evento_id = ?
                  OR evento_id = ?
                  OR evento_id = SUBSTRING_INDEX(?, '_s', 1)
                  OR SUBSTRING_INDEX(evento_id, '_s', 1) = ?
                )`,
            [id, id, id, id]
          )
          .catch(() => {});
      }
    }

    // Reasignar informes_eventos al salón principal designado
    try {
      const groupsWithMain = new Map();
      for (const e of events) {
        const gid = str(e?.groupId || e?.id || '').trim();
        const sPrincipal = str(e?.mainSalon || '').trim();
        const sName = str(e?.salon || '').trim();
        if (gid && sPrincipal && sName === sPrincipal) {
          groupsWithMain.set(gid, str(e.id).trim());
        }
      }
      for (const [gid, principalSlotId] of groupsWithMain) {
        if (!principalSlotId) continue;
        const cleanPrincipalSlotId = str(principalSlotId).replace(/^#/, '').trim();
        const cleanBaseId = str(gid).replace(/^#/, '').trim();
        await conn.query(
          `UPDATE informes_eventos
           SET id_ocupacion = ?
           WHERE (REPLACE(id_ocupacion, '#', '') = ? OR REPLACE(id_ocupacion, '#', '') LIKE CONCAT(?, '_%'))
             AND REPLACE(id_ocupacion, '#', '') != ?
             AND REPLACE(id_ocupacion, '#', '') NOT IN (SELECT REPLACE(id, '#', '') FROM eventos)`,
          [cleanPrincipalSlotId, cleanBaseId, cleanBaseId, cleanPrincipalSlotId]
        );
      }
    } catch (infSyncErr) {
      console.warn('[Sync informes_eventos main salon]', infSyncErr.message);
    }

    // Historial de eventos (incremental)
    if (JSON.stringify(changeHistory) !== JSON.stringify(oldChangeHistory)) {
      for (const [eventKey, rows] of Object.entries(changeHistory)) {
        if (!Array.isArray(rows)) continue;
        const oldRows = oldChangeHistory[eventKey] || [];
        const oldSet = new Set(
          oldRows.map(
            (o) =>
              `${str(o?.at).trim()}|${str(o?.actorUserId).trim()}|${str(o?.actorName).trim()}|${str(o?.change).trim()}`
          )
        );

        for (const row of rows) {
          const at = str(row?.at).trim();
          const actorUserId = str(row?.actorUserId).trim();
          const actorName = str(row?.actorName).trim();
          const change = str(row?.change).trim();
          const lookupKey = `${at}|${actorUserId}|${actorName}|${change}`;
          if (!oldSet.has(lookupKey)) {
            await conn.query(
              `INSERT INTO historial_evento
                (clave_evento, cambiado_en_iso, cambiado_en, id_usuario_actor, nombre_actor, cambio_texto)
               VALUES (?, ?, ?, ?, ?, ?)`,
              [
                str(eventKey).trim(),
                at || null,
                asDateTime(at),
                actorUserId || null,
                actorName || null,
                change || '',
              ]
            );
          }
        }
      }
    }

    // Recordatorios
    if (JSON.stringify(reminders) !== JSON.stringify(oldReminders)) {
      for (const [eventKey, rows] of Object.entries(reminders)) {
        if (!Array.isArray(rows)) continue;
        for (const row of rows) {
          const reminderId = str(row?.id).trim() || `rem_${Math.random().toString(16).slice(2)}`;
          await conn.query(
            `INSERT INTO recordatorios_evento
              (id, clave_evento, fecha_recordatorio, hora_recordatorio, medio, notas, creado_en_iso, creado_en, id_usuario_creador, finalizado)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
              clave_evento = VALUES(clave_evento),
              fecha_recordatorio = VALUES(fecha_recordatorio),
              hora_recordatorio = VALUES(hora_recordatorio),
              medio = VALUES(medio),
              notas = VALUES(notas),
              creado_en_iso = VALUES(creado_en_iso),
              creado_en = VALUES(creado_en),
              id_usuario_creador = VALUES(id_usuario_creador),
              finalizado = VALUES(finalizado)`,
            [
              reminderId,
              str(eventKey).trim(),
              asDate(row?.date),
              asTime(row?.time),
              str(row?.channel).trim() || '(sin canal)',
              str(row?.notes).trim() || null,
              str(row?.createdAt).trim() || null,
              asDateTime(row?.createdAt),
              str(row?.createdByUserId).trim() || null,
              row?.finalizado ? 1 : 0,
            ]
          );
        }
      }

      for (const eventKey of Object.keys(reminders)) {
        await conn
          .query(
            `UPDATE posibles_ventas
                SET primer_seguimiento_en = COALESCE(primer_seguimiento_en, CURRENT_TIMESTAMP),
                    ultimo_seguimiento_en = CURRENT_TIMESTAMP
              WHERE evento_id IS NOT NULL
                AND (
                  evento_id = ?
                  OR evento_id = ?
                  OR evento_id = SUBSTRING_INDEX(?, '_s', 1)
                  OR SUBSTRING_INDEX(evento_id, '_s', 1) = ?
                )`,
            [eventKey, eventKey, eventKey, eventKey]
          )
          .catch(() => {});
      }
    }

    // Claves KV
    await upsertKv(conn, 'quickTemplates', quickTemplates);
    await upsertKv(conn, 'quoteServiceTemplates', quoteServiceTemplates);
    await upsertKv(conn, 'contractTemplates', contractTemplates);
    await upsertKv(conn, 'disabledCompanies', disabledCompanies);
    await upsertKv(conn, 'disabledServices', disabledServices);
    await upsertKv(conn, 'disabledManagers', disabledManagers);
    await upsertKv(conn, 'disabledSalones', disabledSalones);
    await upsertKv(
      conn,
      'globalMonthlyGoals',
      globalMonthlyGoals
        .map((g) => ({
          month: str(g?.month),
          amount: Math.max(0, Number(g?.amount || 0)),
          active: g?.active !== false,
        }))
        .filter((g) => /^\d{4}-\d{2}$/.test(g.month))
    );
    await upsertKv(conn, 'checklistTemplates', checklistTemplates);
    await upsertKv(conn, 'checklistTemplateItems', checklistTemplateItems);
    await upsertKv(
      conn,
      'checklistTemplateSections',
      checklistTemplateSections.map((s) => str(s)).filter(Boolean)
    );
    await upsertKv(
      conn,
      'menuMontajeSections',
      menuMontajeSections.map((s) => str(s)).filter(Boolean)
    );
    await upsertKv(
      conn,
      'menuMontajeBebidas',
      menuMontajeBebidas
        .map((b) => ({
          id: str(b?.id),
          nombre: str(b?.nombre || b?.name),
          activo: b?.activo !== false,
        }))
        .filter((b) => b.id && b.nombre)
    );

    if (
      eventChecklists &&
      typeof eventChecklists === 'object' &&
      Object.keys(eventChecklists).length > 0
    ) {
      for (const [eventoId, data] of Object.entries(eventChecklists)) {
        if (!eventoId || !data) continue;
        await conn.query(
          `INSERT INTO checklists_evento (id_evento, checklist_json)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE checklist_json = VALUES(checklist_json)`,
          [eventoId, typeof data === 'string' ? data : JSON.stringify(data)]
        );
      }
    }
    await conn.query(
      "INSERT INTO app_state_kv (clave, valor_json) VALUES ('eventChecklists', '{}') ON DUPLICATE KEY UPDATE valor_json = '{}'"
    );

    await upsertKv(conn, 'occupancyWeeklyOps', occupancyWeeklyOps);
    await upsertKv(conn, 'salonCapacities', salonCapacities);
    await upsertKv(conn, 'salonOccupancyEnabled', salonOccupancyEnabled);
    await upsertKv(conn, 'salonConflictDisabled', salonConflictDisabled);
    await upsertKv(conn, 'exchangeRate', Number(state.exchangeRate || 7.75));
    await upsertKv(
      conn,
      'appointmentReminderOffset',
      Number(state.appointmentReminderOffset || 0)
    );
    await upsertKv(conn, 'pastEventEditGraceDays', Number(state.pastEventEditGraceDays || 0));
    await upsertKv(conn, 'maintenanceMode', state.maintenanceMode === true);
    await upsertKv(
      conn,
      'informe_tiempos_orden',
      Array.isArray(state.informe_tiempos_orden) ? state.informe_tiempos_orden : null
    );
    await upsertKv(
      conn,
      'informe_tipos_montaje',
      Array.isArray(state.informe_tipos_montaje) ? state.informe_tipos_montaje : null
    );
    await upsertKv(conn, 'services', services);
    await upsertKv(conn, 'serviceCategories', serviceCategories);

    // Tablas dedicadas de servicios y categorías
    await conn.query('DELETE FROM servicios');
    await conn.query('DELETE FROM subcategorias_servicio');
    await conn.query('DELETE FROM categorias_servicio');
    for (const cat of serviceCategories) {
      const [catResult] = await conn.query(
        'INSERT INTO categorias_servicio (nombre) VALUES (?)',
        [str(cat.name || '').trim() || 'Sin nombre']
      );
      const catId = Number(catResult.insertId);
      const subs = Array.isArray(cat.subcategories) ? cat.subcategories : [];
      for (const sub of subs) {
        const [subResult] = await conn.query(
          'INSERT INTO subcategorias_servicio (id_categoria, nombre) VALUES (?, ?)',
          [catId, str(sub.name || '').trim() || 'Sin nombre']
        );
        sub._dbId = Number(subResult.insertId);
      }
    }

    const [allSubs] = await conn.query(
      'SELECT id, nombre, id_categoria FROM subcategorias_servicio'
    );
    const subByName = {};
    for (const srow of allSubs) {
      subByName[`${srow.id_categoria}::${str(srow.nombre).trim().toLowerCase()}`] = Number(srow.id);
    }
    const [allCats] = await conn.query('SELECT id, nombre FROM categorias_servicio');
    const catByName = {};
    for (const crow of allCats) {
      catByName[str(crow.nombre).trim().toLowerCase()] = Number(crow.id);
    }

    for (const svc of services) {
      const svcId = str(svc.id).trim();
      if (!svcId) continue;
      const catName = str(svc.category || 'General').trim();
      const catId = catByName[catName.toLowerCase()] || null;
      const subName = str(svc.subcategory || '').trim();
      const subId =
        subName && catId ? subByName[`${catId}::${subName.toLowerCase()}`] || null : null;

      await conn.query(
        `INSERT INTO servicios (id, nombre, precio, descripcion, id_categoria, id_subcategoria, modo_cantidad, activo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          nombre = VALUES(nombre),
          precio = VALUES(precio),
          descripcion = VALUES(descripcion),
          id_categoria = VALUES(id_categoria),
          id_subcategoria = VALUES(id_subcategoria),
          modo_cantidad = VALUES(modo_cantidad),
          activo = VALUES(activo)`,
        [
          svcId,
          str(svc.name || 'Sin nombre').trim(),
          Number(svc.price || 0),
          str(svc.description || '').trim() || null,
          catId,
          subId,
          String(svc.quantityMode || 'MANUAL').trim(),
          svc.active !== false ? 1 : 0,
        ]
      );
    }

    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    fkDisabled = false;
    await conn.commit();
  } catch (error) {
    console.error('[LegacyState] Error en writeStateToTables:', sanitizeForLog(error));
    if (fkDisabled) {
      try {
        await conn.query('SET FOREIGN_KEY_CHECKS = 1');
      } catch {
        // noop
      }
    }
    try {
      await conn.rollback();
    } catch {
      // noop
    }
    throw error;
  } finally {
    conn.release();
  }
}

export async function saveLegacyState(nextState, io = null) {
  const mergedState = { ...nextState };
  let currentResult = null;
  try {
    currentResult = await readStateFromTables();
    if (currentResult && currentResult.state) {
      const current = currentResult.state;
      for (const [key, value] of Object.entries(current)) {
        if (!(key in nextState)) {
          mergedState[key] = value;
        }
      }
    }
  } catch (err) {
    console.warn('[LegacyState] No se pudo leer estado actual para merge:', err.message);
  }

  await writeStateToTables(mergedState, currentResult);

  const prevState = currentResult && currentResult.state ? currentResult.state : null;
  if (prevState) {
    try {
      await cleanupNotificacionesPorSeguimiento(prevState, mergedState, io);
    } catch (err) {
      console.warn('[LegacyState] cleanupNotificacionesPorSeguimiento falló:', err.message || err);
    }
  }

  return {
    eventsCount: mergedState.events?.length || nextState.events?.length || 0,
  };
}
