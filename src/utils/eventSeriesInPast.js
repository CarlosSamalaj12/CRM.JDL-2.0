// Helpers compartidos por SettingsChecklist y ReservationForm para evaluar
// si una serie de eventos (mismo groupId) ya terminó, considerando días de gracia.
//
// La serie de eventos representa una reserva multi-día donde cada día es un slot
// con su propio id (evt_xxx_s1_NNNNNN, evt_xxx_s2_NNNNNN, ...) pero comparten el
// mismo `groupId`. Para saber si la serie ya pasó, hay que mirar la fecha más
// tardía entre todos los slots, no solo el slot abierto.

export function getSeriesForEvent(events = [], eventId = '') {
  const target = events.find(ev => String(ev.id) === String(eventId));
  if (!target) return [];
  const groupId = String(target.groupId || '').trim();
  if (!groupId) return [target];
  const series = events.filter(ev => String(ev.groupId || '').trim() === groupId);
  return series.length ? series : [target];
}

export function reservationKeyFromEvent(ev) {
  if (!ev) return "";
  return String(ev.groupId || ev.id || "").trim();
}

function addDaysIso(isoDate, days) {
  const clean = String(isoDate || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return '';
  const d = new Date(`${clean}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + days);
  const pad2 = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function slotsFromEventSeries(series = [], fallbackEvent = null) {
  if (fallbackEvent?.slots?.length) return fallbackEvent.slots;
  const source = series.length ? series : (fallbackEvent ? [fallbackEvent] : []);
  const grouped = new Map();
  const hasExplicitPrincipal = source.some((item) => item?.isPrincipal === true);
  const explicitMainSalon = source.map((item) => String(item?.mainSalon || '').trim()).find(Boolean) || '';
  const allSalones = Array.from(new Set(source.map((ev) => String(ev?.salon || '').trim()).filter(Boolean)));
  const mainSalon = explicitMainSalon || allSalones[0] || '';

  // Ordenar por fecha ascendente para agrupar únicamente días consecutivos (sin absorber días intermedios libres)
  const sortedSource = [...source].sort((a, b) => {
    const da = String(a?.date || a?.eventDateStart || '').slice(0, 10);
    const db = String(b?.date || b?.eventDateStart || '').slice(0, 10);
    return da.localeCompare(db);
  });

  const arr = [];
  for (const ev of sortedSource) {
    const evIsPrincipal = hasExplicitPrincipal
      ? ev?.isPrincipal === true
      : String(ev?.salon || '').trim().toLowerCase() === mainSalon.toLowerCase();
    const key = [
      String(ev.salon || '').trim().toLowerCase(),
      ev.startTime || '',
      ev.endTime || '',
      ev.status || '',
      ev.slotPax ?? ev.pax ?? '',
      hasExplicitPrincipal ? (evIsPrincipal ? '1' : '0') : '',
    ].join('|');
    const date = String(ev.date || ev.eventDateStart || '').trim().slice(0, 10);
    const bucket = grouped.get(key) || [];
    const lastSegment = bucket[bucket.length - 1];

    if (
      lastSegment &&
      date &&
      (date === lastSegment.dateEnd || date === addDaysIso(lastSegment.dateEnd, 1))
    ) {
      if (date > lastSegment.dateEnd) lastSegment.dateEnd = date;
      if (evIsPrincipal) lastSegment.isPrincipal = true;
    } else {
      const nextSegment = {
        salon: ev.salon || '',
        pax: ev.slotPax ?? ev.pax ?? '',
        dateStart: date,
        dateEnd: source.length > 1 ? date : (String(ev.endDate || ev.eventDateEnd || date).trim().slice(0, 10) || date),
        startTime: ev.startTime || '10:00',
        endTime: ev.endTime || '12:00',
        status: ev.status || 'Reserva sin Cotizacion',
        isPrincipal: evIsPrincipal,
      };
      bucket.push(nextSegment);
      grouped.set(key, bucket);
      arr.push(nextSegment);
    }
  }
  if (!arr.some((s) => s.isPrincipal)) {
    if (arr.length) arr[0].isPrincipal = true;
  } else {
    let kept = false;
    for (const s of arr) {
      if (s.isPrincipal) {
        if (kept) s.isPrincipal = false;
        else kept = true;
      }
    }
  }
  return arr;
}

export function isEventSeriesInPast(events = [], eventId = '', graceDays = 0) {
  const series = getSeriesForEvent(events, eventId);
  if (!series.length) return false;
  const lastDate = series.reduce((max, ev) => {
    const d = String(ev.endDate || ev.FechaSalida || ev.date || ev.eventDateEnd || ev.eventDateStart || ev.FechaEvento || '').slice(0, 10);
    return d > max ? d : max;
  }, '');
  if (!lastDate) return false;
  const now = new Date();
  now.setDate(now.getDate() - Number(graceDays || 0));
  const pad = (n) => String(n).padStart(2, '0');
  const cutoffIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return lastDate < cutoffIso;
}
