/**
 * Sincronización bidireccional inteligente entre el periodo global del evento
 * (formData.date / formData.endDate) y los rangos de fecha de cada salón/slot
 * (slot.dateStart / slot.dateEnd).
 *
 * Módulo puro sin dependencias de DOM ni librerías externas.
 */

export function formatLocalIsoDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Cuando cambia Fecha Inicial (`date`) o Fecha Final (`endDate`) global del evento:
 * - Si el rango global se invierte (start > end o end < start), ajusta el extremo opuesto.
 * - Actualiza automáticamente los slots cuyo límite coincidía con el límite global anterior
 *   (o si solo existe un slot), manteniendo fechas personalizadas de salones secundarios
 *   mientras sigan dentro del nuevo rango global.
 * - Si el evento se recorta a menos días, ajusta (clamp) los slots que quedarían fuera del
 *   nuevo rango global para evitar errores falsos de "fuera del rango general del evento".
 */
export function syncSlotsWithGlobalDateChange(prevFormData = {}, prevSlots = [], field, nextValue) {
  const cleanVal = String(nextValue || '').trim().slice(0, 10);
  const prevGlobalStart = String(prevFormData?.date || '').trim().slice(0, 10);
  const prevGlobalEnd = String(prevFormData?.endDate || prevGlobalStart).trim().slice(0, 10);

  let nextGlobalStart = field === 'date' ? cleanVal : prevGlobalStart;
  let nextGlobalEnd = field === 'endDate' ? cleanVal : prevGlobalEnd;

  if (field === 'date' && nextGlobalStart && nextGlobalEnd && nextGlobalStart > nextGlobalEnd) {
    nextGlobalEnd = nextGlobalStart;
  } else if (field === 'endDate' && nextGlobalStart && nextGlobalEnd && nextGlobalEnd < nextGlobalStart) {
    nextGlobalStart = nextGlobalEnd;
  }

  const list = Array.isArray(prevSlots) ? prevSlots : [];
  const isSingleSlot = list.length <= 1;

  const nextSlots = list.map((slot) => {
    const sStart = String(slot?.dateStart || '').trim().slice(0, 10);
    const sEnd = String(slot?.dateEnd || sStart || '').trim().slice(0, 10);

    let nextSStart = sStart;
    let nextSEnd = sEnd;

    if (field === 'date') {
      if (!sStart || isSingleSlot || sStart === prevGlobalStart) {
        nextSStart = nextGlobalStart;
      } else if (nextGlobalStart && sStart < nextGlobalStart) {
        nextSStart = nextGlobalStart;
      }

      if (!sEnd) {
        nextSEnd = nextGlobalEnd || nextSStart;
      } else if (nextGlobalEnd !== prevGlobalEnd && (isSingleSlot || sEnd === prevGlobalEnd)) {
        nextSEnd = nextGlobalEnd;
      } else if (nextGlobalEnd && sEnd > nextGlobalEnd) {
        nextSEnd = nextGlobalEnd;
      }

      if (nextSStart && nextSEnd && nextSEnd < nextSStart) {
        nextSEnd = nextSStart;
      }
    } else if (field === 'endDate') {
      if (!sEnd || isSingleSlot || sEnd === prevGlobalEnd) {
        nextSEnd = nextGlobalEnd;
      } else if (nextGlobalEnd && sEnd > nextGlobalEnd) {
        nextSEnd = nextGlobalEnd;
      }

      if (!sStart) {
        nextSStart = nextGlobalStart || nextSEnd;
      } else if (nextGlobalStart !== prevGlobalStart && (isSingleSlot || sStart === prevGlobalStart)) {
        nextSStart = nextGlobalStart;
      } else if (nextGlobalStart && sStart < nextGlobalStart) {
        nextSStart = nextGlobalStart;
      }

      if (nextSStart && nextSEnd && nextSStart > nextSEnd) {
        nextSStart = nextSEnd;
      }
    }

    return {
      ...slot,
      dateStart: nextSStart,
      dateEnd: nextSEnd,
    };
  });

  return {
    nextDate: nextGlobalStart,
    nextEndDate: nextGlobalEnd,
    nextSlots,
  };
}

/**
 * Cuando cambia un slot individual (principal o secundario):
 * - Normaliza el slot editado si su dateStart quedó mayor que su dateEnd (o viceversa).
 * - Recalcula el rango global del evento como [min(dateStart), max(dateEnd)] entre TODOS los slots.
 * - Mantiene salon / startTime / endTime sincronizados con el slot principal.
 */
export function syncGlobalDatesFromSlots(prevFormData = {}, slots = [], editedIndex = -1, editedField = '') {
  const list = Array.isArray(slots) ? slots : [];
  const normalizedSlots = list.map((slot, idx) => {
    if (idx !== editedIndex) return slot;
    const sStart = String(slot?.dateStart || '').trim().slice(0, 10);
    const sEnd = String(slot?.dateEnd || '').trim().slice(0, 10);
    if (editedField === 'dateStart' && sStart && sEnd && sStart > sEnd) {
      return { ...slot, dateStart: sStart, dateEnd: sStart };
    }
    if (editedField === 'dateEnd' && sStart && sEnd && sEnd < sStart) {
      return { ...slot, dateStart: sEnd, dateEnd: sEnd };
    }
    return slot;
  });

  const principal = normalizedSlots.find((s) => s?.isPrincipal === true) || normalizedSlots[0] || null;
  const allStartDates = normalizedSlots
    .map((s) => String(s?.dateStart || '').trim().slice(0, 10))
    .filter(Boolean)
    .sort();
  const allEndDates = normalizedSlots
    .map((s) => String(s?.dateEnd || s?.dateStart || '').trim().slice(0, 10))
    .filter(Boolean)
    .sort();

  const minStart = allStartDates[0] || String(prevFormData?.date || '').trim().slice(0, 10);
  const maxEnd = allEndDates[allEndDates.length - 1] || minStart || String(prevFormData?.endDate || '').trim().slice(0, 10);

  return {
    normalizedSlots,
    nextFormPatch: {
      salon: principal?.salon || prevFormData?.salon || '',
      startTime: principal?.startTime || prevFormData?.startTime || '',
      endTime: principal?.endTime || prevFormData?.endTime || '',
      date: minStart,
      endDate: maxEnd,
    },
  };
}
