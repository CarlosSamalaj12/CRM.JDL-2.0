import Swal from 'sweetalert2';
import { reservationKeyFromEvent } from '../../../../utils/eventSeriesInPast';
import { verifyMaintenanceCodeApi } from '../../../../services/maintenanceService';
export const pastEventEditAuthorizedKeys = new Set();

export async function requestPastEventEditAuthorization(ev) {
  const key = reservationKeyFromEvent(ev);
  if (!key) return false;
  if (pastEventEditAuthorizedKeys.has(key)) return true;

  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
  await new Promise(resolve => setTimeout(resolve, 0));

  const root = document.getElementById('root');
  const prevRootAria = root ? root.getAttribute('aria-hidden') : null;
  if (root) root.removeAttribute('aria-hidden');

  const result = await Swal.fire({
    icon: "warning",
    title: "Evento de fecha pasada",
    text: "Para editar este evento ingresa codigo de administrador.",
    input: "password",
    inputPlaceholder: "Codigo admin",
    showCancelButton: true,
    confirmButtonText: "Autorizar",
    cancelButtonText: "Cancelar",
    background: "#f8fbff",
    color: "#10243b",
    confirmButtonColor: "#2563eb",
    cancelButtonColor: "#94a3b8",
    inputValidator: (value) => {
      if (!String(value || "").trim()) return "Ingresa el codigo.";
      return null;
    },
    target: document.querySelector('.reservation-modal-overlay') || document.body,
    didOpen: (popup) => {
      if (popup?.parentElement) popup.parentElement.style.zIndex = '9999999';
    }
  });

  if (root && prevRootAria !== null) root.setAttribute('aria-hidden', prevRootAria);

  if (!result.isConfirmed) return false;
  const code = String(result.value || "").trim();
  const isAuthorized = await verifyMaintenanceCodeApi(code);

  if (!isAuthorized) {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    await new Promise(resolve => setTimeout(resolve, 0));

    const root2 = document.getElementById('root');
    const prevRootAria2 = root2 ? root2.getAttribute('aria-hidden') : null;
    if (root2) root2.removeAttribute('aria-hidden');

    await Swal.fire({
      icon: "error",
      title: "Codigo invalido",
      text: "No tienes autorizacion para editar eventos de fechas pasadas.",
      background: "#f8fbff",
      color: "#10243b",
      confirmButtonColor: "#2563eb",
      target: document.querySelector('.reservation-modal-overlay') || document.body,
      didOpen: (popup) => {
        if (popup?.parentElement) popup.parentElement.style.zIndex = '9999999';
      }
    });

    if (root2 && prevRootAria2 !== null) root2.setAttribute('aria-hidden', prevRootAria2);
    return false;
  }

  pastEventEditAuthorizedKeys.add(key);
  return true;
}

export const HOUR_START = 0;
export const HOUR_END = 23;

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
  return hh >= HOUR_START && hh <= HOUR_END && mm >= 0 && mm < 60;
}

export function normalizeSlotDateRange(slot, fallbackStart = "", fallbackEnd = "") {
  const rawStart = String(slot?.dateStart || fallbackStart || "").trim();
  const rawEnd = String(slot?.dateEnd || fallbackEnd || rawStart).trim();
  if (!rawStart && !rawEnd) return { start: "", end: "" };
  if (!rawStart) return { start: rawEnd, end: rawEnd };
  if (!rawEnd) return { start: rawStart, end: rawStart };
  return rawStart <= rawEnd ? { start: rawStart, end: rawEnd } : { start: rawEnd, end: rawStart };
}

export const MAINTENANCE_STATUSES = ['Mantenimiento', 'Mantenimiento Realizado'];

export function isMaintenanceStatus(status) {
  return MAINTENANCE_STATUSES.includes(status);
}

export function slotsFromEventSeries(series = [], fallbackEvent = null) {
  if (fallbackEvent?.slots?.length) return fallbackEvent.slots;
  const source = series.length ? series : (fallbackEvent ? [fallbackEvent] : []);
  const grouped = new Map();
  // Resolver el salon principal designado para esta serie:
  //   1) explicit mainSalon en cualquier item de la serie
  //   2) salon del item cuyo salon === mainSalon
  //   3) primer salon unico
  const explicitMainSalon = source.map((item) => String(item?.mainSalon || '').trim()).find(Boolean) || '';
  const allSalones = Array.from(new Set(source.map((ev) => String(ev?.salon || '').trim()).filter(Boolean)));
  const mainSalon = explicitMainSalon || allSalones[0] || '';
  for (const ev of source) {
    const key = [
      ev.salon || '',
      ev.startTime || '',
      ev.endTime || '',
      ev.status || '',
      ev.slotPax ?? ev.pax ?? '',
    ].join('|');
    const date = ev.date || ev.eventDateStart || '';
    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, {
        salon: ev.salon || '',
        pax: ev.slotPax ?? ev.pax ?? '',
        dateStart: date,
        dateEnd: ev.endDate || ev.eventDateEnd || date,
        startTime: ev.startTime || '10:00',
        endTime: ev.endTime || '12:00',
        status: ev.status || 'Reserva sin Cotizacion',
        isPrincipal: String(ev?.salon || '').trim() === mainSalon
      });
    } else {
      if (date && (!existing.dateStart || date < existing.dateStart)) existing.dateStart = date;
      if (date && (!existing.dateEnd || date > existing.dateEnd)) existing.dateEnd = date;
    }
  }
  const arr = Array.from(grouped.values());
  // Garantizar que exactamente un slot sea el principal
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

export function normalizeReservationSnapshot({ formData = {}, slots = [] }) {
  const cleanedSlots = (slots || []).map(slot => ({
    salon: String(slot?.salon || '').trim(),
    pax: String(slot?.pax || '').trim(),
    dateStart: String(slot?.dateStart || '').trim(),
    dateEnd: String(slot?.dateEnd || '').trim(),
    startTime: String(slot?.startTime || '').trim(),
    endTime: String(slot?.endTime || '').trim(),
    status: String(slot?.status || '').trim(),
    isPrincipal: slot?.isPrincipal === true,
  })).sort((a, b) => (
    a.dateStart.localeCompare(b.dateStart)
    || a.salon.localeCompare(b.salon)
    || a.startTime.localeCompare(b.startTime)
    || a.endTime.localeCompare(b.endTime)
  ));

  return JSON.stringify({
    name: String(formData?.name || '').trim(),
    salon: String(formData?.salon || '').trim(),
    status: String(formData?.status || '').trim(),
    date: String(formData?.date || '').trim(),
    endDate: String(formData?.endDate || '').trim(),
    startTime: String(formData?.startTime || '').trim(),
    endTime: String(formData?.endTime || '').trim(),
    pax: String(formData?.pax || '').trim(),
    paxCompartido: (formData?.paxCompartido === 'principal' || formData?.paxCompartido === 2)
      ? 'principal'
      : (formData?.paxCompartido === true ? true : (formData?.paxCompartido === false ? false : null)),
    notes: String(formData?.notes || '').trim(),
    userId: String(formData?.userId || '').trim(),
    clientName: String(formData?.clientName || '').trim(),
    clientPhone: String(formData?.clientPhone || '').trim(),
    slots: cleanedSlots,
  });
}

export function shouldMoveEditedReservationToSeguimiento(existingEvent, series, nextFormData, nextSlots) {
  const currentStatus = String(existingEvent?.status || '').trim();
  const nextStatus = String(nextFormData?.status || '').trim();
  const commercialFollowUpStatuses = ['Reserva sin Cotizacion', '1er Cotizacion'];

  if (!existingEvent || !commercialFollowUpStatuses.includes(currentStatus)) return false;
  if (nextStatus && nextStatus !== currentStatus) return false;
  if (currentStatus === 'Reserva sin Cotizacion' && !existingEvent.quote) return false;

  const oldSlots = slotsFromEventSeries(series, existingEvent);
  const firstSlot = oldSlots[0] || {};
  const firstDate = (series || []).reduce((min, ev) => {
    const date = String(ev?.date || '');
    return date && (!min || date < min) ? date : min;
  }, existingEvent.date || '');
  const lastDate = (series || []).reduce((max, ev) => {
    const date = String(ev?.date || '');
    return date && (!max || date > max) ? date : max;
  }, existingEvent.endDate || existingEvent.eventDateEnd || existingEvent.date || '');

  const oldFormData = {
    name: existingEvent.name || '',
    date: firstDate || existingEvent.eventDateStart || existingEvent.date || '',
    endDate: lastDate || existingEvent.eventDateEnd || existingEvent.endDate || existingEvent.date || '',
    pax: (existingEvent.paxCompartido === 2 || existingEvent.paxCompartido === 'principal' || existingEvent.pax_compartido === 2)
      ? (oldSlots.find(s => s.isPrincipal === true)?.pax || oldSlots.find(s => s.salon === existingEvent.mainSalon)?.pax || existingEvent.pax || '')
      : ((existingEvent.paxCompartido === true || existingEvent.paxCompartido === 1 || existingEvent.pax_compartido === 1)
        ? (oldSlots.find(s => Number(s.pax) > 0)?.pax || existingEvent.pax || '')
        : (oldSlots.reduce((acc, slot) => acc + Math.max(0, Number(slot?.pax || 0)), 0) || existingEvent.pax || '')),
    notes: existingEvent.notes || '',
    userId: existingEvent.userId || '',
    salon: firstSlot.salon || existingEvent.salon || '',
    startTime: firstSlot.startTime || existingEvent.startTime || '',
    endTime: firstSlot.endTime || existingEvent.endTime || '',
  };

  return normalizeReservationSnapshot({ formData: oldFormData, slots: oldSlots })
    !== normalizeReservationSnapshot({ formData: nextFormData, slots: nextSlots });
}