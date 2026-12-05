const HARD_BLOCK_STATUSES = ['Confirmado', 'Pre reserva'];
export const BLOCKING_STATUSES = ['Confirmado', 'Pre reserva', 'Mantenimiento'];
export const INTER_EVENT_BUFFER_MINUTES = 60;
const NON_CONFLICTING_DRAFT_STATUSES = new Set([
  'Cancelado',
  'Perdido',
  'Mantenimiento Realizado',
  'Realizado',
]);

export function normalizeSalonName(name) {
  return String(name || '').trim().toLowerCase();
}

export function formatDisplayDate(isoDate) {
  const s = String(isoDate || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const [y, m, d] = s.split('-');
  return `${d}/${m}/${y}`;
}

export function timeToMinutes(time) {
  if (!time || typeof time !== 'string') return 0;
  const parts = time.split(':');
  return parseInt(parts[0], 10) * 60 + parseInt(parts[1] || 0, 10);
}

export function compareTime(a, b) {
  const am = timeToMinutes(a);
  const bm = timeToMinutes(b);
  return am - bm;
}

export function isValidClockTime(time) {
  if (!time || typeof time !== 'string') return false;
  const match = time.match(/^(\d{2}):(\d{2})$/);
  if (!match) return false;
  const hh = parseInt(match[1], 10);
  const mm = parseInt(match[2], 10);
  return hh >= 0 && hh <= 23 && mm >= 0 && mm < 60;
}

export function timesOverlap(aStart, aEnd, bStart, bEnd) {
  if (!isValidClockTime(aStart) || !isValidClockTime(aEnd) || !isValidClockTime(bStart) || !isValidClockTime(bEnd)) {
    return false;
  }
  return compareTime(aStart, bEnd) < 0 && compareTime(aEnd, bStart) > 0;
}

export function timesOverlapWithBuffer(aStart, aEnd, bStart, bEnd, bufferMinutes = INTER_EVENT_BUFFER_MINUTES) {
  if (!isValidClockTime(aStart) || !isValidClockTime(aEnd) || !isValidClockTime(bStart) || !isValidClockTime(bEnd)) {
    return false;
  }
  const buf = Math.max(0, Number(bufferMinutes) || 0);
  const aS = timeToMinutes(aStart);
  const aE = timeToMinutes(aEnd);
  const bS = timeToMinutes(bStart);
  const bE = timeToMinutes(bEnd);
  return aS < bE + buf && aE + buf > bS;
}

export function isHardBlockingStatus(status) {
  return HARD_BLOCK_STATUSES.includes(status);
}

export function isBlockingStatus(status) {
  return BLOCKING_STATUSES.includes(status);
}

export function isNonConflictingStatus(status) {
  return NON_CONFLICTING_DRAFT_STATUSES.has(status);
}

function isNoConflictSalon(salonName, noConflictSalons) {
  if (!Array.isArray(noConflictSalons) || noConflictSalons.length === 0) return false;
  const target = normalizeSalonName(salonName);
  if (!target) return false;
  return noConflictSalons.some(s => normalizeSalonName(s) === target);
}

function resolveDraftDateRange(draft) {
  const rawStart = String(draft?.dateStart || draft?.date || draft?.fecha_evento || '').trim().slice(0, 10);
  const rawEnd = String(draft?.dateEnd || draft?.endDate || rawStart).trim().slice(0, 10);
  if (!rawStart && !rawEnd) return { start: '', end: '' };
  if (!rawStart) return { start: rawEnd, end: rawEnd };
  if (!rawEnd) return { start: rawStart, end: rawStart };
  return rawStart <= rawEnd ? { start: rawStart, end: rawEnd } : { start: rawEnd, end: rawStart };
}

function formatOverlapSpan(aStart, aEnd, bStart, bEnd) {
  const start = aStart > bStart ? aStart : bStart;
  const end = aEnd < bEnd ? aEnd : bEnd;
  if (!start) return '';
  if (!end || start === end) return formatDisplayDate(start);
  return `${formatDisplayDate(start)} al ${formatDisplayDate(end)}`;
}

function sameSalonAndDate(e, draft, ignoreSet, noConflictSalons) {
  if (isNoConflictSalon(e.salon, noConflictSalons)) return false;
  if (ignoreSet.has(String(e.id))) return false;
  if (draft.id && String(e.id) === String(draft.id)) return false;
  if (normalizeSalonName(e.salon) !== normalizeSalonName(draft.salon)) return false;

  const { start: draftStart, end: draftEnd } = resolveDraftDateRange(draft);
  const eDate = String(e.date || e.fecha_evento || '').trim().slice(0, 10);
  if (!eDate || !draftStart || eDate < draftStart || eDate > draftEnd) return false;
  return true;
}

export function findHardBlocks(draft, existingEvents, ignoreIds = null, noConflictSalons = []) {
  if (isNoConflictSalon(draft.salon, noConflictSalons)) return [];
  const ignoreSet = ignoreIds ? new Set(ignoreIds.map(String)) : new Set();

  return (existingEvents || [])
    .filter(e => {
      if (!sameSalonAndDate(e, draft, ignoreSet, noConflictSalons)) return false;
      if (!HARD_BLOCK_STATUSES.includes(e.status)) return false;
      return timesOverlap(e.startTime, e.endTime, draft.startTime, draft.endTime);
    })
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || String(a.startTime || '').localeCompare(String(b.startTime || '')));
}

export function findBufferBlocks(draft, existingEvents, ignoreIds = null, noConflictSalons = []) {
  if (isNoConflictSalon(draft.salon, noConflictSalons)) return [];
  const ignoreSet = ignoreIds ? new Set(ignoreIds.map(String)) : new Set();

  return (existingEvents || [])
    .filter(e => {
      if (!sameSalonAndDate(e, draft, ignoreSet, noConflictSalons)) return false;
      if (!HARD_BLOCK_STATUSES.includes(e.status)) return false;
      if (timesOverlap(e.startTime, e.endTime, draft.startTime, draft.endTime)) return false;
      return timesOverlapWithBuffer(e.startTime, e.endTime, draft.startTime, draft.endTime, INTER_EVENT_BUFFER_MINUTES);
    })
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || String(a.startTime || '').localeCompare(String(b.startTime || '')));
}

export function findMaintenanceDayBlocks(draft, existingEvents, ignoreIds = null, noConflictSalons = []) {
  if (isNoConflictSalon(draft.salon, noConflictSalons)) return [];
  const ignoreSet = ignoreIds ? new Set(ignoreIds.map(String)) : new Set();

  return (existingEvents || [])
    .filter(e => {
      if (!sameSalonAndDate(e, draft, ignoreSet, noConflictSalons)) return false;
      if (e.status !== 'Mantenimiento') return false;
      return timesOverlap(e.startTime, e.endTime, draft.startTime, draft.endTime);
    })
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || String(a.startTime || '').localeCompare(String(b.startTime || '')));
}

export function findAllConflicts(draft, existingEvents, ignoreIds = null, noConflictSalons = []) {
  if (isNoConflictSalon(draft.salon, noConflictSalons)) return [];
  const ignoreSet = ignoreIds ? new Set(ignoreIds.map(String)) : new Set();

  return (existingEvents || []).filter(e => {
    if (!sameSalonAndDate(e, draft, ignoreSet, noConflictSalons)) return false;
    if (NON_CONFLICTING_DRAFT_STATUSES.has(e.status)) return false;
    return timesOverlapWithBuffer(e.startTime, e.endTime, draft.startTime, draft.endTime, INTER_EVENT_BUFFER_MINUTES);
  });
}

export function evaluateRules(draft, existingEvents, ignoreIds = null, noConflictSalons = []) {
  const { start: slotDate } = resolveDraftDateRange(draft);
  const slotStatus = String(draft?.status || '').trim();
  const slotSalon = String(draft?.salon || '').trim();

  if (
    !slotSalon ||
    !slotDate ||
    !draft.startTime ||
    !draft.endTime ||
    NON_CONFLICTING_DRAFT_STATUSES.has(slotStatus) ||
    isNoConflictSalon(slotSalon, noConflictSalons)
  ) {
    return { ok: true, message: '', hint: '' };
  }

  const maintenanceBlocks = findMaintenanceDayBlocks(draft, existingEvents, ignoreIds, noConflictSalons);
  if (maintenanceBlocks.length > 0 && slotStatus !== 'Mantenimiento') {
    const m = maintenanceBlocks[0];
    const dateLabel = formatDisplayDate(m.date || m.fecha_evento);
    const timeLabel = m.startTime && m.endTime ? ` (${m.startTime}-${m.endTime})` : '';
    if (HARD_BLOCK_STATUSES.includes(slotStatus)) {
      return {
        ok: false,
        message: `Salón "${slotSalon}" en Mantenimiento el ${dateLabel}${timeLabel}. Solo se permite Cotización, Seguimiento o Lista de Espera.`,
        hint: 'Mantenimiento activo: no se permite Confirmado ni Pre reserva.',
        type: 'maintenance',
        conflictReason: 'maintenance',
        conflictDate: m.date || m.fecha_evento,
        conflictingEvents: maintenanceBlocks,
      };
    }
    return {
      ok: true,
      message: '',
      hint: `Aviso: "${slotSalon}" tiene Mantenimiento el ${dateLabel}${timeLabel}. Recomendado: Lista de Espera.`,
      type: 'warning',
      conflictReason: 'maintenance',
      conflictDate: m.date || m.fecha_evento,
      conflictingEvents: maintenanceBlocks,
    };
  }

  const hardBlocks = findHardBlocks(draft, existingEvents, ignoreIds, noConflictSalons);
  const bufferBlocks = findBufferBlocks(draft, existingEvents, ignoreIds, noConflictSalons);

  if (slotStatus === 'Mantenimiento') {
    if (hardBlocks.length > 0) {
      const ev = hardBlocks[0];
      return {
        ok: false,
        message: `No puedes poner en Mantenimiento "${slotSalon}" el ${formatDisplayDate(ev.date || ev.fecha_evento)}: ya existe "${ev.name || 'Reserva'}" (${ev.status}, ${ev.startTime}-${ev.endTime}).`,
        hint: 'Mantenimiento solo se permite si no hay Confirmado ni Pre reserva cruzados.',
        type: 'conflict',
        conflictReason: 'overlap',
        conflictDate: ev.date || ev.fecha_evento,
        conflictingEvents: hardBlocks,
      };
    }
    return { ok: true, message: '', hint: '' };
  }

  if (hardBlocks.length > 0 || bufferBlocks.length > 0) {
    const isDirect = hardBlocks.length > 0;
    const ev = isDirect ? hardBlocks[0] : bufferBlocks[0];
    const reason = isDirect ? 'overlap' : 'buffer';
    const dateLabel = formatDisplayDate(ev.date || ev.fecha_evento);
    const evName = ev.name || 'Confirmado/Pre reserva';
    const allHits = [...hardBlocks, ...bufferBlocks];

    if (HARD_BLOCK_STATUSES.includes(slotStatus)) {
      return {
        ok: false,
        message: isDirect
          ? `Conflicto en "${slotSalon}" el ${dateLabel}: ya existe "${evName}" (${ev.status}, ${ev.startTime}-${ev.endTime}).`
          : `Margen insuficiente (mín. 1 h entre eventos) en "${slotSalon}" el ${dateLabel}: "${evName}" (${ev.status}) es de ${ev.startTime} a ${ev.endTime}.`,
        hint: isDirect
          ? 'Solo puede existir un Confirmado o Pre reserva por horario. Usa Lista de Espera.'
          : 'Debe existir al menos 1 hora de separación entre eventos distintos en el mismo salón.',
        type: 'conflict',
        conflictReason: reason,
        conflictDate: ev.date || ev.fecha_evento,
        conflictingEvents: allHits,
      };
    }

    return {
      ok: true,
      message: '',
      hint: isDirect
        ? `Cruce en "${slotSalon}" el ${dateLabel} con "${evName}" (${ev.status}, ${ev.startTime}-${ev.endTime}). Recomendado: Lista de Espera.`
        : `Aviso de margen (< 1 h) en "${slotSalon}" el ${dateLabel} con "${evName}" (${ev.status}, ${ev.startTime}-${ev.endTime}).`,
      type: 'warning',
      conflictReason: reason,
      conflictDate: ev.date || ev.fecha_evento,
      conflictingEvents: allHits,
    };
  }

  return { ok: true, message: '', hint: '' };
}

export function checkSlotConflicts(slot, existingEvents, eventId = null, noConflictSalons = []) {
  const ignoreIds = eventId ? [eventId] : [];
  return evaluateRules(slot, existingEvents, ignoreIds, noConflictSalons);
}

export function datesOverlap(aStart, aEnd, bStart, bEnd) {
  const aS = String(aStart || '');
  const aE = String(aEnd || aS);
  const bS = String(bStart || '');
  const bE = String(bEnd || bS);
  if (!aS || !bS) return true;
  return aS <= bE && bS <= aE;
}

export function checkSameSalonOverlap(slots, noConflictSalons = []) {
  const results = [];
  const seenKeys = new Set();

  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      const aStatus = String(a?.status || '').trim();
      const bStatus = String(b?.status || '').trim();
      if (NON_CONFLICTING_DRAFT_STATUSES.has(aStatus) || NON_CONFLICTING_DRAFT_STATUSES.has(bStatus)) {
        continue;
      }
      const aSalonNorm = normalizeSalonName(a?.salon);
      const bSalonNorm = normalizeSalonName(b?.salon);
      if (!aSalonNorm || aSalonNorm !== bSalonNorm) continue;
      if (isNoConflictSalon(a.salon, noConflictSalons)) continue;

      const aRange = resolveDraftDateRange(a);
      const bRange = resolveDraftDateRange(b);
      if (!aRange.start || !bRange.start) continue;
      if (!datesOverlap(aRange.start, aRange.end, bRange.start, bRange.end)) continue;

      const aStart = a.startTime || a.hora_inicio;
      const aEnd = a.endTime || a.hora_fin;
      const bStart = b.startTime || b.hora_inicio;
      const bEnd = b.endTime || b.hora_fin;
      if (!timesOverlap(aStart, aEnd, bStart, bEnd)) continue;

      const overlapSpan = formatOverlapSpan(aRange.start, aRange.end, bRange.start, bRange.end);
      const key = `${i}|${j}|${aSalonNorm}|${overlapSpan}|${aStart}-${aEnd}|${bStart}-${bEnd}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      const dateLabel = overlapSpan ? ` (${overlapSpan})` : '';
      const msg = `Traslape interno en "${String(a.salon || '').trim()}"${dateLabel}: ${aStart}-${aEnd} y ${bStart}-${bEnd} — Filas ${i + 1} y ${j + 1}.`;
      results.push({
        index: i,
        affectedIndexes: [i, j],
        ok: false,
        message: msg,
        hint: msg,
        type: 'conflict',
        conflictReason: 'internal_overlap',
        conflictDate: aRange.start > bRange.start ? aRange.start : bRange.start,
        slot: a,
      });
    }
  }
  return results;
}

export const conflictService = {
  INTER_EVENT_BUFFER_MINUTES,
  BLOCKING_STATUSES,
  normalizeSalonName,
  formatDisplayDate,
  timesOverlap,
  timesOverlapWithBuffer,
  isHardBlockingStatus,
  isBlockingStatus,
  isNonConflictingStatus,
  findHardBlocks,
  findBufferBlocks,
  findMaintenanceDayBlocks,
  findAllConflicts,
  evaluateRules,
  checkSlotConflicts,
  checkSameSalonOverlap,

  checkAllSlots(slots, existingEvents, eventId = null, noConflictSalons = []) {
    const results = [];
    const ignoreIds = eventId ? [eventId] : [];

    const overlapResults = checkSameSalonOverlap(slots, noConflictSalons);
    const overlapIndexes = new Set();
    for (const r of overlapResults) {
      overlapIndexes.add(r.index);
      if (Array.isArray(r.affectedIndexes)) {
        r.affectedIndexes.forEach((idx) => overlapIndexes.add(idx));
      }
    }
    results.push(...overlapResults);

    for (let i = 0; i < slots.length; i++) {
      if (overlapIndexes.has(i)) continue;
      const slot = slots[i];
      const result = evaluateRules(slot, existingEvents, ignoreIds, noConflictSalons);
      results.push({ index: i, affectedIndexes: [i], ...result, slot });
    }

    return results;
  }
};

export default conflictService;
