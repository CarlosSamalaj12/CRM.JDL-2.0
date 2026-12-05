import {
  INTER_EVENT_BUFFER_MINUTES,
  isBlockingStatus,
  isHardBlockingStatus,
  isNonConflictingStatus,
  timeToMinutes,
} from '../services/conflictService.js';

function minutesToTime(totalMin) {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function isTimelineVisibleEvent(event) {
  return !isNonConflictingStatus(event?.status);
}

/**
 * Calcula los bloques libres y el tipo de ocupación de un salón en un día.
 * Solo los estados bloqueantes (Confirmado, Pre reserva y Mantenimiento) consumen
 * horas libres; cotizaciones y lista de espera se muestran visualmente pero NO marcan
 * el salón como ocupado ni recortan los huecos disponibles.
 */
export function computeSalonAvailabilityTimeline(
  salonEvents = [],
  { dayStartMin = 6 * 60, dayEndMin = 24 * 60, minSlotMinutes = 30 } = {}
) {
  const list = Array.isArray(salonEvents) ? salonEvents : [];
  const blockingEvents = list.filter((evt) => isBlockingStatus(evt?.status));

  const rawBlocked = blockingEvents
    .map((evt) => {
      const evStart = Math.max(dayStartMin, timeToMinutes(evt.startTime || '06:00'));
      const evEnd = Math.min(dayEndMin, timeToMinutes(evt.endTime || '24:00'));
      const buffer = isHardBlockingStatus(evt.status) ? INTER_EVENT_BUFFER_MINUTES : 0;
      return {
        start: Math.max(dayStartMin, evStart - buffer),
        end: Math.min(dayEndMin, evEnd + buffer),
      };
    })
    .filter((b) => b.end > b.start)
    .sort((a, b) => a.start - b.start);

  const mergedBlocked = [];
  for (const b of rawBlocked) {
    if (mergedBlocked.length === 0 || b.start > mergedBlocked[mergedBlocked.length - 1].end) {
      mergedBlocked.push({ ...b });
    } else {
      mergedBlocked[mergedBlocked.length - 1].end = Math.max(
        mergedBlocked[mergedBlocked.length - 1].end,
        b.end
      );
    }
  }

  const freeBlocks = [];
  let freePtr = dayStartMin;
  for (const b of mergedBlocked) {
    if (b.start > freePtr) {
      const gapMinutes = b.start - freePtr;
      if (gapMinutes >= minSlotMinutes) {
        freeBlocks.push({
          type: 'free',
          startTime: minutesToTime(freePtr),
          endTime: minutesToTime(b.start),
          durationHours: Math.round((gapMinutes / 60) * 10) / 10,
        });
      }
    }
    freePtr = Math.max(freePtr, b.end);
  }
  if (freePtr < dayEndMin) {
    const gapMinutes = dayEndMin - freePtr;
    if (gapMinutes >= minSlotMinutes) {
      freeBlocks.push({
        type: 'free',
        startTime: minutesToTime(freePtr),
        endTime: minutesToTime(dayEndMin),
        durationHours: Math.round((gapMinutes / 60) * 10) / 10,
      });
    }
  }

  const hasBlockingEvents = blockingEvents.length > 0;
  const hasFreeSlots = freeBlocks.length > 0;
  const isFullDay = hasBlockingEvents && !hasFreeSlots;
  const statusType = !hasBlockingEvents ? 'libres' : isFullDay ? 'ocupados' : 'parcial';

  return {
    blockingEvents,
    freeBlocks,
    hasBlockingEvents,
    hasFreeSlots,
    isFullDay,
    statusType,
  };
}

/**
 * Selecciona el evento representativo para un bloque horario del Timeline,
 * priorizando estados bloqueantes (Confirmado, Pre reserva, Mantenimiento)
 * sobre cotizaciones o lista de espera.
 */
export function pickPrimaryBlockEvent(events = [], blockStartMin, blockEndMin) {
  const overlapping = (events || []).filter((e) => {
    const evStart = timeToMinutes(e.startTime || '06:00');
    const evEnd = timeToMinutes(e.endTime || '24:00');
    return evStart < blockEndMin && evEnd > blockStartMin;
  });
  if (overlapping.length === 0) return null;
  const blocking = overlapping.find((e) => isBlockingStatus(e.status));
  return blocking || overlapping[0];
}
