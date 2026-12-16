import pool from '../config/db.js';
import { buildLead, computeEstado } from './posiblesVentasService.js';

const MODEL_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedModel = null;
let cachedModelAt = 0;

const FEATURE_META = [
  { key: 'hasLinkedEvent', label: 'Reserva / cotización vinculada', priorWeight: 0.95 },
  { key: 'stageProgress', label: 'Avance en etapa comercial', priorWeight: 0.75 },
  { key: 'responseSpeedScore', label: 'Velocidad de primera respuesta', priorWeight: 0.65 },
  { key: 'followUpFreshness', label: 'Seguimiento reciente activo', priorWeight: 0.85 },
  { key: 'leadTimeScore', label: 'Ventana de tiempo al evento', priorWeight: 0.45 },
  { key: 'paxScore', label: 'Tamaño del evento (PAX)', priorWeight: 0.25 },
  { key: 'isRecurrentClient', label: 'Cliente recurrente en historial', priorWeight: 0.55 },
  { key: 'salonWinRateDelta', label: 'Tasa histórica de cierre del salón', priorWeight: 0.5 },
  { key: 'sellerWinRateDelta', label: 'Efectividad histórica del vendedor', priorWeight: 0.45 },
  { key: 'infoCompleteness', label: 'Información completa del prospecto', priorWeight: 0.35 },
];

const FEATURE_KEYS = FEATURE_META.map((f) => f.key);
const PRIOR_WEIGHTS = FEATURE_META.map((f) => f.priorWeight);

function sigmoid(z) {
  if (z > 35) return 1;
  if (z < -35) return 0;
  return 1 / (1 + Math.exp(-z));
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function normText(s) {
  return String(s || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function normPhone(p) {
  return String(p || '').replace(/\D/g, '');
}

function stripSlotSuffix(id) {
  return String(id || '').replace(/_(s|slot)\d+.*$/, '').trim();
}

function parseMs(val) {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(val);
  const t = d.getTime();
  return Number.isFinite(t) ? t : null;
}

function hoursBetween(startVal, endVal) {
  const s = parseMs(startVal);
  const e = parseMs(endVal);
  if (s === null || e === null) return null;
  return Math.max(0, (e - s) / (1000 * 60 * 60));
}

function daysUntilDate(dateStr, nowMs = Date.now()) {
  if (!dateStr) return null;
  const iso = String(dateStr).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(y, m - 1, d).getTime();
  const today = new Date(nowMs);
  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return Math.round((target - todayMidnight) / (1000 * 60 * 60 * 24));
}

function formatAmount(amount, currency = 'GTQ') {
  const num = Number(amount || 0);
  const isUsd = String(currency || '').trim().toUpperCase() === 'USD';
  const prefix = isUsd ? '$ ' : 'Q ';
  return prefix + num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function safeParseJson(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw));
  } catch {
    return null;
  }
}

function normalizeRole(role) {
  return String(role || '').trim().toLowerCase();
}

export function assertCanAnalyzeLeads(user) {
  const rol = normalizeRole(user?.rol || user?.role);
  if (rol !== 'admin' && rol !== 'vendedor') {
    const err = new Error('Solo administradores y vendedores pueden ejecutar el análisis ML.');
    err.status = 403;
    throw err;
  }
}

export function extractQuoteTotalGtq(quoteObj, fallbackRate = 7.75) {
  if (!quoteObj || typeof quoteObj !== 'object') return { total: 0, totalGtq: 0, currency: 'GTQ', itemsCount: 0, discount: 0 };
  const currency = String(quoteObj.currency || 'GTQ').trim().toUpperCase() === 'USD' ? 'USD' : 'GTQ';
  const rawTotal = typeof quoteObj.total === 'number'
    ? quoteObj.total
    : Number(String(quoteObj.total || '0').replace(/[^0-9.-]+/g, '')) || 0;
  const rate = Number(quoteObj.exchangeRate) > 0 ? Number(quoteObj.exchangeRate) : fallbackRate;
  const totalGtq = currency === 'USD' ? Math.round(rawTotal * rate * 100) / 100 : rawTotal;
  const itemsCount = Array.isArray(quoteObj.items) ? quoteObj.items.length : 0;
  const discount = Number(quoteObj.discountAmount ?? quoteObj.discountValue ?? 0) || 0;
  return { total: rawTotal, totalGtq, currency, itemsCount, discount };
}

export function detectCommercialSignals(lead, extraContext = {}) {
  const corpusParts = [
    lead.notas || '',
    ...(Array.isArray(lead.servicios) ? lead.servicios : []),
    ...(Array.isArray(extraContext.reminderNotes) ? extraContext.reminderNotes : []),
    ...(Array.isArray(extraContext.historyNotes) ? extraContext.historyNotes : []),
  ];
  const text = normText(corpusParts.join(' '));
  const signals = [];

  if (/(presupuest|caro|descuent|rebaj|precio|economic|ajustar|tarifa|barat)/.test(text)) {
    signals.push({
      key: 'precio_descuento',
      type: 'objection',
      label: 'Sensibilidad a precio / presupuesto detectada en notas',
      advice: 'Presenta 2 opciones escalonadas (menú estándar vs paquete completo) en lugar de bajar precio de entrada.',
    });
  }
  if (/(junta|gerencia|comite|aproba|autoriz|directiva|esposo|esposa|familia|socio|decision)/.test(text)) {
    signals.push({
      key: 'aprobacion',
      type: 'objection',
      label: 'Dependencia de aprobación de terceros / comité',
      advice: 'Envía un resumen ejecutivo en PDF de 1 página fácil de reenviar a quienes aprueban.',
    });
  }
  if (/(otro hotel|competencia|comparando|cotizando en|otra opcion|otros salones)/.test(text)) {
    signals.push({
      key: 'competencia',
      type: 'objection',
      label: 'Cliente comparando con otros hoteles / opciones',
      advice: 'Diferénciate por valor agregado (vistas al lago, montaje incluido, flexibilidad de horario) y agenda visita presencial.',
    });
  }
  if (/(visita|conocer|recorrido|ver salon|degustac|prueba de menu)/.test(text)) {
    signals.push({
      key: 'visita_degustacion',
      type: 'intent',
      label: 'Interés en visita al hotel o degustación',
      advice: 'Confirma día y hora exacta de la visita esta semana; los clientes que visitan cierran mucho más rápido.',
    });
  }
  if (/(tentativ|por confirmar fecha|cambiar fecha|posponer|disponibilidad)/.test(text)) {
    signals.push({
      key: 'fecha_flexible',
      type: 'objection',
      label: 'Fecha tentativa o pendiente de confirmar',
      advice: 'Propón 2 fechas alternativas concretas con bloqueo temporal de 48 horas para destrabar la decisión.',
    });
  }
  if (/(habitacion|hospedaj|cuarto|noche|estadia|bloqueo de hab)/.test(text)) {
    signals.push({
      key: 'hospedaje',
      type: 'intent',
      label: 'Oportunidad de paquete con hospedaje',
      advice: 'Incluye tarifa corporativa o bloque de habitaciones preferencial como incentivo para cerrar el salón.',
    });
  }

  return signals;
}

export function findSimilarWonEvents(lead, closedEvents = []) {
  const leadSalones = new Set((Array.isArray(lead.salones) ? lead.salones : []).map(normText).filter(Boolean));
  const leadPax = Number(lead.pax || 0);

  let similarWon = 0;
  let similarTotal = 0;
  const scoredWon = [];

  for (const ev of closedEvents) {
    const rawStatus = normText(ev.estado);
    const won = rawStatus.includes('confirm');
    const lost = rawStatus.includes('perdid') || rawStatus.includes('cancel');
    if (!won && !lost) continue;

    const evSalonNorm = normText(ev.nombre_salon);
    const evPax = Number(ev.pax || 0);
    let score = 0;

    if (leadSalones.size > 0 && evSalonNorm && leadSalones.has(evSalonNorm)) {
      score += 3;
    }
    if (leadPax > 0 && evPax > 0) {
      const ratio = Math.min(leadPax, evPax) / Math.max(leadPax, evPax);
      if (ratio >= 0.7) score += 2.5;
      else if (ratio >= 0.45) score += 1.2;
    } else if (leadSalones.size === 0) {
      score += 0.5;
    }

    if (score >= 2) {
      similarTotal += 1;
      if (won) {
        similarWon += 1;
        const parsedQuote = safeParseJson(ev.cotizacion_json);
        const qMeta = extractQuoteTotalGtq(parsedQuote);
        const createdMs = parseMs(ev.creado_en);
        const eventMs = parseMs(ev.fecha_evento);
        const anticipationDays =
          createdMs !== null && eventMs !== null && eventMs >= createdMs
            ? Math.round((eventMs - createdMs) / 86400000)
            : null;
        scoredWon.push({
          score: score + (qMeta.totalGtq > 0 ? 0.5 : 0),
          nombre: ev.nombre || 'Evento confirmado',
          salon: ev.nombre_salon || 'Salón',
          pax: evPax || null,
          totalGtq: qMeta.totalGtq,
          total: qMeta.total,
          currency: qMeta.currency,
          ticketLabel: qMeta.total > 0 ? formatAmount(qMeta.total, qMeta.currency) : null,
          anticipationDays,
        });
      }
    }
  }

  scoredWon.sort((a, b) => b.score - a.score || b.totalGtq - a.totalGtq);
  const withTicket = scoredWon.filter((x) => x.totalGtq > 0);
  const avgTicketGtq = withTicket.length > 0
    ? Math.round(withTicket.reduce((sum, x) => sum + x.totalGtq, 0) / withTicket.length)
    : 0;
  const withDays = scoredWon.filter((x) => x.anticipationDays !== null && x.anticipationDays <= 365);
  const avgAnticipationDays = withDays.length > 0
    ? Math.round(withDays.reduce((sum, x) => sum + x.anticipationDays, 0) / withDays.length)
    : null;

  return {
    similarWonCount: similarWon,
    similarTotalCount: similarTotal,
    similarWinRatePct: similarTotal > 0 ? Math.round((similarWon / similarTotal) * 100) : null,
    avgTicketGtq,
    avgTicketFormatted: avgTicketGtq > 0 ? formatAmount(avgTicketGtq, 'GTQ') : null,
    avgAnticipationDays,
    examples: scoredWon.slice(0, 3).map(({ nombre, salon, pax, ticketLabel }) => ({
      nombre,
      salon,
      pax,
      ticketLabel,
    })),
  };
}

export function buildHistoricalStats(leads, closedEvents = []) {
  const salonStats = new Map();
  const sellerStats = new Map();
  const clientCounts = new Map();
  let totalWon = 0;
  let totalLost = 0;

  const bump = (map, key, won) => {
    if (!key) return;
    const cur = map.get(key) || { won: 0, total: 0 };
    cur.total += 1;
    if (won) cur.won += 1;
    map.set(key, cur);
  };

  for (const lead of leads) {
    const nameKey = normText(lead.nombreCliente);
    const phoneKey = normPhone(lead.telefono);
    const emailKey = normText(lead.correo);
    if (nameKey && nameKey.length >= 4) clientCounts.set(`n:${nameKey}`, (clientCounts.get(`n:${nameKey}`) || 0) + 1);
    if (phoneKey && phoneKey.length >= 7) clientCounts.set(`p:${phoneKey}`, (clientCounts.get(`p:${phoneKey}`) || 0) + 1);
    if (emailKey && emailKey.includes('@')) clientCounts.set(`e:${emailKey}`, (clientCounts.get(`e:${emailKey}`) || 0) + 1);

    if (lead.estado === 'ganada' || lead.estado === 'perdida') {
      const won = lead.estado === 'ganada';
      if (won) totalWon += 1;
      else totalLost += 1;
      for (const s of (Array.isArray(lead.salones) ? lead.salones : [])) {
        bump(salonStats, normText(s), won);
      }
      const sellerId = String(lead.atendidoPorId || lead.vendedorId || '').trim();
      if (sellerId) bump(sellerStats, sellerId, won);
    }
  }

  for (const ev of closedEvents) {
    const rawStatus = normText(ev.estado);
    const won = rawStatus.includes('confirm');
    const lost = rawStatus.includes('perdid') || rawStatus.includes('cancel');
    if (!won && !lost) continue;
    if (won) totalWon += 1;
    else totalLost += 1;
    const salonKey = normText(ev.nombre_salon);
    if (salonKey) bump(salonStats, salonKey, won);
    const sellerId = String(ev.id_usuario || '').trim();
    if (sellerId) bump(sellerStats, sellerId, won);
    const evNameKey = normText(ev.nombre);
    if (evNameKey && evNameKey.length >= 4) {
      clientCounts.set(`n:${evNameKey}`, (clientCounts.get(`n:${evNameKey}`) || 0) + 1);
    }
  }

  const globalWinRate = totalWon + totalLost > 0 ? totalWon / (totalWon + totalLost) : 0.45;
  return { salonStats, sellerStats, clientCounts, globalWinRate, totalWon, totalLost };
}

function smoothedRate(map, key, globalRate, priorStrength = 4) {
  const entry = key ? map.get(key) : null;
  if (!entry) return globalRate;
  return (entry.won + globalRate * priorStrength) / (entry.total + priorStrength);
}

export function extractLeadFeatures(lead, histStats, nowMs = Date.now()) {
  const hasLinkedEvent = lead.eventoId ? 1 : 0;

  let stageProgress = 0;
  const linkedStatus = normText(lead._linkedEstatus || '');
  if (lead.estado === 'ganada') stageProgress = 1;
  else if (linkedStatus.includes('pre')) stageProgress = 0.85;
  else if (lead.estado === 'en_proceso' || hasLinkedEvent) stageProgress = 0.6;
  else if (lead.ultimoSeguimientoEn || lead.primerSeguimientoEn) stageProgress = 0.3;
  else stageProgress = 0;

  const assignedAt = lead.asignadoEn || lead.creadoEn;
  const firstResponseHours = hoursBetween(assignedAt, lead.primerSeguimientoEn);
  let responseSpeedScore = 0;
  if (firstResponseHours !== null) {
    if (firstResponseHours <= 2) responseSpeedScore = 1;
    else if (firstResponseHours <= 12) responseSpeedScore = 0.8;
    else if (firstResponseHours <= 24) responseSpeedScore = 0.6;
    else if (firstResponseHours <= 72) responseSpeedScore = 0.3;
    else responseSpeedScore = 0.1;
  }

  const lastContact = lead.ultimoSeguimientoEn || lead.primerSeguimientoEn;
  const daysSinceFollowUp = lastContact !== null && parseMs(lastContact) !== null
    ? Math.max(0, (nowMs - parseMs(lastContact)) / (1000 * 60 * 60 * 24))
    : null;
  const daysSinceAssigned = parseMs(assignedAt) !== null
    ? Math.max(0, (nowMs - parseMs(assignedAt)) / (1000 * 60 * 60 * 24))
    : 0;

  let followUpFreshness = -0.35;
  if (daysSinceFollowUp !== null) {
    if (daysSinceFollowUp <= 1.5) followUpFreshness = 1;
    else if (daysSinceFollowUp <= 4) followUpFreshness = 0.65;
    else if (daysSinceFollowUp <= 7) followUpFreshness = 0.25;
    else if (daysSinceFollowUp <= 14) followUpFreshness = -0.2;
    else followUpFreshness = -0.6;
  } else if (daysSinceAssigned <= 1) {
    followUpFreshness = 0.15;
  } else if (daysSinceAssigned > 5) {
    followUpFreshness = -0.65;
  }

  const daysToEvent = daysUntilDate(lead.fechaEvento, nowMs);
  let leadTimeScore = 0.3;
  if (daysToEvent !== null) {
    if (daysToEvent < 0) leadTimeScore = -0.9;
    else if (daysToEvent <= 5) leadTimeScore = -0.35;
    else if (daysToEvent <= 14) leadTimeScore = 0.2;
    else if (daysToEvent <= 120) leadTimeScore = 0.85;
    else leadTimeScore = 0.55;
  }

  const paxNum = Number(lead.pax || 0);
  const paxScore = paxNum > 0 ? clamp(Math.log1p(paxNum) / Math.log1p(500), 0, 1) : 0.2;

  const nameKey = normText(lead.nombreCliente);
  const phoneKey = normPhone(lead.telefono);
  const emailKey = normText(lead.correo);
  const recurCount = Math.max(
    nameKey ? (histStats.clientCounts.get(`n:${nameKey}`) || 0) : 0,
    phoneKey ? (histStats.clientCounts.get(`p:${phoneKey}`) || 0) : 0,
    emailKey ? (histStats.clientCounts.get(`e:${emailKey}`) || 0) : 0
  );
  const isRecurrentClient = recurCount > 1 ? 1 : 0;

  const salones = Array.isArray(lead.salones) ? lead.salones : [];
  let salonRate = histStats.globalWinRate;
  if (salones.length > 0) {
    const rates = salones.map((s) => smoothedRate(histStats.salonStats, normText(s), histStats.globalWinRate));
    salonRate = rates.reduce((a, b) => a + b, 0) / rates.length;
  }
  const salonWinRateDelta = clamp((salonRate - histStats.globalWinRate) * 2.5, -1, 1);

  const sellerId = String(lead.atendidoPorId || lead.vendedorId || '').trim();
  const sellerRate = smoothedRate(histStats.sellerStats, sellerId, histStats.globalWinRate);
  const sellerWinRateDelta = clamp((sellerRate - histStats.globalWinRate) * 2.5, -1, 1);

  const completenessPoints =
    (phoneKey.length >= 7 ? 0.25 : 0) +
    (emailKey.includes('@') ? 0.2 : 0) +
    (paxNum > 0 ? 0.2 : 0) +
    (salones.length > 0 ? 0.15 : 0) +
    ((Array.isArray(lead.servicios) && lead.servicios.length > 0) ? 0.1 : 0) +
    (String(lead.notas || '').trim().length >= 8 ? 0.1 : 0);

  const vector = [
    hasLinkedEvent,
    stageProgress,
    responseSpeedScore,
    followUpFreshness,
    leadTimeScore,
    paxScore,
    isRecurrentClient,
    salonWinRateDelta,
    sellerWinRateDelta,
    completenessPoints,
  ];

  return {
    vector,
    raw: {
      hasLinkedEvent: Boolean(hasLinkedEvent),
      stageProgress,
      firstResponseHours,
      daysSinceFollowUp,
      daysSinceAssigned,
      daysToEvent,
      paxNum,
      isRecurrentClient: Boolean(isRecurrentClient),
      salonRate,
      sellerRate,
      completenessPoints,
      hasPhone: phoneKey.length >= 7,
      hasEmail: emailKey.includes('@'),
      salones,
      servicios: Array.isArray(lead.servicios) ? lead.servicios : [],
    },
  };
}

export function trainLogisticRegression(samples, globalWinRate = 0.45) {
  const n = samples.length;
  const d = FEATURE_KEYS.length;
  const wonCount = samples.filter((s) => s.label === 1).length;
  const lostCount = n - wonCount;

  const priorBias = Math.log(clamp(globalWinRate, 0.08, 0.92) / (1 - clamp(globalWinRate, 0.08, 0.92)));

  if (n < 12 || wonCount < 3 || lostCount < 3) {
    return {
      weights: PRIOR_WEIGHTS.slice(),
      bias: priorBias - 0.8,
      means: new Array(d).fill(0.35),
      stds: new Array(d).fill(0.5),
      trainedSamples: n,
      wonSamples: wonCount,
      lostSamples: lostCount,
      globalWinRate,
      mode: 'hybrid_bayesian',
      trainedAt: new Date().toISOString(),
    };
  }

  const means = new Array(d).fill(0);
  const stds = new Array(d).fill(0);
  for (const s of samples) {
    for (let j = 0; j < d; j++) means[j] += s.vector[j];
  }
  for (let j = 0; j < d; j++) means[j] /= n;

  for (const s of samples) {
    for (let j = 0; j < d; j++) {
      const diff = s.vector[j] - means[j];
      stds[j] += diff * diff;
    }
  }
  for (let j = 0; j < d; j++) {
    stds[j] = Math.sqrt(stds[j] / n);
    if (stds[j] < 1e-4) stds[j] = 1;
  }

  const X = samples.map((s) => s.vector.map((v, j) => (v - means[j]) / stds[j]));
  const y = samples.map((s) => s.label);

  const learnedW = new Array(d).fill(0);
  let learnedB = priorBias;
  const lr = 0.25;
  const l2 = 0.08;
  const epochs = 260;

  for (let ep = 0; ep < epochs; ep++) {
    const gradW = new Array(d).fill(0);
    let gradB = 0;
    for (let i = 0; i < n; i++) {
      let z = learnedB;
      for (let j = 0; j < d; j++) z += learnedW[j] * X[i][j];
      const err = sigmoid(z) - y[i];
      gradB += err;
      for (let j = 0; j < d; j++) gradW[j] += err * X[i][j];
    }
    learnedB -= lr * (gradB / n);
    for (let j = 0; j < d; j++) {
      learnedW[j] -= lr * (gradW[j] / n + l2 * learnedW[j]);
    }
  }

  const alpha = clamp(n / 60, 0.35, 0.85);
  const weights = learnedW.map((w, j) => alpha * w + (1 - alpha) * (PRIOR_WEIGHTS[j] * 0.75));

  return {
    weights,
    bias: learnedB,
    means,
    stds,
    trainedSamples: n,
    wonSamples: wonCount,
    lostSamples: lostCount,
    globalWinRate,
    mode: 'logistic_regression',
    trainedAt: new Date().toISOString(),
  };
}

function buildFactorNarrative(key, raw, impactPct) {
  const sign = impactPct >= 0 ? `+${impactPct}%` : `${impactPct}%`;
  switch (key) {
    case 'hasLinkedEvent':
      return raw.hasLinkedEvent
        ? { label: 'Cotización / reserva vinculada en calendario', impact: sign, detail: 'Los prospectos vinculados convierten significativamente más.' }
        : { label: 'Sin reserva o cotización vinculada aún', impact: sign, detail: 'Aún no hay reserva formal en el calendario para bloquear espacio.' };
    case 'stageProgress':
      return impactPct >= 0
        ? { label: 'Buen avance en el flujo comercial', impact: sign, detail: 'El prospecto ya muestra señales activas de negociación.' }
        : { label: 'Etapa inicial (pendiente de calificar)', impact: sign, detail: 'Necesita calificación y propuesta rápida para avanzar.' };
    case 'responseSpeedScore':
      if (raw.firstResponseHours !== null && raw.firstResponseHours <= 12) {
        return { label: `Primera respuesta rápida (${Math.round(raw.firstResponseHours * 10) / 10}h)`, impact: sign, detail: 'Responder en las primeras horas eleva la intención de compra.' };
      }
      return { label: raw.firstResponseHours === null ? 'Sin primer contacto registrado' : `Primera respuesta lenta (${Math.round(raw.firstResponseHours)}h)`, impact: sign, detail: 'La demora inicial enfría al cliente y abre puerta a competencia.' };
    case 'followUpFreshness':
      if (raw.daysSinceFollowUp !== null && raw.daysSinceFollowUp <= 4) {
        return { label: `Seguimiento reciente (${Math.max(0, Math.round(raw.daysSinceFollowUp))} d)`, impact: sign, detail: 'Conversación activa y fresca con el cliente.' };
      }
      return {
        label: raw.daysSinceFollowUp !== null
          ? `${Math.round(raw.daysSinceFollowUp)} días sin seguimiento`
          : `Asignado hace ${Math.round(raw.daysSinceAssigned)} días sin contacto`,
        impact: sign,
        detail: 'Riesgo alto de enfriamiento si no se retoma hoy mismo.',
      };
    case 'leadTimeScore':
      if (raw.daysToEvent === null) return { label: 'Fecha tentativa sin definir', impact: sign, detail: 'Definir fecha ayuda a generar urgencia real de disponibilidad.' };
      if (raw.daysToEvent < 0) return { label: 'Fecha del evento ya vencida', impact: sign, detail: 'Requiere confirmar si el cliente reprogramó nueva fecha.' };
      if (raw.daysToEvent <= 7) return { label: `Evento muy próximo (en ${raw.daysToEvent} días)`, impact: sign, detail: 'Ventana crítica: requiere cierre exprés o pre-reserva inmediata.' };
      return { label: `Horizonte saludable (${raw.daysToEvent} días al evento)`, impact: sign, detail: 'Tiempo ideal para propuesta, visita técnica y cierre.' };
    case 'paxScore':
      return { label: raw.paxNum > 0 ? `Volumen de ${raw.paxNum} PAX` : 'Cantidad de PAX sin confirmar', impact: sign, detail: raw.paxNum >= 80 ? 'Evento de alto valor que amerita atención prioritaria.' : 'Confirmar aforo exacto permite ajustar el paquete ideal.' };
    case 'isRecurrentClient':
      return { label: 'Cliente con historial previo en el hotel', impact: sign, detail: 'Ya conoce el servicio; apóyate en su experiencia anterior.' };
    case 'salonWinRateDelta':
      return { label: `Demanda histórica del salón (${Math.round(raw.salonRate * 100)}% cierre)`, impact: sign, detail: raw.salones.length ? `Salón solicitado: ${raw.salones.join(', ')}.` : 'Basado en promedio histórico del hotel.' };
    case 'sellerWinRateDelta':
      return { label: `Historial del asesor asignado (${Math.round(raw.sellerRate * 100)}% cierre)`, impact: sign, detail: 'Efectividad promedio observada en eventos anteriores.' };
    case 'infoCompleteness':
      return raw.completenessPoints >= 0.7
        ? { label: 'Ficha comercial completa', impact: sign, detail: 'Cuenta con contacto, detalles y requerimientos claros.' }
        : { label: 'Datos incompletos del prospecto', impact: sign, detail: 'Faltan datos clave (correo, PAX o servicios) para cotizar a medida.' };
    default:
      return { label: key, impact: sign, detail: '' };
  }
}

function buildActionPlanAndDraft(lead, raw, winProbability, { quoteSummary, reminderSummary, detectedSignals, similarBenchmark }) {
  const clientFirst = String(lead.nombreCliente || 'estimado cliente').trim();
  const salonText = raw.salones.length > 0 ? raw.salones.join(' / ') : 'nuestros salones';
  const fechaText = lead.fechaEvento ? ` para el ${lead.fechaEvento}` : '';
  const paxText = raw.paxNum > 0 ? ` (${raw.paxNum} personas)` : '';
  const hasPriceObjection = detectedSignals.some((s) => s.key === 'precio_descuento');
  const hasApprovalObjection = detectedSignals.some((s) => s.key === 'aprobacion');
  const hasVisitIntent = detectedSignals.some((s) => s.key === 'visita_degustacion');
  const hasCompObjection = detectedSignals.some((s) => s.key === 'competencia');
  const hasHospedajeIntent = detectedSignals.some((s) => s.key === 'hospedaje');

  const actionPlan = [];

  if (lead.estado === 'ganada') {
    actionPlan.push(
      {
        step: 1,
        title: 'Confirmar anticipos y calendario de pagos',
        timeframe: 'Esta semana',
        channel: 'Reserva CRM',
        detail: quoteSummary?.hasAdvances
          ? `Ya registra anticipos por ${formatAmount(quoteSummary.advancesTotal, 'GTQ')}. Verifica el saldo pendiente antes del montaje.`
          : 'La reserva figura confirmada; verifica que el anticipo y el comprobante estén registrados.',
        ctaType: lead.eventoId ? 'open_reservation' : null,
      },
      {
        step: 2,
        title: 'Proponer upselling de alto margen antes del informe final',
        timeframe: '7–15 días antes',
        channel: raw.hasPhone ? 'WhatsApp' : 'Correo',
        detail: 'Ofrece complementos: estación de coffee break adicional, audiovisual, decoración o bloque de habitaciones para invitados.',
        ctaType: raw.hasPhone ? 'whatsapp' : null,
      },
      {
        step: 3,
        title: 'Asegurar logística y encuesta de satisfacción post-evento',
        timeframe: 'Previo y post-evento',
        channel: 'Informes + Checklist',
        detail: 'Revisa que el informe de montaje esté completo y prepara el enlace de evaluación para impulsar recurrencia.',
        ctaType: null,
      }
    );
  } else if (lead.estado === 'perdida') {
    actionPlan.push(
      {
        step: 1,
        title: 'Enviar mensaje breve de sondeo sin presión',
        timeframe: 'Hoy',
        channel: raw.hasPhone ? 'WhatsApp' : 'Correo',
        detail: 'Consulta amablemente si el evento cambió de fecha o si buscan otra alternativa para reactivar la oportunidad.',
        ctaType: raw.hasPhone ? 'whatsapp' : null,
      },
      {
        step: 2,
        title: 'Ofrecer alternativa flexible de salón o paquete ajustado',
        timeframe: 'En 48 horas',
        channel: 'Propuesta CRM',
        detail: similarBenchmark?.avgTicketFormatted
          ? `Eventos similares ganados cerraron alrededor de ${similarBenchmark.avgTicketFormatted}; propón un paquete modular.`
          : 'Sugiere una fecha o salón alternativo con menú por persona ajustado a su presupuesto.',
        ctaType: 'create_quote',
      },
      {
        step: 3,
        title: 'Documentar motivo real en notas del prospecto',
        timeframe: 'Al recibir respuesta',
        channel: 'CRM interno',
        detail: 'Anota el motivo (precio, fecha, disponibilidad) para afinar futuras estrategias comerciales.',
        ctaType: null,
      }
    );
  } else {
    // ── PASO 1: Acción inmediata más determinante ──
    if (reminderSummary?.overdueCount > 0) {
      actionPlan.push({
        step: 1,
        title: `Atender ${reminderSummary.overdueCount} recordatorio(s) vencido(s) hoy`,
        timeframe: 'Hoy (urgente)',
        channel: raw.hasPhone ? 'Llamada + WhatsApp' : 'Correo',
        detail: reminderSummary.lastNote
          ? `Tienes seguimiento pendiente con nota: "${reminderSummary.lastNote.slice(0, 120)}". Retómalo de inmediato.`
          : `Recordatorio vencido desde ${reminderSummary.nextDate || 'fecha anterior'}. Contacta hoy para no perder el hilo.`,
        ctaType: raw.hasPhone ? 'whatsapp' : (lead.eventoId ? 'open_reservation' : null),
      });
    } else if (!lead.vendedorId) {
      actionPlan.push({
        step: 1,
        title: 'Asignar responsable comercial y contactar en menos de 2h',
        timeframe: 'Inmediato',
        channel: 'CRM interno',
        detail: 'El prospecto no tiene vendedor asignado. La velocidad del primer contacto es uno de los factores más fuertes de cierre.',
        ctaType: null,
      });
    } else if (!raw.hasLinkedEvent) {
      actionPlan.push({
        step: 1,
        title: 'Crear y vincular cotización formal en el calendario',
        timeframe: 'Hoy',
        channel: 'Cotizador CRM',
        detail: similarBenchmark?.avgTicketFormatted
          ? `Los eventos vinculados tienen mucha mayor tasa de cierre. Referencia de eventos similares ganados: ${similarBenchmark.avgTicketFormatted}.`
          : 'Genera la cotización vinculada con 2 opciones de menú/montaje para bloquear fecha tentativa y formalizar el trato.',
        ctaType: 'create_quote',
      });
    } else if (raw.daysSinceFollowUp === null || raw.daysSinceFollowUp >= 4) {
      actionPlan.push({
        step: 1,
        title: 'Retomar contacto inmediato para evitar enfriamiento',
        timeframe: 'Hoy (< 2 horas)',
        channel: raw.hasPhone ? 'Llamada + WhatsApp' : 'Correo',
        detail: raw.daysSinceFollowUp !== null
          ? `Lleva ${Math.round(raw.daysSinceFollowUp)} días sin seguimiento. Envía un mensaje con pregunta directa de cierre.`
          : `Asignado hace ${Math.round(raw.daysSinceAssigned)} día(s) sin primer contacto registrado. Inicia conversación hoy.`,
        ctaType: raw.hasPhone ? 'whatsapp' : 'open_reservation',
      });
    } else if (quoteSummary?.total > 0 && !quoteSummary.hasAdvances) {
      actionPlan.push({
        step: 1,
        title: `Solicitar anticipo para confirmar cotización (${quoteSummary.formattedTotal})`,
        timeframe: raw.daysToEvent !== null && raw.daysToEvent <= 14 ? 'Hoy (prioridad alta)' : 'Hoy',
        channel: raw.hasPhone ? 'WhatsApp + Llamada' : 'Correo',
        detail: 'La cotización ya está creada pero aún sin anticipo. Facilita datos bancarios y ofrece garantía de disponibilidad al confirmar.',
        ctaType: 'open_reservation',
      });
    } else {
      actionPlan.push({
        step: 1,
        title: winProbability >= 65 ? 'Solicitar confirmación final y bloqueo de salón' : 'Realizar llamada de diagnóstico y ajuste de propuesta',
        timeframe: 'Hoy',
        channel: raw.hasPhone ? 'Llamada + WhatsApp' : 'Correo',
        detail: winProbability >= 65
          ? 'La probabilidad es alta: reduce fricción confirmando horario, menú y paso exacto de confirmación.'
          : 'Valida qué falta para decidir (presupuesto, fecha o menú) y ofrece un ajuste concreto en la misma llamada.',
        ctaType: raw.hasPhone ? 'whatsapp' : 'open_reservation',
      });
    }

    // ── PASO 2: Táctica según objeciones/notas/tamaño/benchmark ──
    if (hasPriceObjection) {
      actionPlan.push({
        step: 2,
        title: 'Resolver objeción de presupuesto con propuesta en 2 niveles',
        timeframe: 'Mañana',
        channel: 'Cotización PDF',
        detail: similarBenchmark?.avgTicketFormatted
          ? `Se detectaron menciones de precio en notas. Ofrece una opción Esencial y otra Premium (eventos similares cerraron en ~${similarBenchmark.avgTicketFormatted}) antes de ceder descuento directo.`
          : 'Se detectaron menciones de presupuesto en notas. Ofrece dos configuraciones claras (Esencial vs Completo) para proteger margen y darle elección al cliente.',
        ctaType: lead.eventoId ? 'open_reservation' : 'create_quote',
      });
    } else if (hasApprovalObjection) {
      actionPlan.push({
        step: 2,
        title: 'Enviar resumen ejecutivo de 1 página para decisores',
        timeframe: 'Mañana',
        channel: raw.hasEmail ? 'Correo + WhatsApp' : 'WhatsApp',
        detail: 'Las notas indican que requiere aprobación de terceros/comité. Facilita un resumen claro con beneficios, totales y vigencia para que lo aprueben sin fricción.',
        ctaType: lead.eventoId ? 'open_reservation' : null,
      });
    } else if (hasVisitIntent || hasCompObjection || raw.paxNum >= 80) {
      actionPlan.push({
        step: 2,
        title: `Agendar visita guiada a ${salonText} o prueba de montaje`,
        timeframe: 'En 24–48 horas',
        channel: 'Presencial / Videollamada',
        detail: hasCompObjection
          ? 'El cliente está comparando opciones. Invitarlo a ver el espacio y las vistas al lago en persona marca la diferencia decisiva.'
          : `Para ${raw.paxNum > 0 ? `${raw.paxNum} PAX` : 'este perfil de evento'}, mostrar el montaje real en ${salonText} acelera la firma y genera confianza.`,
        ctaType: raw.hasPhone ? 'whatsapp' : null,
      });
    } else if (hasHospedajeIntent) {
      actionPlan.push({
        step: 2,
        title: 'Armar combo Salón + tarifa preferencial de habitaciones',
        timeframe: 'En 24–48 horas',
        channel: 'Cotización CRM',
        detail: 'Se detectó interés en hospedaje. Integrar un bloque de habitaciones con tarifa especial incentiva cerrar todo el evento en el hotel.',
        ctaType: lead.eventoId ? 'open_reservation' : 'create_quote',
      });
    } else {
      actionPlan.push({
        step: 2,
        title: 'Diferenciar oferta y confirmar detalles clave del evento',
        timeframe: 'En 24–48 horas',
        channel: raw.hasPhone ? 'WhatsApp' : 'Correo',
        detail: raw.paxNum > 0
          ? `Confirma menú, horario exacto y montaje para ${raw.paxNum} personas en ${salonText}; destaca flexibilidad y atención personalizada.`
          : 'Confirma cantidad estimada de PAX, tipo de menú y horario para emitir una cotización cerrada y precisa.',
        ctaType: lead.eventoId ? 'open_reservation' : 'create_quote',
      });
    }

    // ── PASO 3: Cierre y cadencia de seguimiento ──
    if (raw.daysToEvent !== null && raw.daysToEvent >= 0 && raw.daysToEvent <= 15) {
      actionPlan.push({
        step: 3,
        title: `Fijar fecha límite de bloqueo temporal (${raw.daysToEvent}d al evento)`,
        timeframe: 'En 48 horas',
        channel: 'Llamada + Recordatorio CRM',
        detail: `Por la cercanía del ${lead.fechaEvento}, acuerda una vigencia de 48h para sostener ${salonText} y programa recordatorio automático de cierre.`,
        ctaType: lead.eventoId ? 'open_reservation' : null,
      });
    } else {
      actionPlan.push({
        step: 3,
        title: 'Programar recordatorio de cierre con pregunta concreta',
        timeframe: 'En 72 horas',
        channel: 'Recordatorio CRM + WhatsApp',
        detail: raw.isRecurrentClient
          ? 'Aprovecha que es cliente recurrente: ofrece trato preferencial y fija una llamada breve para confirmar fecha y anticipo.'
          : 'Agenda un recordatorio en el CRM a 3 días cerrando siempre con pregunta cerrada ("¿Confirmamos para el viernes o ajustamos algún ítem?").',
        ctaType: lead.eventoId ? 'open_reservation' : null,
      });
    }
  }

  const nextBestAction = {
    title: actionPlan[0].title,
    reason: actionPlan[0].detail,
    channel: actionPlan[0].channel,
    timeframe: actionPlan[0].timeframe,
    ctaType: actionPlan[0].ctaType || null,
  };

  const tactics = actionPlan.map((s) => `${s.title}: ${s.detail}`);

  let whatsappDraft;
  if (lead.estado === 'perdida') {
    whatsappDraft = `Hola ${clientFirst}, te saluda el equipo de Eventos de Hotel Jardines del Lago. Quedamos a la orden por si tu evento${fechaText} cambió de fecha o si deseas que ajustemos una propuesta a tu medida. ¡Será un gusto apoyarte!`;
  } else if (hasPriceObjection) {
    whatsappDraft = `Hola ${clientFirst}, te saluda el equipo de Eventos de Hotel Jardines del Lago. Pensando en ajustarnos a lo que buscas${fechaText}${paxText} en ${salonText}, preparamos dos opciones de paquete con distintos alcances para que elijas la ideal. ¿Te las comparto ahora?`;
  } else if (hasVisitIntent) {
    whatsappDraft = `Hola ${clientFirst}, gusto en saludarte de Hotel Jardines del Lago. Será un placer recibirte para conocer ${salonText} y revisar juntos los detalles de tu evento${fechaText}${paxText}. ¿Qué día y hora de esta semana te queda mejor para tu visita?`;
  } else if (!raw.hasLinkedEvent) {
    whatsappDraft = `Hola ${clientFirst}, te saluda el equipo de Eventos de Hotel Jardines del Lago. Estamos dando seguimiento a tu solicitud${fechaText}${paxText} en ${salonText}. ¿Te gustaría que te enviemos hoy mismo dos opciones de cotización adaptadas a lo que necesitas?`;
  } else if (quoteSummary?.total > 0 && !quoteSummary.hasAdvances) {
    whatsappDraft = `Hola ${clientFirst}, gusto en saludarte de Hotel Jardines del Lago. Te confirmo que tenemos lista tu cotización (${quoteSummary.formattedTotal}) para tu evento${fechaText}${paxText} en ${salonText}. ¿Deseas que avancemos con el anticipo para dejarte asegurado el espacio o ajustamos algún detalle?`;
  } else {
    whatsappDraft = `Hola ${clientFirst}, te saluda el equipo de Eventos de Hotel Jardines del Lago. ¿Tuviste oportunidad de revisar la propuesta para tu evento${fechaText}${paxText} en ${salonText}? Con gusto podemos ajustar menú, horario o agendar una breve llamada para resolver cualquier duda.`;
  }

  return { nextBestAction, actionPlan, tactics, whatsappDraft };
}

export function scoreLeadWithModel(lead, model, histStats, nowMs = Date.now(), extraContext = {}) {
  const { vector, raw } = extractLeadFeatures(lead, histStats, nowMs);
  const d = FEATURE_KEYS.length;

  let z = model.bias;
  const contributions = [];
  for (let j = 0; j < d; j++) {
    const stdVal = (vector[j] - model.means[j]) / model.stds[j];
    const contrib = model.weights[j] * stdVal;
    z += contrib;
    contributions.push({ key: FEATURE_KEYS[j], contrib });
  }

  const rawProb = sigmoid(z);
  let winProbability = Math.round(clamp(rawProb * 100, 4, 96));
  if (lead.estado === 'ganada') winProbability = 100;
  if (lead.estado === 'perdida') winProbability = 0;

  const priority =
    lead.estado === 'ganada' || lead.estado === 'perdida'
      ? 'cerrada'
      : winProbability >= 65
        ? 'alta'
        : winProbability >= 40
          ? 'media'
          : 'riesgo';

  const quoteSummary = extraContext.quoteSummary || null;
  const reminderSummary = extraContext.reminderSummary || { pendingCount: 0, overdueCount: 0, nextDate: null, lastNote: null };
  const detectedSignals = detectCommercialSignals(lead, extraContext);
  const similarBenchmark = extraContext.similarBenchmark || findSimilarWonEvents(lead, extraContext.closedEvents || []);

  let urgencyScore = winProbability;
  if (lead.estado !== 'ganada' && lead.estado !== 'perdida') {
    const staleBoost = raw.daysSinceFollowUp !== null ? Math.min(20, raw.daysSinceFollowUp * 2.5) : Math.min(18, raw.daysSinceAssigned * 3);
    const dateBoost = raw.daysToEvent !== null && raw.daysToEvent >= 0 && raw.daysToEvent <= 14 ? 18 : 0;
    const overdueBoost = reminderSummary.overdueCount > 0 ? 14 : 0;
    urgencyScore = Math.round(clamp(winProbability * 0.6 + staleBoost + dateBoost + overdueBoost, 1, 100));
  } else {
    urgencyScore = 0;
  }

  const positiveFactors = contributions
    .filter((c) => c.contrib > 0.06)
    .sort((a, b) => b.contrib - a.contrib)
    .slice(0, 3)
    .map((c) => buildFactorNarrative(c.key, raw, Math.max(1, Math.round(c.contrib * 12))));

  const riskFactors = contributions
    .filter((c) => c.contrib < -0.06)
    .sort((a, b) => a.contrib - b.contrib)
    .slice(0, 3)
    .map((c) => buildFactorNarrative(c.key, raw, Math.min(-1, Math.round(c.contrib * 12))));

  const { nextBestAction, actionPlan, tactics, whatsappDraft } = buildActionPlanAndDraft(
    lead,
    raw,
    winProbability,
    { quoteSummary, reminderSummary, detectedSignals, similarBenchmark }
  );

  return {
    leadId: lead.id,
    nombreCliente: lead.nombreCliente,
    estado: lead.estado,
    deepAnalyzed: Boolean(extraContext.deepAnalyzed),
    winProbability,
    priority,
    urgencyScore,
    positiveFactors,
    riskFactors,
    detectedSignals,
    quoteSummary,
    reminderSummary,
    similarBenchmark,
    nextBestAction,
    actionPlan,
    tactics,
    whatsappDraft,
    metrics: {
      daysToEvent: raw.daysToEvent,
      daysSinceFollowUp: raw.daysSinceFollowUp !== null ? Math.round(raw.daysSinceFollowUp) : null,
      daysSinceAssigned: Math.round(raw.daysSinceAssigned),
      salonWinRatePct: Math.round(raw.salonRate * 100),
      sellerWinRatePct: Math.round(raw.sellerRate * 100),
      isRecurrentClient: raw.isRecurrentClient,
    },
    modelMeta: {
      trainedSamples: model.trainedSamples,
      wonSamples: model.wonSamples,
      lostSamples: model.lostSamples,
      globalWinRatePct: Math.round(model.globalWinRate * 100),
      mode: model.mode,
      trainedAt: model.trainedAt,
    },
  };
}

async function fetchLeadDeepContext(lead, nowMs = Date.now()) {
  if (!lead?.eventoId) {
    return {
      quoteSummary: null,
      reminderSummary: { pendingCount: 0, overdueCount: 0, nextDate: null, lastNote: null },
      reminderNotes: [],
      historyNotes: [],
    };
  }

  const rawId = String(lead.eventoId).trim();
  const baseId = stripSlotSuffix(rawId);

  const [evRes, remRes, histRes, advRes] = await Promise.all([
    pool.query(
      `SELECT id, estado, cotizacion_json FROM eventos
        WHERE id = ? OR id = ? OR id_grupo = ?
        ORDER BY (id = ?) DESC LIMIT 5`,
      [rawId, baseId, baseId, rawId]
    ).catch(() => [[]]),
    pool.query(
      `SELECT DATE_FORMAT(fecha_recordatorio, '%Y-%m-%d') AS fecha_recordatorio, medio, notas, finalizado
         FROM recordatorios_evento
        WHERE clave_evento = ? OR clave_evento = ? OR clave_evento LIKE CONCAT(?, '_%')
        ORDER BY fecha_recordatorio ASC LIMIT 20`,
      [rawId, baseId, baseId]
    ).catch(() => [[]]),
    pool.query(
      `SELECT cambio_texto FROM historial_evento
        WHERE clave_evento = ? OR clave_evento = ? OR clave_evento LIKE CONCAT(?, '_%')
        ORDER BY id DESC LIMIT 10`,
      [rawId, baseId, baseId]
    ).catch(() => [[]]),
    pool.query(
      `SELECT COALESCE(SUM(monto), 0) AS total_anticipos
         FROM anticipos_evento
        WHERE id_evento = ? OR id_evento = ? OR id_evento LIKE CONCAT(?, '_%')`,
      [rawId, baseId, baseId]
    ).catch(() => [[]]),
  ]);

  const evRows = Array.isArray(evRes[0]) ? evRes[0] : [];
  const remRows = Array.isArray(remRes[0]) ? remRes[0] : [];
  const histRows = Array.isArray(histRes[0]) ? histRes[0] : [];
  const advRows = Array.isArray(advRes[0]) ? advRes[0] : [];

  let quoteSummary = null;
  let bestQuote = null;
  let linkedStatus = lead._linkedEstatus || null;
  for (const r of evRows) {
    if (!linkedStatus && r.estado) linkedStatus = r.estado;
    const parsed = safeParseJson(r.cotizacion_json);
    if (parsed && (Number(parsed.total || 0) > 0 || (Array.isArray(parsed.items) && parsed.items.length > 0))) {
      bestQuote = parsed;
      break;
    }
    if (!bestQuote && parsed) bestQuote = parsed;
  }

  const advancesTableTotal = Number(advRows[0]?.total_anticipos || 0);
  const advancesQuoteTotal = Array.isArray(bestQuote?.advances)
    ? bestQuote.advances.reduce((sum, a) => sum + Number(a?.amount || 0), 0)
    : 0;
  const advancesTotal = Math.max(advancesTableTotal, advancesQuoteTotal);

  if (bestQuote) {
    const qMeta = extractQuoteTotalGtq(bestQuote);
    quoteSummary = {
      total: qMeta.total,
      totalGtq: qMeta.totalGtq,
      currency: qMeta.currency,
      formattedTotal: qMeta.total > 0 ? formatAmount(qMeta.total, qMeta.currency) : null,
      itemsCount: qMeta.itemsCount,
      discount: qMeta.discount,
      advancesTotal,
      hasAdvances: advancesTotal > 0,
      linkedStatus,
    };
  }

  const todayIso = new Date(nowMs).toISOString().slice(0, 10);
  let pendingCount = 0;
  let overdueCount = 0;
  let nextDate = null;
  let lastNote = null;
  const reminderNotes = [];

  for (const r of remRows) {
    if (r.notas) reminderNotes.push(String(r.notas));
    const done = Number(r.finalizado) === 1;
    if (!done) {
      pendingCount += 1;
      const f = r.fecha_recordatorio ? String(r.fecha_recordatorio).slice(0, 10) : null;
      if (f && f < todayIso) overdueCount += 1;
      if (f && (!nextDate || f < nextDate)) nextDate = f;
      if (r.notas) lastNote = String(r.notas);
    }
  }

  const historyNotes = histRows.map((h) => String(h.cambio_texto || '')).filter(Boolean);

  return {
    quoteSummary,
    reminderSummary: { pendingCount, overdueCount, nextDate, lastNote },
    reminderNotes,
    historyNotes,
  };
}

async function loadDatasetAndTrainModel(forceRetrain = false) {
  const [pvRows] = await pool.query(
    `SELECT pv.*,
            u.nombre AS vendedor_nombre,
            uc.nombre AS creado_por_nombre,
            COALESCE(e_direct.estado, ev.Estatuscotizacion) AS linked_estatus,
            COALESCE(e_direct.fecha_evento, ev.FechaEvento) AS linked_fecha,
            COALESCE(e_direct.id_usuario, u_legacy.id) AS linked_usuario_id,
            COALESCE(u_direct.nombre, ev.Vendedor) AS atendido_por_nombre,
            e_direct.creado_en AS linked_creado_en,
            e_direct.actualizado_en AS linked_actualizado_en,
            (
              SELECT MAX(re.creado_en_fila)
                FROM recordatorios_evento re
               WHERE re.clave_evento = pv.evento_id
                  OR re.clave_evento = SUBSTRING_INDEX(pv.evento_id, '_s', 1)
                  OR SUBSTRING_INDEX(re.clave_evento, '_s', 1) = pv.evento_id
            ) AS linked_recordatorio_en,
            (
              SELECT MAX(ce.cotizado_en_iso)
                FROM cotizaciones_evento ce
               WHERE ce.id_evento = pv.evento_id
                  OR ce.id_evento = SUBSTRING_INDEX(pv.evento_id, '_s', 1)
                  OR SUBSTRING_INDEX(ce.id_evento, '_s', 1) = pv.evento_id
            ) AS linked_cotizacion_en
       FROM posibles_ventas pv
       LEFT JOIN usuarios u ON u.id = pv.vendedor_id
       LEFT JOIN usuarios uc ON uc.id = pv.creado_por_id
       LEFT JOIN eventos e_direct
         ON e_direct.id = pv.evento_id
         OR (
           e_direct.id = SUBSTRING_INDEX(pv.evento_id, '_s', 1)
           AND NOT EXISTS (SELECT 1 FROM eventos e_sub WHERE e_sub.id = pv.evento_id)
         )
       LEFT JOIN usuarios u_direct ON u_direct.id = e_direct.id_usuario
       LEFT JOIN tbl_seguimientocotizaciones ev
         ON ev.Idocupacion = pv.evento_id
         OR (
           ev.Idocupacion = SUBSTRING_INDEX(pv.evento_id, '_s', 1)
           AND NOT EXISTS (SELECT 1 FROM tbl_seguimientocotizaciones ev_sub WHERE ev_sub.Idocupacion = pv.evento_id)
         )
       LEFT JOIN usuarios u_legacy ON TRIM(u_legacy.nombre) = TRIM(ev.Vendedor)
      WHERE pv.deleted_at IS NULL`
  );

  const leads = pvRows.map((r) => {
    const built = buildLead(r);
    built._linkedEstatus = r.linked_estatus || null;
    built.estado = computeEstado(
      { fecha_evento: r.fecha_evento, evento_id: r.evento_id },
      r.linked_estatus === null
        ? null
        : { linked_estatus: r.linked_estatus, linked_fecha: r.linked_fecha }
    );
    return built;
  });

  const now = Date.now();
  if (!forceRetrain && cachedModel && (now - cachedModelAt) < MODEL_CACHE_TTL_MS) {
    return {
      leads,
      model: cachedModel.model,
      histStats: cachedModel.histStats,
      closedEvents: cachedModel.closedEvents,
    };
  }

  let closedEvents = [];
  try {
    const [evRows] = await pool.query(
      `SELECT nombre, nombre_salon, id_usuario, estado, pax, fecha_evento, creado_en, cotizacion_json
         FROM eventos
        WHERE estado IN ('Confirmado', 'Perdido', 'Cancelado')
        ORDER BY fecha_evento DESC
        LIMIT 1500`
    );
    closedEvents = Array.isArray(evRows) ? evRows : [];
  } catch {
    closedEvents = [];
  }

  const histStats = buildHistoricalStats(leads, closedEvents);
  const trainingSamples = [];
  for (const lead of leads) {
    if (lead.estado !== 'ganada' && lead.estado !== 'perdida') continue;
    const { vector } = extractLeadFeatures(lead, histStats, now);
    trainingSamples.push({ vector, label: lead.estado === 'ganada' ? 1 : 0 });
  }

  const model = trainLogisticRegression(trainingSamples, histStats.globalWinRate);
  cachedModel = { model, histStats, closedEvents };
  cachedModelAt = now;

  return { leads, model, histStats, closedEvents };
}

export async function analyzeLeadById(leadId, user, { forceRetrain = false } = {}) {
  assertCanAnalyzeLeads(user);
  const { leads, model, histStats, closedEvents } = await loadDatasetAndTrainModel(forceRetrain);
  const target = leads.find((l) => String(l.id) === String(leadId));
  if (!target) {
    const err = new Error('Evento asignado no encontrado');
    err.status = 404;
    throw err;
  }

  const now = Date.now();
  const deepContext = await fetchLeadDeepContext(target, now);
  return scoreLeadWithModel(target, model, histStats, now, {
    ...deepContext,
    closedEvents,
    deepAnalyzed: true,
  });
}

export async function analyzeLeadsBatch(leadIds = [], user, { forceRetrain = false } = {}) {
  assertCanAnalyzeLeads(user);
  const { leads, model, histStats, closedEvents } = await loadDatasetAndTrainModel(forceRetrain);

  const idSet = Array.isArray(leadIds) && leadIds.length > 0
    ? new Set(leadIds.map((id) => String(id)))
    : null;

  const targets = idSet
    ? leads.filter((l) => idSet.has(String(l.id)))
    : leads.filter((l) => l.estado !== 'ganada' && l.estado !== 'perdida');

  const now = Date.now();
  const results = targets
    .slice(0, 150)
    .map((lead) => scoreLeadWithModel(lead, model, histStats, now, { closedEvents, deepAnalyzed: false }))
    .sort((a, b) => b.urgencyScore - a.urgencyScore || b.winProbability - a.winProbability);

  return {
    count: results.length,
    modelMeta: {
      trainedSamples: model.trainedSamples,
      wonSamples: model.wonSamples,
      lostSamples: model.lostSamples,
      globalWinRatePct: Math.round(model.globalWinRate * 100),
      mode: model.mode,
      trainedAt: model.trainedAt,
    },
    results,
  };
}
