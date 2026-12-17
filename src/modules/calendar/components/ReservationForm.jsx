import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useOutletContext, useNavigate, useParams, useSearchParams, useLocation } from 'react-router-dom';
import { STATUS_META } from '../constants';
import authService from '../../../services/authService';
import historyService from '../../../services/historyService';
import eventService from '../../../services/eventService';
import conflictService from '../../../services/conflictService';
import api from '../../../services/api';
import { getSettingApi } from '../../../services/stateService';
import { reservationKeyFromEvent, isEventSeriesInPast, getSeriesForEvent } from '../../../utils/eventSeriesInPast';
import { formatLocalIsoDate, syncSlotsWithGlobalDateChange, syncGlobalDatesFromSlots } from '../../../utils/reservationDateSync';
import AppointmentModal from './AppointmentModal';
import HistoryPanel from './HistoryPanel';
import QuoteModal from './QuoteModal';
import { quoteSnapshot } from './quoteModal/quoteModalUtils';
import ConfirmModal from '../../../components/ConfirmModal';
import InformeTransferModal from './InformeTransferModal';
import { checkEventInformes } from '../../informes/services/api';
import toast from 'react-hot-toast';
import LoadingSpinner from '../../../components/LoadingSpinner';
import './reservationMobile.css';
import './reservationBento.css';
import { pastEventEditAuthorizedKeys, requestPastEventEditAuthorization, timeToMinutes, compareTime, isValidClockTime, normalizeSlotDateRange, isMaintenanceStatus, slotsFromEventSeries, normalizeReservationSnapshot, shouldMoveEditedReservationToSeguimiento } from './reservationForm/reservationFormUtils';
import ReservationMobileView from './reservationForm/ReservationMobileView';
import ReservationDesktopView from './reservationForm/ReservationDesktopView';

export default function ReservationForm() {
  const { events, salones, users, handleAddEvent, handleUpdateEventStatus, refreshData, refreshEvent, salonConflictDisabled } = useOutletContext();
  const navigate = useNavigate();
  const location = useLocation();
  const { id: paramId } = useParams();
  const [createdEventId, setCreatedEventId] = useState(null);
  const id = paramId || createdEventId;
  const [searchParams] = useSearchParams();

  const handleBack = useCallback(() => {
    const fromSearch = location.state?.from === 'search';
    navigate(fromSearch ? '/search' : '/calendar');
  }, [navigate, location]);

  const [showAppointmentModal, setShowAppointmentModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [validationErrors, setValidationErrors] = useState([]);
  const [slotConflicts, setSlotConflicts] = useState([]);
  const [slotWarnings, setSlotWarnings] = useState([]);
  const [checkingConflicts, setCheckingConflicts] = useState(false);
  const conflictCheckSeqRef = useRef(0);
  const [confirmConfig, setConfirmConfig] = useState({ isOpen: false, type: null, message: '', title: '', isDanger: true });
  const [informeTransferModal, setInformeTransferModal] = useState({
    isOpen: false,
    affectedInformes: [],
    availableSlots: [],
    pendingSave: null,
  });
  const [isCloseHovered, setIsCloseHovered] = useState(false);
  const [isCloseActive, setIsCloseActive] = useState(false);

  const urlDate = searchParams.get('date');
  const urlEndDate = searchParams.get('endDate') || urlDate;
  const urlStart = searchParams.get('start');
  const urlEnd = searchParams.get('end');
  const urlSalon = searchParams.get('salon') || '';
  const urlOpenAdvances = searchParams.get('openAdvances') === 'true';
  const urlPv = searchParams.get('pv'); // id de posible venta a convertir en reserva

  const getDefaultDate = useCallback(() => urlDate || new Date().toISOString().split('T')[0], [urlDate]);
  const getDefaultEndDate = useCallback(() => urlEndDate || getDefaultDate(), [urlEndDate, getDefaultDate]);

  const getCurrentUserId = () => {
    const currentUser = authService.getCurrentUser();
    if (currentUser) {
      const role = String(currentUser.role || '').toLowerCase();
      const isAllowed = role === 'vendedor' || role === 'admin';
      const isActive = currentUser.active !== false;
      if (isAllowed && isActive) return currentUser.id;
    }
    const firstActiveSeller = (users || []).find(u => {
      const role = String(u.role || u.rol || '').trim().toLowerCase();
      const isActive = u.active !== false;
      return (role === 'vendedor' || role === 'admin') && isActive;
    });
    return firstActiveSeller?.id || '';
  };

  const [formData, setFormData] = useState(() => ({
    name: '',
    salon: urlSalon,
    status: 'Reserva sin Cotizacion',
    date: getDefaultDate(),
    endDate: getDefaultEndDate(),
    startTime: urlStart || '10:00',
    endTime: urlEnd || '12:00',
    pax: '',
    paxCompartido: null,
    notes: '',
    userId: getCurrentUserId(),
    quote: null,
    clientName: '',
    clientPhone: ''
  }));

  const [slots, setSlots] = useState(() => [
    { salon: urlSalon, pax: '', dateStart: getDefaultDate(), dateEnd: getDefaultEndDate(), startTime: urlStart || '10:00', endTime: urlEnd || '12:00', status: 'Reserva sin Cotizacion', isPrincipal: true }
  ]);

  const [saving, setSaving] = useState(false);

  const [salonCapacities, setSalonCapacities] = useState({});
  const [pastEventEditGraceDays, setPastEventEditGraceDays] = useState(null);
  const [pastEventCheckDone, setPastEventCheckDone] = useState(false);

  // Responsividad Móvil
  const [isMobileView, setIsMobileView] = useState(() => (typeof window !== 'undefined' ? window.innerWidth <= 768 : false));
  const [showMobileMoreMenu, setShowMobileMoreMenu] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsMobileView(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleDatePreset = (preset) => {
    if (!formData.date) return;
    const start = new Date(formData.date + 'T00:00:00');
    if (isNaN(start.getTime())) return;

    if (preset === 'same_day') {
      const { nextDate, nextEndDate, nextSlots } = syncSlotsWithGlobalDateChange(formData, slots, 'endDate', formData.date);
      setFormData(prev => ({ ...prev, date: nextDate, endDate: nextEndDate }));
      setSlots(nextSlots);
    } else if (preset === 'weekend') {
      const end = new Date(start);
      end.setDate(end.getDate() + 2);
      const endStr = formatLocalIsoDate(end);
      const { nextDate, nextEndDate, nextSlots } = syncSlotsWithGlobalDateChange(formData, slots, 'endDate', endStr);
      setFormData(prev => ({ ...prev, date: nextDate, endDate: nextEndDate }));
      setSlots(nextSlots);
    } else if (preset === 'teardown') {
      const curEnd = formData.endDate ? new Date(formData.endDate + 'T00:00:00') : new Date(start);
      curEnd.setDate(curEnd.getDate() + 1);
      const endStr = formatLocalIsoDate(curEnd);
      const { nextDate, nextEndDate, nextSlots } = syncSlotsWithGlobalDateChange(formData, slots, 'endDate', endStr);
      setFormData(prev => ({ ...prev, date: nextDate, endDate: nextEndDate }));
      setSlots(nextSlots);
    }
  };

  const getDurationHours = (start, end) => {
    if (!start || !end) return null;
    const [sh, sm] = String(start).split(':').map(Number);
    const [eh, em] = String(end).split(':').map(Number);
    if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return null;
    let diffMin = (eh * 60 + em) - (sh * 60 + sm);
    if (diffMin < 0) diffMin += 24 * 60;
    const hours = Math.round((diffMin / 60) * 10) / 10;
    return hours;
  };

  const getShiftLabel = (startTime) => {
    if (!startTime) return 'Turno General';
    const [h] = String(startTime).split(':').map(Number);
    if (isNaN(h)) return 'Turno General';
    if (h < 12) return 'Turno Matutino';
    if (h < 17) return 'Turno Vespertino';
    return 'Turno Vespertino / Nocturno';
  };

  // Datos de la posible venta a convertir (solo para reservas nuevas)
  const [pvLead, setPvLead] = useState(null);
  const pvAppliedRef = useRef(false);

  useEffect(() => {
    if (!urlPv || id) return;
    let active = true;
    api.get(`/api/posibles-ventas/${urlPv}`)
      .then((lead) => { if (active) setPvLead(lead || null); })
      .catch(() => { if (active) setPvLead(null); });
    return () => { active = false; };
  }, [urlPv, id]);

  const labelStyle = {
    display: 'block',
    marginBottom: '6px',
    textTransform: 'uppercase',
    letterSpacing: '0.02em',
  };

  const inputStyle = {
    width: '100%',
    border: '1px solid #cbd5e1',
    borderRadius: '10px',
    background: '#ffffff',
    color: '#0f172a',
    boxSizing: 'border-box',
  };

  const stateLoadedRef = useRef(false);
  const checkedEventIdRef = useRef(null);

  useEffect(() => {
    const fetchState = async () => {
      try {
        const [capacitiesRes, graceRes] = await Promise.all([
          getSettingApi('salonCapacities', {}),
          getSettingApi('pastEventEditGraceDays', 0)
        ]);
        if (capacitiesRes && typeof capacitiesRes === 'object') {
          setSalonCapacities(capacitiesRes);
        }
        const graceDays = graceRes !== undefined && graceRes !== null ? Number(graceRes) : 0;
        setPastEventEditGraceDays(Number.isFinite(graceDays) ? graceDays : 0);
        stateLoadedRef.current = true;
      } catch (err) {
        console.error("Error loading capacities:", err);
        setPastEventEditGraceDays(0);
        stateLoadedRef.current = true;
      }
    };
    fetchState();
  }, []);

  useEffect(() => {
    let active = true;
    const checkPastEvent = async () => {
      if (checkedEventIdRef.current === id) {
        if (active) setPastEventCheckDone(true);
        return;
      }
      setPastEventCheckDone(false);
      if (!stateLoadedRef.current) {
        if (active) setPastEventCheckDone(true);
        return;
      }
      if (id && events && events.length > 0) {
        const existingEvent = events.find(ev => String(ev.id) === String(id));
        if (existingEvent) {
          if (isEventSeriesInPast(events, id, pastEventEditGraceDays)) {
            const key = reservationKeyFromEvent(existingEvent);
            if (key && !pastEventEditAuthorizedKeys.has(key)) {
              const auth = await requestPastEventEditAuthorization(existingEvent);
              if (!auth && active) {
                navigate('/calendar');
                return;
              }
            }
          }
          if (active) {
            checkedEventIdRef.current = id;
          }
        }
      }
      if (active) setPastEventCheckDone(true);
    };
    checkPastEvent();
    return () => { active = false; };
  }, [id, events, navigate, pastEventEditGraceDays]);

  const currentEventMeta = useMemo(() => {
    if (!id) return null;
    return (events || []).find(ev => String(ev.id) === String(id)) || null;
  }, [events, id]);

  const resolvedExcludeGroupId = useMemo(() => {
    if (!id) return null;
    const stripSuffix = (v) => String(v || '').trim().replace(/_(s|slot)\d+.*$/, '');
    const rawGroup = String(currentEventMeta?.groupId || formData.groupId || '').trim();
    return rawGroup || stripSuffix(id) || null;
  }, [id, currentEventMeta, formData.groupId]);

  const comparableEvents = useMemo(() => {
    if (!id) return events || [];
    const stripSuffix = (v) => String(v || '').trim().replace(/_(s|slot)\d+.*$/, '');
    const rawId = String(id || '').trim();
    const baseId = stripSuffix(rawId);
    const groupId = String(currentEventMeta?.groupId || formData.groupId || '').trim();
    const groupBase = stripSuffix(groupId);
    const selfKeys = new Set([rawId, baseId, groupId, groupBase].filter(Boolean));

    return (events || []).filter(ev => {
      const evId = String(ev.id || '').trim();
      const evBase = stripSuffix(evId);
      const evGroupId = String(ev.groupId || '').trim();
      const evGroupBase = stripSuffix(evGroupId);
      if (selfKeys.has(evId) || (evBase && selfKeys.has(evBase))) return false;
      if (evGroupId && (selfKeys.has(evGroupId) || (evGroupBase && selfKeys.has(evGroupBase)))) return false;
      for (const selfKey of selfKeys) {
        if (evId.startsWith(`${selfKey}_`)) return false;
      }
      return true;
    });
  }, [events, id, currentEventMeta, formData.groupId]);

  useEffect(() => {
    if (!id && salones?.length > 0 && !formData.salon && slots?.[0]?.salon === '') {
      const newSlots = slots.map((s, i) => i === 0 ? { ...s, salon: salones[0] } : s);
      setSlots(newSlots);
      setFormData(prev => ({ ...prev, salon: salones[0] }));
    }
  }, [id, salones, formData.salon, slots]);

  // Validación híbrida: 1) evaluación instantánea local con caché + 2) verificación autoritativa en BD (debounce 400ms)
  useEffect(() => {
    if (!slots || slots.length === 0) {
      setSlotConflicts([]);
      setSlotWarnings([]);
      setCheckingConflicts(false);
      return;
    }

    const localResults = conflictService.checkAllSlots(slots, comparableEvents, id, salonConflictDisabled);
    setSlotConflicts(localResults.filter(r => !r.ok));
    setSlotWarnings(localResults.filter(r => r.ok && r.type === 'warning'));

    const checkableSlots = slots
      .map((s, idx) => ({
        slotIndex: idx,
        salon: String(s.salon || '').trim(),
        dateStart: s.dateStart || formData.date || '',
        dateEnd: s.dateEnd || s.dateStart || formData.endDate || formData.date || '',
        startTime: s.startTime || '',
        endTime: s.endTime || '',
        status: s.status || formData.status || 'Reserva sin Cotizacion',
      }))
      .filter(s => s.salon && s.dateStart && isValidClockTime(s.startTime) && isValidClockTime(s.endTime));

    if (checkableSlots.length === 0 || typeof eventService?.checkConflicts !== 'function') {
      setCheckingConflicts(false);
      return;
    }

    const seq = ++conflictCheckSeqRef.current;
    setCheckingConflicts(true);

    const timer = setTimeout(async () => {
      try {
        const res = await eventService.checkConflicts(checkableSlots, {
          excludeEventId: id || null,
          excludeGroupId: resolvedExcludeGroupId || null,
        });
        if (conflictCheckSeqRef.current !== seq) return;
        if (res && typeof res === 'object') {
          const dbHard = Array.isArray(res.hardConflicts)
            ? res.hardConflicts
            : (Array.isArray(res.results) ? res.results.filter(r => !r.ok) : []);
          const dbWarnings = Array.isArray(res.warnings)
            ? res.warnings
            : (Array.isArray(res.results) ? res.results.filter(r => r.ok && r.type === 'warning') : []);
          setSlotConflicts(dbHard);
          setSlotWarnings(dbWarnings);
        }
      } catch {
        // Si falla la red, mantenemos los resultados instantáneos locales sin interrumpir la edición
      } finally {
        if (conflictCheckSeqRef.current === seq) {
          setCheckingConflicts(false);
        }
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [slots, comparableEvents, id, resolvedExcludeGroupId, salonConflictDisabled, formData.date, formData.endDate, formData.status]);


  const initialSnapshotRef = useRef('');
  const initializedIdRef = useRef(null);
  const isInitializedRef = useRef(false);

  useEffect(() => {
    // Si ya se prellenó desde la posible venta, no volver a tocar el formulario:
    if (pvLead && pvAppliedRef.current) return;

    // Si es una reserva nueva (!id): solo inicializar UNA VEZ al montar el componente.
    // Nunca sobrescribir lo que el usuario está escribiendo cuando 'events' se recarga en background.
    if (!id) {
      // Si la URL pide convertir una posible venta pero aún no ha respondido la API, esperamos
      if (urlPv && !pvLead) {
        return;
      }

      if (isInitializedRef.current && !urlPv) return;
      isInitializedRef.current = true;
      let initialFData = {
        name: '',
        salon: salones?.length > 0 ? salones[0] : '',
        status: 'Reserva sin Cotizacion',
        date: getDefaultDate(),
        endDate: getDefaultEndDate(),
        startTime: urlStart || '10:00',
        endTime: urlEnd || '12:00',
        pax: '',
        paxCompartido: null,
        notes: '',
        userId: getCurrentUserId(),
        quote: null,
        clientName: '',
        clientPhone: ''
      };
      let initialSData = [{
        salon: salones?.length > 0 ? salones[0] : '',
        pax: '',
        dateStart: getDefaultDate(),
        dateEnd: getDefaultEndDate(),
        startTime: urlStart || '10:00',
        endTime: urlEnd || '12:00',
        status: 'Reserva sin Cotizacion',
        isPrincipal: true
      }];

      if (pvLead) {
        const leadDate = pvLead.fechaEvento || getDefaultDate();
        const leadSalon = Array.isArray(pvLead.salones) && pvLead.salones.length > 0
          ? pvLead.salones[0]
          : (salones?.length > 0 ? salones[0] : '');
        const serviciosText = Array.isArray(pvLead.servicios) && pvLead.servicios.length > 0
          ? `Servicios requeridos: ${pvLead.servicios.join(', ')}`
          : '';
        const notasTexto = [pvLead.notas || '', serviciosText].filter(Boolean).join('\n');

        initialFData = {
          name: pvLead.nombreCliente || pvLead.notas || '',
          salon: leadSalon,
          status: 'Reserva sin Cotizacion',
          date: leadDate,
          endDate: leadDate,
          startTime: urlStart || '10:00',
          endTime: urlEnd || '12:00',
          pax: pvLead.pax || '',
          paxCompartido: null,
          notes: notasTexto,
          userId: pvLead.vendedorId || getCurrentUserId(),
          quote: null,
          clientName: pvLead.nombreCliente || '',
          clientPhone: pvLead.telefono || ''
        };
        initialSData = [{
          salon: leadSalon,
          pax: pvLead.pax || '',
          dateStart: leadDate,
          dateEnd: leadDate,
          startTime: urlStart || '10:00',
          endTime: urlEnd || '12:00',
          status: 'Reserva sin Cotizacion',
          isPrincipal: true
        }];
        pvAppliedRef.current = true;
      }

      setFormData(initialFData);
      setSlots(initialSData);
      initialSnapshotRef.current = normalizeReservationSnapshot({ formData: initialFData, slots: initialSData });
      return;
    }

    // Si ya inicializamos este evento 'id', no volver a sobrescribir los datos
    if (initializedIdRef.current === id) return;

    if (events && events.length > 0) {
      const existingEvent = events.find(ev => String(ev.id) === String(id));
      if (existingEvent) {
        initializedIdRef.current = id;
        const series = getSeriesForEvent(events, id);
        const seriesSlots = slotsFromEventSeries(series, existingEvent);
        const loadedPrincipalSlot = seriesSlots.find(s => s.isPrincipal === true) || seriesSlots[0] || {};
        const firstDate = series.reduce((min, ev) => {
          const date = String(ev.date || '');
          return date && (!min || date < min) ? date : min;
        }, existingEvent.date || getDefaultDate());
        const lastDate = series.reduce((max, ev) => {
          const date = String(ev.date || '');
          return date && (!max || date > max) ? date : max;
        }, existingEvent.endDate || existingEvent.eventDateEnd || existingEvent.date || getDefaultDate());
        const isPrincipal = existingEvent.paxCompartido === 2 || existingEvent.paxCompartido === 'principal' || existingEvent.paxTipo === 'principal' || existingEvent.pax_compartido === 2;
        const isShared = !isPrincipal && (existingEvent.paxCompartido === true || existingEvent.paxCompartido === 1 || existingEvent.pax_compartido === 1);
        const paxModeValue = isPrincipal ? 'principal' : (isShared ? true : (existingEvent.paxCompartido === false || existingEvent.pax_compartido === 0 ? false : null));
        const totalPaxFromSlots = isPrincipal
          ? (loadedPrincipalSlot?.pax || seriesSlots.find(s => s.salon === existingEvent.mainSalon)?.pax || existingEvent.pax || '')
          : (isShared
            ? (seriesSlots.find(s => Number(s.pax) > 0)?.pax || existingEvent.pax || '')
            : seriesSlots.reduce((acc, slot) => acc + Math.max(0, Number(slot?.pax || 0)), 0));

        const loadedFData = {
          groupId: existingEvent.groupId || '',
          name: existingEvent.name || '',
          salon: loadedPrincipalSlot.salon || existingEvent.mainSalon || existingEvent.salon || '',
          status: existingEvent.status || 'Reserva sin Cotizacion',
          date: firstDate || existingEvent.eventDateStart || existingEvent.date || getDefaultDate(),
          endDate: lastDate || existingEvent.eventDateEnd || existingEvent.date || getDefaultDate(),
          startTime: loadedPrincipalSlot.startTime || existingEvent.startTime || '10:00',
          endTime: loadedPrincipalSlot.endTime || existingEvent.endTime || '12:00',
          pax: totalPaxFromSlots || existingEvent.pax || '',
          paxCompartido: paxModeValue,
          notes: existingEvent.notes || '',
          userId: existingEvent.userId || '',
          quote: (existingEvent.quote && Array.isArray(existingEvent.quote.items) && existingEvent.quote.items.length > 0)
            ? existingEvent.quote
            : (series.find(ev => ev.quote && Array.isArray(ev.quote.items) && ev.quote.items.length > 0)?.quote
               || events.find(ev => {
                   const hasValidGroup = Boolean(existingEvent.groupId && String(existingEvent.groupId).trim());
                   const sameGroup = hasValidGroup && String(ev.groupId || '').trim() === String(existingEvent.groupId).trim();
                   const baseId = String(id || '').replace(/_(s|slot)\d+.*$/, '').trim();
                   const matchesBase = Boolean(baseId && (String(ev.id) === baseId || (hasValidGroup && String(ev.id) === String(existingEvent.groupId).trim())));
                   return (sameGroup || matchesBase) && ev.quote && Array.isArray(ev.quote.items) && ev.quote.items.length > 0;
                 })?.quote
               || existingEvent.quote
               || null),
          clientName: existingEvent.clientName || '',
          clientPhone: existingEvent.clientPhone || ''
        };

        const loadedSData = seriesSlots.length > 0
          ? seriesSlots
          : [{
            salon: existingEvent.salon || (salones?.length > 0 ? salones[0] : ''),
            pax: existingEvent.pax || '',
            dateStart: existingEvent.date || getDefaultDate(),
            dateEnd: existingEvent.endDate || existingEvent.date || getDefaultDate(),
            startTime: existingEvent.startTime || '10:00',
            endTime: existingEvent.endTime || '12:00',
            status: existingEvent.status || 'Reserva sin Cotizacion',
            isPrincipal: true
          }];

        setFormData(loadedFData);
        setSlots(loadedSData);
        initialSnapshotRef.current = normalizeReservationSnapshot({ formData: loadedFData, slots: loadedSData });
        return;
      }
    }
  }, [id, events, salones, urlDate, urlEndDate, urlStart, urlEnd, getDefaultDate, getDefaultEndDate, pvLead]);

  const resolvedQuote = useMemo(() => {
    if (formData.quote && Array.isArray(formData.quote.items) && formData.quote.items.length > 0) {
      return formData.quote;
    }
    // Si no hay id (reserva nueva), NUNCA buscar en otros eventos ni series existentes
    if (!id) {
      return formData.quote || null;
    }
    const curr = events.find(ev => String(ev.id) === String(id));
    if (curr?.quote && Array.isArray(curr.quote.items) && curr.quote.items.length > 0) {
      return curr.quote;
    }
    const series = getSeriesForEvent(events, id);
    const fromSeries = series.find(ev => ev.quote && Array.isArray(ev.quote.items) && ev.quote.items.length > 0);
    if (fromSeries?.quote) return fromSeries.quote;

    const baseId = String(id || '').replace(/_(s|slot)\d+.*$/, '').trim();
    if (baseId) {
      const fromBase = events.find(ev => (
        String(ev.id) === baseId || (Boolean(ev.groupId && String(ev.groupId).trim()) && String(ev.groupId).trim() === baseId)
      ) && ev.quote && Array.isArray(ev.quote.items) && ev.quote.items.length > 0);
      if (fromBase?.quote) return fromBase.quote;
    }

    return formData.quote || curr?.quote || null;
  }, [formData.quote, events, id]);

  const hasChanges = useMemo(() => {
    const current = normalizeReservationSnapshot({ formData, slots });
    return current !== initialSnapshotRef.current;
  }, [formData, slots]);

  useEffect(() => {
    if (urlOpenAdvances && id) {
      setShowQuoteModal(true);
    }
  }, [urlOpenAdvances, id]);

  const showNotification = (message, type = 'success') => {
    if (type === 'error') toast.error(message, { duration: 3000 });
    else if (type === 'warning') toast(message, { duration: 3000, icon: <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#d97706" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg> });
    else toast.success(message, { duration: 3000 });
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'date' || name === 'endDate') {
      const { nextDate, nextEndDate, nextSlots } = syncSlotsWithGlobalDateChange(formData, slots, name, value);
      setFormData(prev => ({
        ...prev,
        date: nextDate,
        endDate: nextEndDate,
      }));
      setSlots(nextSlots);
      return;
    }
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const syncEventPaxFromSlots = useCallback(() => {
    let total;
    if (formData.paxCompartido === 'principal' || formData.paxCompartido === 2) {
      const principalSlot = slots.find(s => s.isPrincipal === true) || slots[0];
      total = principalSlot ? Number(principalSlot.pax || 0) : Number(formData.pax || 0);
    } else if (formData.paxCompartido === true) {
      const firstWithVal = slots.find(s => Number(s.pax) > 0);
      total = firstWithVal ? Number(firstWithVal.pax) : Number(formData.pax || 0);
    } else {
      total = slots.reduce((acc, slot) => acc + Math.max(0, Number(slot?.pax || 0)), 0);
    }
    setFormData(prev => ({ ...prev, pax: total > 0 ? total : '' }));
    return total;
  }, [slots, formData.paxCompartido, formData.pax]);

  const addSlotRow = () => {
    const newSlot = {
      salon: salones?.length > 0 ? salones[0] : '',
      pax: formData.paxCompartido === true ? formData.pax : '',
      dateStart: formData.date,
      dateEnd: formData.endDate,
      startTime: '10:00',
      endTime: '12:00',
      status: formData.status,
      isPrincipal: false
    };
    setSlots([...slots, newSlot]);
  };

  const removeSlotRow = (index) => {
    if (slots.length <= 1) {
      showNotification('Debe existir al menos un bloque', 'error');
      return;
    }
    const wasPrincipal = slots[index]?.isPrincipal === true;
    const newSlots = slots.filter((_, i) => i !== index);
    // Si elimino el principal, promuevo el primero de los restantes
    if (wasPrincipal && newSlots.length) {
      newSlots[0] = { ...newSlots[0], isPrincipal: true };
    }
    setSlots(newSlots);
    syncEventPaxFromSlots();
    syncPrincipalFromSlots(newSlots);
  };

  /**
   * Designa el slot en `index` como el salon principal. El resto se desmarca.
   * Tambien sincroniza formData.salon/date/times con el slot principal para
   * que el resumen del evento coincida.
   */
  const setPrincipalSlot = (index) => {
    if (index < 0 || index >= slots.length) return;
    if (slots[index]?.isPrincipal === true) return;
    const newSlots = slots.map((s, i) => ({ ...s, isPrincipal: i === index }));
    setSlots(newSlots);
    syncPrincipalFromSlots(newSlots);
    if (formData.paxCompartido === 'principal' || formData.paxCompartido === 2) {
      const pPax = Number(newSlots[index]?.pax || 0);
      setFormData(prev => ({ ...prev, pax: pPax > 0 ? pPax : '' }));
    }
  };

  /**
   * Sincroniza formData.salon / date / endDate / startTime / endTime con el slot principal.
   * Se usa tras addSlotRow, removeSlotRow, setPrincipalSlot o cambios que afecten al principal.
   * Siempre recibe la lista actualizada como argumento para evitar stale closures.
   */
  const syncPrincipalFromSlots = (currentSlots) => {
    const list = currentSlots || slots;
    const principal = list.find((s) => s.isPrincipal === true) || list[0];
    if (!principal) return;
    const allStartDates = list.map(s => String(s.dateStart || '').trim()).filter(Boolean).sort();
    const allEndDates = list.map(s => String(s.dateEnd || s.dateStart || '').trim()).filter(Boolean).sort();
    const minStart = allStartDates[0];
    const maxEnd = allEndDates[allEndDates.length - 1];

    setFormData((prev) => ({
      ...prev,
      salon: principal.salon || prev.salon,
      date: minStart || prev.date,
      endDate: maxEnd || minStart || prev.endDate,
      startTime: principal.startTime || prev.startTime,
      endTime: principal.endTime || prev.endTime,
    }));
  };

  const handleSlotChange = (index, field, value) => {
    let val = value;
    if (field === 'pax') {
      val = value.replace(/\D/g, '');
    }
    let newSlots;
    if (field === 'pax' && formData.paxCompartido === true) {
      newSlots = slots.map(s => ({ ...s, pax: val }));
    } else {
      newSlots = slots.map((s, i) => i === index ? { ...s, [field]: val } : s);
    }
    let finalSlots = newSlots;
    if (field === 'salon' || field === 'startTime' || field === 'endTime' || field === 'dateStart' || field === 'dateEnd') {
      const { normalizedSlots, nextFormPatch } = syncGlobalDatesFromSlots(formData, newSlots, index, field);
      finalSlots = normalizedSlots;
      setFormData(prev => ({
        ...prev,
        ...nextFormPatch,
      }));
    }
    setSlots(finalSlots);
    if (field === 'pax') {
      if (formData.paxCompartido === true) {
        setFormData(prev => ({ ...prev, pax: val }));
      } else if (formData.paxCompartido === 'principal' || formData.paxCompartido === 2) {
        const principalSlot = finalSlots.find(s => s.isPrincipal === true) || finalSlots[0];
        const pPax = principalSlot ? Number(principalSlot.pax || 0) : 0;
        setFormData(prev => ({ ...prev, pax: pPax > 0 ? pPax : '' }));
      } else {
        const total = finalSlots.reduce((acc, slot) => acc + Math.max(0, Number(slot?.pax || 0)), 0);
        setFormData(prev => ({ ...prev, pax: total > 0 ? total : '' }));
      }
    }
  };

  const applyEventStatus = (statusKey) => {
    if (formData.status === statusKey) return;
    const nextName = statusKey === 'Mantenimiento'
      ? 'MANTENIMIENTO'
      : statusKey === 'Mantenimiento Realizado' && formData.name === 'MANTENIMIENTO'
        ? 'MANTENIMIENTO REALIZADO'
        : formData.name;
    setFormData(prev => ({ ...prev, status: statusKey, name: nextName }));
    setSlots(prev => prev.map(slot => ({ ...slot, status: statusKey })));
  };

  const validateReservationRequiredFields = useCallback(() => {
    const issues = [];

    const name = formData.name.trim();
    if (!name) issues.push('Nombre del evento es requerido');

    const dateStart = formData.date.trim();
    if (!dateStart) issues.push('Fecha inicial es requerida');

    const dateEnd = formData.endDate.trim();
    if (!dateEnd) issues.push('Fecha final es requerida');

    if (dateStart && dateEnd && dateStart > dateEnd) {
      issues.push('La fecha inicial no puede ser mayor a la fecha final');
    }

    // Validación: No permitir eventos en el pasado al crear (solo aplica para eventos nuevos)
    if (!id) {
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const currentDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      const currentMinutes = now.getHours() * 60 + now.getMinutes();

      if (dateStart && dateStart < currentDate) {
        issues.push('La fecha inicial no puede estar en el pasado');
      } else if (dateStart === currentDate) {
        slots.forEach((s, i) => {
          if (s.startTime && timeToMinutes(s.startTime) < currentMinutes) {
            const salonLabel = s.salon ? `"${s.salon}"` : `Nº ${i + 1}`;
            issues.push(`La hora de inicio en el salón ${salonLabel} ya pasó`);
          }
        });
      }
    }

    const userId = formData.userId.trim();
    if (!userId) issues.push('Usuario (quien bloquea) es requerido');

    const isMaintenanceMode = isMaintenanceStatus(formData.status);

    if (!isMaintenanceMode) {
      const totalPax = syncEventPaxFromSlots();
      if (!totalPax || totalPax <= 0) issues.push('PAX total debe ser mayor a 0');
      if (formData.paxCompartido === null) issues.push('Tipo PAX: selecciona Compartido, No Compartido o Salón Principal');
    }

    if (!slots.length) issues.push('Debes seleccionar al menos un salón y horario');

    slots.forEach((s, i) => {
      const idx = i + 1;
      const salonLabel = s.salon ? `"${s.salon}"` : `Nº ${idx}`;
      
      if (!s.salon) {
        issues.push(`Debes seleccionar un salón en el horario Nº ${idx}`);
      }
      
      const slotMaintenanceMode = isMaintenanceStatus(s.status || formData.status);

      if (!slotMaintenanceMode) {
        if (!s.pax || Number(s.pax) <= 0) {
          issues.push(`El salón ${salonLabel} debe tener un PAX mayor a 0`);
        }
      }
      
      const slotRange = normalizeSlotDateRange(s, dateStart, dateEnd);
      if (!slotRange.start) issues.push(`Fecha de inicio requerida para el salón ${salonLabel}`);
      if (!slotRange.end) issues.push(`Fecha final requerida para el salón ${salonLabel}`);

      if (slotRange.start && slotRange.end) {
        if (slotRange.start > slotRange.end) {
          issues.push(`La fecha inicial no puede ser mayor a la fecha final para el salón ${salonLabel}`);
        }
        if (dateStart && dateEnd) {
          const eventRange = normalizeSlotDateRange({ dateStart, dateEnd });
          if (slotRange.start < eventRange.start || slotRange.end > eventRange.end) {
            issues.push(`Las fechas del salón ${salonLabel} están fuera del rango general del evento`);
          }
        }
      }

      if (!s.startTime || !isValidClockTime(s.startTime)) {
        issues.push(`Hora de inicio requerida para el salón ${salonLabel}`);
      }
      if (!s.endTime || !isValidClockTime(s.endTime)) {
        issues.push(`Hora de fin requerida para el salón ${salonLabel}`);
      }
      
      if (s.startTime && s.endTime && compareTime(s.endTime, s.startTime) <= 0) {
        issues.push(`La hora de inicio no puede ser mayor o igual a la hora de fin para el salón ${salonLabel}`);
      }
    });

    setValidationErrors(issues);
    return { ok: issues.length === 0, issues };
  }, [formData, slots, syncEventPaxFromSlots, id, salonCapacities]);

  const handleMaintenance = async () => {
    if (saving) return;

    // Validación rápida solo de campos esenciales
    const issues = [];
    const firstSlot = slots[0] || {};
    if (!formData.date.trim()) issues.push('Fecha requerida');
    if (!firstSlot.salon) issues.push('Salón requerido');
    if (!firstSlot.startTime || !isValidClockTime(firstSlot.startTime)) issues.push('Hora de inicio requerida');
    if (!firstSlot.endTime || !isValidClockTime(firstSlot.endTime)) issues.push('Hora de fin requerida');
    if (firstSlot.startTime && firstSlot.endTime && compareTime(firstSlot.endTime, firstSlot.startTime) <= 0) {
      issues.push('La hora de inicio debe ser menor a la hora de fin');
    }
    if (!formData.userId.trim()) issues.push('Usuario (quien bloquea) requerido');

    if (issues.length > 0) {
      showNotification(`Completa: ${issues[0]}${issues.length > 1 ? ` (+${issues.length - 1} pendientes)` : ''}`, 'error');
      return;
    }

    // Revisar conflictos con eventos Confirmado/Pre reserva
    const conflictCheck = conflictService.checkAllSlots(
      slots.map(s => ({ ...s, status: 'Mantenimiento' })),
      comparableEvents,
      id,
      salonConflictDisabled
    );
    const hardConflicts = conflictCheck.filter(r => r.type === 'conflict' && !r.ok);
    if (hardConflicts.length > 0) {
      showNotification(`Conflicto: ${hardConflicts[0].message}`, 'error');
      return;
    }

    setSaving(true);
    try {
      const existingEvent = id ? events.find(ev => String(ev.id) === String(id)) : null;
      const newName = 'MANTENIMIENTO';
      
      setFormData(prev => ({ ...prev, status: 'Mantenimiento', name: newName }));
      const updatedSlots = slots.map(s => ({ ...s, status: 'Mantenimiento' }));
      setSlots(updatedSlots);

      const eventData = {
        ...formData,
        name: newName,
        status: 'Mantenimiento',
        id: id || undefined,
        groupId: existingEvent?.groupId || undefined,
        pax: null,
        slots: updatedSlots,
        mainSalon: updatedSlots.find((s) => s.isPrincipal === true)?.salon || updatedSlots[0]?.salon || formData.salon || '',
        salon: updatedSlots.find((s) => s.isPrincipal === true)?.salon || updatedSlots.map(s => s.salon).join(', ')
      };

      const savedEvent = await handleAddEvent(eventData);

      if (id && existingEvent) {
        await historyService.addDetailed(id, existingEvent, eventData);
      } else {
        await historyService.add(savedEvent.id, 'Mantenimiento programado');
      }

      showNotification('Mantenimiento guardado', 'success');
      setTimeout(handleBack, 1000);
    } catch {
      showNotification('Error al guardar mantenimiento', 'error');
      setSaving(false);
    }
  };

  const handleReleaseMaintenance = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const existingEvent = id ? events.find(ev => String(ev.id) === String(id)) : null;
      const updatedFormData = {
        ...formData,
        status: 'Mantenimiento Realizado',
        name: formData.name === 'MANTENIMIENTO' ? 'MANTENIMIENTO REALIZADO' : formData.name
      };
      const updatedSlots = slots.map(s => ({ ...s, status: 'Mantenimiento Realizado' }));
      
      const eventData = {
        ...updatedFormData,
        id: id || undefined,
        groupId: events.find(ev => String(ev.id) === String(id))?.groupId || undefined,
        pax: formData.pax ? parseInt(formData.pax) : null,
        slots: updatedSlots,
        mainSalon: updatedSlots.find((s) => s.isPrincipal === true)?.salon || updatedSlots[0]?.salon || formData.salon || '',
        salon: updatedSlots.find((s) => s.isPrincipal === true)?.salon || updatedSlots.map(s => s.salon).join(', ')
      };

      const savedEvent = await handleAddEvent(eventData);

      if (id) {
        if (existingEvent) {
          await historyService.addDetailed(id, existingEvent, eventData);
        }
      } else {
        await historyService.add(savedEvent.id, 'Mantenimiento realizado y liberado');
      }

      showNotification('Mantenimiento liberado: salón disponible', 'success');
      setTimeout(handleBack, 1000);
    } catch {
      showNotification('Error al liberar mantenimiento', 'error');
      setSaving(false);
    }
  };

  const handleStepClick = (statusKey) => {
    applyEventStatus(statusKey);
  };

  const handleCancelEventClick = () => {
    if (!id) {
      showNotification('Solo se pueden cancelar eventos existentes', 'error');
      return;
    }
    setConfirmConfig({
      isOpen: true,
      type: 'cancel',
      title: 'Cancelar Reserva',
      message: '¿Deseas cambiar el estado a "Cancelado"?',
      isDanger: true
    });
  };

  const executeCancelEvent = async () => {
    setConfirmConfig(prev => ({ ...prev, isOpen: false }));
    try {
      if (typeof handleUpdateEventStatus === 'function') {
        await handleUpdateEventStatus(id, 'Cancelado');
      } else {
        await eventService.updateStatus(id, 'Cancelado', { applyToGroup: true });
      }
      setFormData(prev => ({ ...prev, status: 'Cancelado' }));
      setSlots(prev => prev.map(slot => ({ ...slot, status: 'Cancelado' })));
      historyService.add(id, 'Estado cambiado a "Cancelado"').catch(() => {});
      showNotification('Evento cancelado');
      setTimeout(handleBack, 1000);
    } catch {
      showNotification('Error al cancelar', 'error');
    }
  };

  const onConfirmAction = () => {
    if (confirmConfig.type === 'cancel') {
      executeCancelEvent();
    }
  };

  const handleOpenAppointments = () => {
    if (!id) {
      showNotification('Guarda la reserva primero para agregar citas', 'error');
      return;
    }
    setShowAppointmentModal(true);
  };

  const handleOpenHistory = () => {
    if (!id) {
      showNotification('Guarda la reserva primero para ver el historial', 'error');
      return;
    }
    setShowHistoryModal(true);
  };

  const handleOpenQuote = () => {
    if (!id) {
      showNotification('Guarda la reserva primero para crear una cotización', 'error');
      return;
    }
    setShowQuoteModal(true);
  };

  const handleQuoteSave = async (quoteData, options = {}) => {
    try {
      setSaving(true);
      const currentEvent = events.find(ev => String(ev.id) === String(id))
        || formData
        || { id, ...formData };
      const previousQuote = currentEvent?.quote || formData.quote || null;
      const quoteChanged = quoteSnapshot(previousQuote) !== quoteSnapshot(quoteData);
      const shouldFollowUp = previousQuote
        && quoteChanged
        && ['Reserva sin Cotizacion', '1er Cotizacion'].includes(currentEvent?.status);
      
      const newStatus = shouldFollowUp
        ? 'Seguimiento'
        : currentEvent?.status === 'Reserva sin Cotizacion'
        ? '1er Cotizacion'
        : (currentEvent?.status || formData.status);

      const updatedEvent = {
        ...formData,
        ...currentEvent,
        id: id || currentEvent.id,
        slots: Array.isArray(slots) && slots.length > 0 ? slots : currentEvent?.slots,
        quote: quoteData,
        status: newStatus
      };

      // Guardar con eventService.saveQuote (atómico rápido) o handleAddEvent para reservas nuevas
      if (typeof eventService?.saveQuote === 'function' && (id || currentEvent.id)) {
        const targetId = id || currentEvent.id;
        await eventService.saveQuote(targetId, quoteData, newStatus);
        if (typeof refreshEvent === 'function') {
          refreshEvent(targetId).catch(() => {});
        } else if (typeof refreshData === 'function') {
          try { refreshData(true); } catch (_) {}
        }
      } else {
        await handleAddEvent(updatedEvent);
      }

      setFormData(prev => ({
        ...prev,
        quote: quoteData,
        status: updatedEvent.status
      }));

      if (quoteChanged) {
        const symbol = quoteData?.currency === 'USD' ? '$' : 'Q';
        const formattedTotal = `${symbol} ${Number(quoteData?.total || 0).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        let logMsg = '';
        if (!previousQuote) {
          logMsg = `Cotización creada (Versión ${quoteData?.version || 1}) • Total: ${formattedTotal}`;
        } else {
          logMsg = `Cotización actualizada (Versión ${quoteData?.version || 1}) • Total: ${formattedTotal}`;
        }

        if (shouldFollowUp) {
          logMsg += ' • Estado cambiado a "Seguimiento"';
        } else if (currentEvent?.status === 'Reserva sin Cotizacion') {
          logMsg += ' • Estado cambiado a "1er Cotizacion"';
        }

        // Historial no bloqueante (desacoplado para evitar colisiones y deadlocks en MariaDB)
        historyService.add(id || currentEvent.id, logMsg).catch(histErr => {
          console.warn('[handleQuoteSave] Advertencia registrando en historial:', histErr);
        });
      }

      setSaving(false);
      showNotification(shouldFollowUp ? 'Cotizacion actualizada. Estado a Seguimiento.' : 'Cotizacion guardada');
      if (!options?.keepOpen) setShowQuoteModal(false);
    } catch (err) {
      showNotification('Error al guardar cotizacion', 'error');
      setSaving(false);
      throw err;
    }
  };

  const handleSave = async () => {
    if (saving) return;

    const existingEvent = id ? events.find(ev => String(ev.id) === String(id)) : null;
    if (existingEvent && isEventSeriesInPast(events, id, pastEventEditGraceDays)) {
      const key = reservationKeyFromEvent(existingEvent);
      if (!pastEventEditAuthorizedKeys.has(key)) {
        showNotification("Evento de fecha pasada bloqueado. Solicita codigo de administrador.", "error");
        return;
      }
    }

    const validation = validateReservationRequiredFields();
    if (!validation.ok) {
      showNotification(`Completa: ${validation.issues[0]}${validation.issues.length > 1 ? ` (+${validation.issues.length - 1} pendientes)` : ''}`, 'error');
      return;
    }

    const conflictCheck = conflictService.checkAllSlots(slots, comparableEvents, id, salonConflictDisabled);
    const blockingConflicts = conflictCheck.filter(r => !r.ok);
    const hardConflicts = blockingConflicts.filter(r => r.type === 'conflict');
    
    if (hardConflicts.length > 0) {
      showNotification(`Conflicto: ${hardConflicts[0].message}`, 'error');
      setSlotConflicts(blockingConflicts);
      return;
    }

    if (blockingConflicts.length > 0) {
      const blockMsg = blockingConflicts[0]?.message || blockingConflicts[0]?.hint || 'Hay conflictos de horario';
      setSlotConflicts(blockingConflicts);
      showNotification(blockMsg, 'error');
      return;
    }

    setSaving(true);
    const isNew = !id;

    try {
      const existingEvent = id ? events.find(ev => String(ev.id) === String(id)) : null;
      const existingSeries = id ? getSeriesForEvent(events, id) : [];
      const moveToFollowUp = id && shouldMoveEditedReservationToSeguimiento(existingEvent, existingSeries, formData, slots);
      const finalStatus = moveToFollowUp ? 'Seguimiento' : formData.status;
      const finalSlots = moveToFollowUp
        ? slots.map(slot => ({
          ...slot,
          status: ['Reserva sin Cotizacion', '1er Cotizacion'].includes(slot.status || existingEvent?.status)
            ? 'Seguimiento'
            : slot.status
        }))
        : slots;
      // Garantizar que exactamente un slot sea el principal al guardar
      const cleanedSlots = (() => {
        const hasPrincipal = finalSlots.some((s) => s.isPrincipal === true);
        if (hasPrincipal) {
          let kept = false;
          return finalSlots.map((s) => {
            if (s.isPrincipal === true) {
              if (kept) return { ...s, isPrincipal: false };
              kept = true;
            }
            return s;
          });
        }
        return finalSlots.map((s, i) => i === 0 ? { ...s, isPrincipal: true } : { ...s, isPrincipal: false });
      })();
      const principalSlot = cleanedSlots.find((s) => s.isPrincipal === true) || cleanedSlots[0];
      const isPrincipalPaxMode = formData.paxCompartido === 'principal' || formData.paxCompartido === 2;
      const resolvedPax = isPrincipalPaxMode
        ? (Number(principalSlot?.pax || formData.pax || 0) || null)
        : (formData.pax ? parseInt(formData.pax, 10) : null);
      const eventData = {
        ...formData,
        status: finalStatus,
        id: id || undefined,
        groupId: existingEvent?.groupId || undefined,
        pax: resolvedPax,
        paxCompartido: (formData.paxCompartido === 'principal' || formData.paxCompartido === 2)
          ? 'principal'
          : formData.paxCompartido,
        paxTipo: (formData.paxCompartido === 'principal' || formData.paxCompartido === 2)
          ? 'principal'
          : (formData.paxCompartido === true ? 'compartido' : 'no_compartido'),
        slots: cleanedSlots,
        mainSalon: principalSlot?.salon || formData.salon || '',
        salon: principalSlot?.salon || cleanedSlots.map(s => s.salon).join(', '),
        ...(!id && resolvedQuote && Array.isArray(resolvedQuote.items) && resolvedQuote.items.length > 0 ? { quote: resolvedQuote } : {})
      };

      // Si es una edición y existen informes activos, verificar granularmente si algún día/informe fue afectado
      if (id) {
        try {
          const infCheck = await checkEventInformes(id);
          if (infCheck?.hasInformes && Array.isArray(infCheck.informes) && infCheck.informes.length > 0) {
            const conflicts = [];
            for (const inf of infCheck.informes) {
              const days = Array.isArray(inf.dias) && inf.dias.length > 0
                ? inf.dias
                : [{
                    id: null,
                    fecha: existingEvent?.date ? String(existingEvent.date).slice(0, 10) : '',
                    salon: existingEvent?.salon || '',
                    menu_nombre: 'Menú programado',
                    horario: `${existingEvent?.startTime || ''} - ${existingEvent?.endTime || ''}`
                  }];

              for (const day of days) {
                // Si el día está vacío de contenido culinario y montajes, se limpiará automáticamente sin interrumpir
                if (day.isEmpty) continue;

                const dayDate = day.fecha;
                const daySalon = (day.salon || existingEvent?.salon || '').trim().toLowerCase();

                // Comprobar si algún slot nuevo tiene exactamente el mismo salón y cubre la fecha
                const matchingNewSlot = cleanedSlots.find(s => {
                  const sStart = String(s.dateStart || formData.date || '').slice(0, 10);
                  const sEnd = String(s.dateEnd || sStart).slice(0, 10);
                  const coversDate = dayDate ? (dayDate >= sStart && dayDate <= sEnd) : true;
                  const sameSalon = daySalon ? (String(s.salon || '').trim().toLowerCase() === daySalon) : true;
                  return coversDate && sameSalon;
                });

                if (!matchingNewSlot) {
                  conflicts.push({
                    informeId: inf.id,
                    diaId: day.id,
                    fecha: dayDate,
                    salon: day.salon || existingEvent?.salon || 'No especificado',
                    menuNombre: day.menu_nombre || 'Servicio programado',
                    horario: day.horario || '',
                    version: inf.version || 1
                  });
                }
              }
            }

            if (conflicts.length > 0) {
              setInformeTransferModal({
                isOpen: true,
                conflicts,
                affectedInformes: conflicts,
                availableSlots: cleanedSlots,
                pendingSave: { eventData, cleanedSlots, moveToFollowUp, isNew }
              });
              setSaving(false);
              return;
            }
          }
        } catch (checkErr) {
          console.warn('[checkEventInformes error]', checkErr);
        }
      }

      await executeSaveReservation(eventData, cleanedSlots, moveToFollowUp, isNew);
    } catch (err) {
      console.error('[handleSave] Error crítico al guardar:', err);
      showNotification(`Error al guardar: ${err?.message || 'Error del servidor'}`, 'error');
      setSaving(false);
    }
  };

  const executeSaveReservation = async (eventData, cleanedSlots, moveToFollowUp, isNew, resolutionsToApply = null) => {
    setSaving(true);
    try {
      // Formatear resoluciones si vienen en formato lista o mapa
      let formattedResolutions = undefined;
      if (Array.isArray(resolutionsToApply)) {
        formattedResolutions = resolutionsToApply;
      } else if (resolutionsToApply && typeof resolutionsToApply === 'object') {
        formattedResolutions = Object.entries(resolutionsToApply).map(([infId, slotIdxStr]) => {
          const slotIdx = Number(slotIdxStr);
          const targetSlot = cleanedSlots[slotIdx];
          return {
            informeId: Number(infId),
            action: slotIdxStr === 'none' ? 'archive' : 'reassign',
            targetSlotId: targetSlot?.id || id,
            targetSalon: targetSlot?.salon || '',
            targetFecha: targetSlot?.dateStart || null,
            targetHorario: targetSlot ? `${targetSlot.startTime || '10:00'} - ${targetSlot.endTime || '12:00'}` : null
          };
        });
      }

      const payload = {
        ...eventData,
        informeResolutions: formattedResolutions
      };

      const savedEvent = await handleAddEvent(payload);
      const newId = savedEvent?.id || id;

      // Actualizar estado local del formulario de inmediato
      if (newId) {
        initializedIdRef.current = newId;
        setCreatedEventId(newId);
        try {
          window.history.replaceState(null, '', `/reserva/${newId}`);
        } catch (navErr) {
          console.warn('[Reserva] Navegación silenciada (bloqueo por extensión de navegador):', navErr);
        }
      }

      const nextFormData = { ...formData, ...eventData, id: newId };
      initialSnapshotRef.current = normalizeReservationSnapshot({ formData: nextFormData, slots: cleanedSlots });
      setFormData(nextFormData);
      setSlots(cleanedSlots);
      setSaving(false);

      // Notificación de éxito asegurada
      showNotification(moveToFollowUp ? 'Cambios guardados. Estado a Seguimiento.' : (isNew ? 'Reserva creada' : 'Cambios guardados'), 'success');

      // Tareas secundarias en segundo plano (completamente aisladas)
      try {
        if (id) {
          const prevEvent = events.find(ev => String(ev.id) === String(id));
          if (prevEvent) historyService.addDetailed(id, prevEvent, eventData).catch(() => {});
        } else if (newId) {
          const leadToLink = urlPv || pvLead?.id;
          if (leadToLink) {
            const clienteInfo = pvLead?.nombreCliente ? ` (${pvLead.nombreCliente})` : '';
            historyService.add(newId, `Reserva creada desde evento asignado #${leadToLink}${clienteInfo}`).catch(() => {});
            api.patch(`/api/posibles-ventas/${leadToLink}`, { eventoId: newId }).catch(() => {});
          } else {
            historyService.add(newId, 'Reserva creada directamente desde el calendario').catch(() => {});
          }
        }
      } catch {}

    } catch (err) {
      // Bloqueo HTTP 409 Conflict: diferenciar choque de salón en tiempo real vs informes desfasados
      if (err?.status === 409 || err?.responseBody?.conflict) {
        const body = err.responseBody || {};
        if (body.code === 'SALON_CONFLICT') {
          if (Array.isArray(body.conflicts)) {
            setSlotConflicts(body.conflicts);
          }
          setSaving(false);
          showNotification(`Conflicto: ${body.message || err.message || 'El salón ya está ocupado en ese horario.'}`, 'error');
          return;
        }
        const backendConflicts = body.conflicts || [];
        setInformeTransferModal({
          isOpen: true,
          conflicts: backendConflicts,
          affectedInformes: backendConflicts,
          availableSlots: body.availableSlots || cleanedSlots,
          pendingSave: { eventData, cleanedSlots, moveToFollowUp, isNew }
        });
        setSaving(false);
        showNotification(err.message || 'Se requiere resolver el destino de los informes activos.', 'warning');
        return;
      }

      console.error('[handleSave] Error crítico al guardar:', err);
      showNotification(`Error al guardar: ${err?.message || 'Error del servidor'}`, 'error');
      setSaving(false);
    }
  };

  const handleConfirmInformeTransfer = async (resolutionsList) => {
    if (!informeTransferModal.pendingSave) return;
    const { eventData, cleanedSlots, moveToFollowUp, isNew } = informeTransferModal.pendingSave;
    setInformeTransferModal(prev => ({ ...prev, isOpen: false }));
    await executeSaveReservation(eventData, cleanedSlots, moveToFollowUp, isNew, resolutionsList);
  };

  const handleProceedWithoutInformeTransfer = async () => {
    if (!informeTransferModal.pendingSave) return;
    const { eventData, cleanedSlots, moveToFollowUp, isNew } = informeTransferModal.pendingSave;
    const conflicts = informeTransferModal.conflicts || [];
    // Descartar y eliminar limpiamente de la tabla de días únicamente los días huérfanos que el usuario decidió no transferir
    const discardResolutions = conflicts.map(c => ({
      informeId: c.informeId,
      diaId: c.diaId,
      action: 'delete_day'
    }));
    setInformeTransferModal(prev => ({ ...prev, isOpen: false }));
    await executeSaveReservation(eventData, cleanedSlots, moveToFollowUp, isNew, discardResolutions);
  };

  const PIPELINE_STEPS = [
    { key: 'Reserva sin Cotizacion', label: '1. Contacto', stageNumber: 1, stageName: 'ETAPA 1' },
    { key: '1er Cotizacion', label: '2. Cotizado', stageNumber: 2, stageName: 'ETAPA 2' },
    { key: 'Seguimiento', label: '3. Seguimiento', stageNumber: 3, stageName: 'ETAPA 3' },
    { key: 'Pre reserva', label: '4. Pre-Reserva', stageNumber: 4, stageName: 'ETAPA 4' },
    { key: 'Confirmado', label: '5. Confirmado', stageNumber: 5, stageName: 'ETAPA 5' }
  ];

  const PIPELINE_MATTE_COLORS = {
    'Reserva sin Cotizacion': '#0284c7', // Azul pizarra mate sobrio (reemplaza celeste brillante #00A3FF)
    '1er Cotizacion': '#007A64',         // Esmeralda corporativo elegante
    'Seguimiento': '#d97706',            // Ámbar cálido mate ejecutivo (reemplaza naranja neón #FF8C00)
    'Pre reserva': '#7c3aed',            // Ciruela / púrpura sobrio (reemplaza fucsia chillante #FF00CC)
    'Confirmado': '#16a34a'              // Verde bosque mate ejecutivo (reemplaza verde lima eléctrico #00CC66)
  };

  const getBentoStatusColor = (statusKey) => {
    return PIPELINE_MATTE_COLORS[statusKey] || STATUS_META[statusKey]?.color || '#007A64';
  };

  const currentIdx = PIPELINE_STEPS.findIndex(s => s.key === formData.status);

  const assignedUser = useMemo(() => {
    return (users || []).find(u => String(u.id) === String(formData.userId)) || null;
  }, [users, formData.userId]);

  const getUserInitials = (name) => {
    if (!name) return 'SE';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  };

  const calculatedJornadas = useMemo(() => {
    if (!formData.date) return 1;
    const end = formData.endDate || formData.date;
    const d1 = new Date(formData.date + 'T00:00:00');
    const d2 = new Date(end + 'T00:00:00');
    const diff = Math.round((d2 - d1) / (1000 * 60 * 60 * 24)) + 1;
    return Math.max(1, isNaN(diff) ? 1 : diff);
  }, [formData.date, formData.endDate]);

  const principalSlot = useMemo(() => {
    return slots.find(s => s.isPrincipal === true) || slots[0] || null;
  }, [slots]);

  const sumaPaxSalones = useMemo(() => {
    return slots.reduce((acc, slot) => acc + Math.max(0, Number(slot?.pax || 0)), 0);
  }, [slots]);

  const formattedHeaderDate = useMemo(() => {
    if (!formData.date) return 'Sin fecha';
    const parts = String(formData.date).split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return formData.date;
  }, [formData.date]);

  const handleConfirmAllSlots = () => {
    setSlots(prev => prev.map(s => ({ ...s, status: 'Confirmado' })));
    setFormData(prev => ({ ...prev, status: 'Confirmado' }));
    toast.success('Todos los salones cambiados a Confirmado');
  };

  const renderStageIcon = (stageNumber) => {
    switch (stageNumber) {
      case 1:
        // Etapa 1: Contacto (usuarios)
        return (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        );
      case 2:
        // Etapa 2: Cotizado (edificio / cotización)
        return (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <rect x="4" y="2" width="16" height="20" rx="2" ry="2" />
            <line x1="9" y1="22" x2="9" y2="18" />
            <line x1="15" y1="22" x2="15" y2="18" />
            <line x1="18" y1="18" x2="6" y2="18" />
            <line x1="8" y1="6" x2="8.01" y2="6" />
            <line x1="16" y1="6" x2="16.01" y2="6" />
            <line x1="12" y1="6" x2="12.01" y2="6" />
            <line x1="8" y1="10" x2="8.01" y2="10" />
            <line x1="12" y1="10" x2="12.01" y2="10" />
            <line x1="16" y1="10" x2="16.01" y2="10" />
          </svg>
        );
      case 3:
        // Etapa 3: Seguimiento (chat / mensaje)
        return (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        );
      case 4:
        // Etapa 4: Pre-Reserva (reloj)
        return (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
        );
      case 5:
      default:
        // Etapa 5: Confirmado (check ✓)
        return (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        );
    }
  };

  if (!pastEventCheckDone) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', width: '100%', background: '#f8fafc' }}>
        <div style={{ fontSize: '13px', color: '#64748b', fontWeight: 600 }}>Verificando...</div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', width: '100%', minWidth: 0, background: isMobileView ? '#f8fafc' : 'transparent', position: 'relative', overflow: isMobileView ? 'hidden' : 'visible' }}>
      {saving && <LoadingSpinner mensaje={!id && !createdEventId ? "Creando reserva..." : "Guardando cambios..."} />}

      {isMobileView ? (
        <ReservationMobileView PIPELINE_STEPS={PIPELINE_STEPS} addSlotRow={addSlotRow} checkingConflicts={checkingConflicts} currentIdx={currentIdx} formData={formData} getDurationHours={getDurationHours} getShiftLabel={getShiftLabel} handleBack={handleBack} handleCancelEventClick={handleCancelEventClick} handleChange={handleChange} handleMaintenance={handleMaintenance} handleOpenAppointments={handleOpenAppointments} handleOpenHistory={handleOpenHistory} handleOpenQuote={handleOpenQuote} handleReleaseMaintenance={handleReleaseMaintenance} handleSave={handleSave} handleSlotChange={handleSlotChange} handleStepClick={handleStepClick} id={id} removeSlotRow={removeSlotRow} salones={salones} saving={saving} setFormData={setFormData} setPrincipalSlot={setPrincipalSlot} setShowMobileMoreMenu={setShowMobileMoreMenu} setSlots={setSlots} showMobileMoreMenu={showMobileMoreMenu} slotConflicts={slotConflicts} slotWarnings={slotWarnings} slots={slots} users={users} validationErrors={validationErrors} />
      ) : (
        <ReservationDesktopView PIPELINE_STEPS={PIPELINE_STEPS} addSlotRow={addSlotRow} applyEventStatus={applyEventStatus} calculatedJornadas={calculatedJornadas} checkingConflicts={checkingConflicts} currentIdx={currentIdx} formData={formData} formattedHeaderDate={formattedHeaderDate} getBentoStatusColor={getBentoStatusColor} handleBack={handleBack} handleCancelEventClick={handleCancelEventClick} handleChange={handleChange} handleConfirmAllSlots={handleConfirmAllSlots} handleMaintenance={handleMaintenance} handleOpenAppointments={handleOpenAppointments} handleOpenHistory={handleOpenHistory} handleOpenQuote={handleOpenQuote} handleReleaseMaintenance={handleReleaseMaintenance} handleSave={handleSave} handleSlotChange={handleSlotChange} handleStepClick={handleStepClick} hasChanges={hasChanges} id={id} principalSlot={principalSlot} removeSlotRow={removeSlotRow} renderStageIcon={renderStageIcon} salones={salones} saving={saving} setFormData={setFormData} setPrincipalSlot={setPrincipalSlot} setSlots={setSlots} slotConflicts={slotConflicts} slotWarnings={slotWarnings} slots={slots} sumaPaxSalones={sumaPaxSalones} users={users} validationErrors={validationErrors} />
      )}


      {showAppointmentModal && id && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(4px)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div onClick={e => e.stopPropagation()}>
            <AppointmentModal eventId={id} eventName={formData.name} onClose={() => setShowAppointmentModal(false)} onSaved={refreshData} />
          </div>
        </div>
      )}

      {showHistoryModal && id && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(4px)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => setShowHistoryModal(false)}>
          <div onClick={e => e.stopPropagation()}>
            <HistoryPanel eventId={id} eventName={formData.name} onClose={() => setShowHistoryModal(false)} />
          </div>
        </div>
      )}

      {showQuoteModal && id && (urlOpenAdvances ? (
        <QuoteModal
          event={{
            ...(events.find(ev => String(ev.id) === String(id)) || { ...formData, id, slots }),
            quote: resolvedQuote
          }}
          eventData={formData}
          slots={slots}
          onClose={() => { setShowQuoteModal(false); }}
          onSave={handleQuoteSave}
          openAdvancesOnMount={true}
          inlineMode={true}
        />
      ) : createPortal(
        <div id="appShell" className="lum-calendar" style={{ position: 'absolute', zIndex: 9999999, top: 0, left: 0 }}>
          <QuoteModal
            event={{
              ...(events.find(ev => String(ev.id) === String(id)) || { ...formData, id, slots }),
              quote: resolvedQuote
            }}
            eventData={formData}
            slots={slots}
            onClose={() => setShowQuoteModal(false)}
            onSave={handleQuoteSave}
          />
        </div>,
        document.body
      ))}

      <ConfirmModal
        isOpen={confirmConfig.isOpen}
        title={confirmConfig.title}
        message={confirmConfig.message}
        isDanger={confirmConfig.isDanger}
        onConfirm={onConfirmAction}
        onCancel={() => setConfirmConfig(prev => ({ ...prev, isOpen: false }))}
      />

      <InformeTransferModal
        isOpen={informeTransferModal.isOpen}
        conflicts={informeTransferModal.conflicts || informeTransferModal.affectedInformes}
        affectedInformes={informeTransferModal.affectedInformes}
        availableSlots={informeTransferModal.availableSlots}
        onConfirm={handleConfirmInformeTransfer}
        onProceedWithoutTransfer={handleProceedWithoutInformeTransfer}
        onCancel={() => setInformeTransferModal(prev => ({ ...prev, isOpen: false }))}
        isSubmitting={saving}
      />
    </div>
  );
}

