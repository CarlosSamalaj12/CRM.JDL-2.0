import {
  loadState,
  patchCachedEventGroup,
  patchCachedEventStatus,
  patchCachedEventQuote
} from './stateService';
import api from './api';

export const EVENT_STATUS = {
  PRE_RESERVA: 'Pre reserva',
  RESERVA_SIN_COTIZACION: 'Reserva sin Cotizacion',
  PRIMERA_COTIZACION: '1er Cotizacion',
  SEGUIMIENTO: 'Seguimiento',
  LISTA_ESPERA: 'Lista de Espera',
  CONFIRMADO: 'Confirmado',
  CANCELADO: 'Cancelado',
  MANTENIMIENTO: 'Mantenimiento',
  PERDIDO: 'Perdido',
  REALIZADO: 'Realizado',
};

const pad2 = (value) => String(value).padStart(2, '0');

function uid(prefix = 'evt') {
  return `${prefix}_${Math.random().toString(16).slice(2, 10)}`;
}

function normalizeDateRange(start, end) {
  const a = String(start || '').trim();
  const b = String(end || a).trim();
  if (!a && !b) return [];
  const min = a && b && a > b ? b : (a || b);
  const max = a && b && a > b ? a : (b || a);
  const startDate = new Date(`${min}T12:00:00`);
  const endDate = new Date(`${max}T12:00:00`);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return [min].filter(Boolean);
  const out = [];
  for (const d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
    out.push(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`);
  }
  return out;
}

function stripHeavyFields(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const rest = { ...obj };
  delete rest.quote;
  delete rest._allExpanded;
  delete rest.slots;
  return rest;
}

function expandEventSlots(eventData, existingEvent = null, { includeQuote = false } = {}) {
  const slots = Array.isArray(eventData?.slots) ? eventData.slots : [];
  if (!slots.length) {
    const baseClean = includeQuote ? { ...eventData } : stripHeavyFields(eventData);
    return [baseClean];
  }

  const rawBaseId = String(eventData.groupId || existingEvent?.groupId || eventData.id || existingEvent?.id || uid('evt'));
  // Limpiar cualquier sufijo de expansión previo para evitar IDs anidados que exceden VARCHAR(30)
  const baseId = rawBaseId.replace(/_(s|slot)\d+.*$/, '');
  const groupId = baseId;
  const eventDateStart = String(eventData.date || eventData.eventDateStart || slots[0]?.dateStart || '').trim();
  const eventDateEnd = String(eventData.endDate || eventData.eventDateEnd || eventDateStart).trim();
  const totalPax = eventData.pax === null || eventData.pax === undefined || eventData.pax === ''
    ? slots.reduce((acc, slot) => acc + Math.max(0, Number(slot?.pax || slot?.slotPax || 0)), 0)
    : Number(eventData.pax);
  const salones = Array.from(new Set(slots.map((slot) => String(slot?.salon || '').trim()).filter(Boolean)));

  const principalSlot = slots.find((slot) => slot?.isPrincipal === true);
  const mainSalon = String(
    principalSlot?.salon
      || eventData?.mainSalon
      || existingEvent?.mainSalon
      || salones[0]
      || slots[0]?.salon
      || ''
  ).trim();
  const expanded = [];
  const cleanBase = stripHeavyFields(eventData);

  const makeExpandedId = (rootId, slotIdx, date, isFirst) => {
    if (isFirst) return rootId;
    const cleanDate = date.replace(/-/g, '');
    const rawId = `${rootId}_s${slotIdx + 1}_${cleanDate}`;
    return rawId.length <= 70 ? rawId : rawId.slice(0, 65) + '_' + Math.random().toString(16).slice(2, 6);
  };

  const isPrincipalPax = eventData.paxCompartido === 'principal' || eventData.paxCompartido === 2 || eventData.paxTipo === 'principal';
  const isSharedPax = !isPrincipalPax && (eventData.paxCompartido === true || eventData.paxCompartido === 1);
  slots.forEach((slot, slotIndex) => {
    const slotStart = slot.dateStart || eventDateStart;
    const slotEnd = slot.dateEnd || slot.dateStart || eventDateEnd || eventDateStart;
    const slotDates = normalizeDateRange(slotStart, slotEnd);
    slotDates.forEach((date, dateIndex) => {
      const isFirst = slotIndex === 0 && dateIndex === 0;
      const slotPaxVal = slot.pax === '' || slot.pax === null || slot.pax === undefined
        ? null
        : Math.max(0, Number(slot.pax || 0));
      expanded.push({
        ...cleanBase,
        ...(includeQuote && isFirst && eventData?.quote ? { quote: eventData.quote } : {}),
        id: makeExpandedId(baseId, slotIndex, date, isFirst),
        groupId,
        slotIndex,
        _isExpandedDay: true,
        salon: String(slot.salon || '').trim(),
        mainSalon,
        salones,
        date,
        eventDateStart: slotStart || date,
        eventDateEnd: slotEnd || date,
        endDate: slotEnd || date,
        startTime: slot.startTime || eventData.startTime,
        endTime: slot.endTime || eventData.endTime,
        status: slot.status || eventData.status || 'Reserva sin Cotizacion',
        isPrincipal: Boolean(slot.isPrincipal),
        pax: isSharedPax
          ? (Number.isFinite(totalPax) && totalPax > 0 ? totalPax : null)
          : (slotPaxVal ?? (Number.isFinite(totalPax) && totalPax > 0 ? totalPax : null)),
        slotPax: slotPaxVal,
        paxCompartido: isPrincipalPax ? 2 : (isSharedPax ? 1 : 0),
        paxTipo: isPrincipalPax ? 'principal' : (isSharedPax ? 'compartido' : 'no_compartido'),
      });
    });
  });

  return expanded;
}

export const eventService = {
  async getAll() {
    try {
      const state = await loadState({ cacheBust: true });
      return state?.events || [];
    } catch (err) {
      console.error('Error al obtener eventos de la base de datos:', err);
      return [];
    }
  },

  async getReservation(id) {
    const rawId = String(id || '').trim();
    if (!rawId) return null;
    const res = await api.get(`/api/events/${encodeURIComponent(rawId)}/reservation`);
    if (res?.expandedEvents && Array.isArray(res.expandedEvents)) {
      patchCachedEventGroup(rawId, res.expandedEvents, {
        groupId: res.groupId || res.baseId || rawId,
        mergeExistingQuote: false
      });
    }
    return res;
  },

  async getById(id) {
    try {
      const res = await this.getReservation(id);
      if (res?.event) return res.event;
      const state = await loadState();
      const events = state?.events || [];
      return events.find(e => String(e.id) === String(id)) || null;
    } catch (err) {
      console.error('Error al obtener evento por ID de la base de datos:', err);
      return null;
    }
  },

  async checkConflicts(slots, { excludeEventId = null, excludeGroupId = null } = {}) {
    return api.post('/api/events/check-conflicts', {
      slots: Array.isArray(slots) ? slots : [],
      excludeEventId,
      excludeGroupId
    });
  },

  async create(eventData) {
    const newEvent = {
      ...eventData,
      id: eventData.id || uid('evt'),
      createdAt: new Date().toISOString(),
    };

    try {
      // No clonar quote en todos los slots; si una reserva nueva trae quote, solo en el slot base
      const expandedEvents = expandEventSlots(newEvent, null, { includeQuote: Boolean(newEvent.quote) });
      const primaryPayload = {
        ...(expandedEvents[0] || stripHeavyFields(newEvent)),
        slots: undefined
      };

      const res = await api.post('/api/events', {
        event: primaryPayload,
        expandedEvents
      });

      const returnedExpanded = Array.isArray(res?.expandedEvents) && res.expandedEvents.length > 0
        ? res.expandedEvents
        : expandedEvents;
      const savedPrimary = res?.event || returnedExpanded[0] || primaryPayload;
      const savedWithAll = {
        ...savedPrimary,
        _allExpanded: returnedExpanded
      };

      patchCachedEventGroup(savedPrimary.id, returnedExpanded, {
        groupId: savedPrimary.groupId || savedPrimary.id,
        mergeExistingQuote: false
      });

      return savedWithAll;
    } catch (err) {
      console.error('Error guardando en el servidor:', err);
      throw err;
    }
  },

  async update(id, eventData) {
    try {
      const rawId = String(id || '').trim();
      const isQuoteOnly = !!eventData?.isQuoteOnly;
      const hasSlots = Array.isArray(eventData?.slots) && eventData.slots.length > 0;
      const baseId = rawId.replace(/_(s|slot)\d+.*$/, '');
      const groupId = String(eventData?.groupId || baseId || rawId);
      const updatedAt = new Date().toISOString();

      let expandedEvents;
      let savedEvent;

      if (hasSlots) {
        // Desacoplar cotización de los slots de reserva (la BD conserva cotizacion_json automáticamente)
        expandedEvents = expandEventSlots({
          ...eventData,
          id: rawId,
          groupId,
          updatedAt
        }, null, { includeQuote: false });
        savedEvent = {
          ...expandedEvents[0],
          _allExpanded: expandedEvents
        };
      } else {
        const cleanEvent = isQuoteOnly ? { ...eventData } : stripHeavyFields(eventData);
        savedEvent = {
          ...cleanEvent,
          id: rawId,
          groupId,
          updatedAt
        };
      }

      const res = await api.put(`/api/events/${encodeURIComponent(rawId)}`, {
        event: stripHeavyFields(savedEvent),
        ...(isQuoteOnly ? { quote: eventData?.quote } : {}),
        isQuoteOnly,
        expandedEvents: hasSlots ? expandedEvents : undefined,
        informeResolutions: eventData?.informeResolutions || savedEvent?.informeResolutions
      });

      const returnedExpanded = Array.isArray(res?.expandedEvents) && res.expandedEvents.length > 0
        ? res.expandedEvents
        : (hasSlots ? expandedEvents : [res?.event || savedEvent]);
      const savedPrimary = res?.event || returnedExpanded[0] || savedEvent;
      const savedWithAll = {
        ...savedPrimary,
        _allExpanded: returnedExpanded
      };

      if (isQuoteOnly && eventData?.quote) {
        patchCachedEventQuote(rawId, eventData.quote, eventData?.status || null, { groupId });
      } else {
        patchCachedEventGroup(rawId, returnedExpanded, {
          groupId,
          mergeExistingQuote: true
        });
      }

      return savedWithAll;
    } catch (err) {
      console.error('Error actualizando en el servidor:', err);
      throw err;
    }
  },

  async saveQuote(id, quoteData, status = null) {
    const rawId = String(id || '').trim();
    if (!rawId) throw new Error('ID de evento requerido para guardar cotización');

    // Blindaje de peso: nunca enviar advances (ni Base64), advanceLogs ni versiones anidadas en PUT /quote
    const sanitizeVersionEntry = (v) => {
      if (!v || typeof v !== 'object') return v;
      const clean = { ...v };
      delete clean.versions;
      delete clean.advances;
      delete clean.advanceLogs;
      delete clean.contractTemplates;
      delete clean.catalogServices;
      delete clean.menuMontajeVersions;
      return clean;
    };

    const cleanQuote = quoteData && typeof quoteData === 'object' ? { ...quoteData } : {};
    delete cleanQuote.advances;
    delete cleanQuote.advanceLogs;
    delete cleanQuote.contractTemplates;
    delete cleanQuote.catalogServices;
    if (Array.isArray(cleanQuote.versions)) {
      cleanQuote.versions = cleanQuote.versions.map(sanitizeVersionEntry);
    }

    const payload = {
      quote: cleanQuote,
      status: status || undefined
    };
    const requestOptions = { timeoutMs: 20000 };
    const isTransientErr = (err) => {
      if (err?.code === 'OFFLINE_ERROR') return false;
      const s = Number(err?.status ?? -1);
      return (
        s === 503 ||
        s === 502 ||
        s === 504 ||
        s === 0 ||
        err?.code === 'NETWORK_ERROR' ||
        err?.code === 'TIMEOUT_ERROR'
      );
    };

    const retryDelaysMs = [800, 2000];
    let lastErr = null;

    for (let attempt = 0; attempt <= retryDelaysMs.length; attempt++) {
      try {
        // 1. Guardado atómico rápido en endpoint dedicado (<80ms sin bloquear el CRM entero)
        const res = await api.put(
          `/api/events/${encodeURIComponent(rawId)}/quote`,
          payload,
          requestOptions
        );
        const savedQuote = res?.quote || cleanQuote;
        patchCachedEventQuote(rawId, savedQuote, status);
        return savedQuote;
      } catch (err) {
        lastErr = err;

        // Reintentos automáticos con backoff ante cortes transitorios (502/503/504/red/timeout)
        if (isTransientErr(err) && attempt < retryDelaysMs.length) {
          await new Promise(resolve => setTimeout(resolve, retryDelaysMs[attempt]));
          continue;
        }

        // Solo usar fallback a PUT /api/events/:id si la ruta atómica no existiera (404/405), nunca ante 503 ni errores de validación
        if (Number(err?.status) === 404 || Number(err?.status) === 405) {
          console.warn('[eventService.saveQuote] Endpoint atómico no disponible, usando update solo-cotización:', err);
          const updated = await this.update(rawId, {
            quote: cleanQuote,
            isQuoteOnly: true,
            ...(status ? { status } : {})
          });
          return updated?.quote || cleanQuote;
        }

        throw err;
      }
    }

    throw lastErr;
  },

  async delete(id) {
    try {
      const rawId = String(id || '').trim();
      await api.delete(`/api/events/${encodeURIComponent(rawId)}`);
      patchCachedEventGroup(rawId, null);
      return true;
    } catch (err) {
      console.error('Error eliminando en el servidor:', err);
      throw err;
    }
  },

  async updateStatus(id, status, { applyToGroup = true } = {}) {
    const rawId = String(id || '').trim();
    if (!rawId) throw new Error('ID de evento requerido para actualizar estado');
    const res = await api.patch(`/api/events/${encodeURIComponent(rawId)}/status`, {
      status,
      applyToGroup
    });
    patchCachedEventStatus(rawId, res?.status || status);
    return res;
  },
};

export default eventService;
