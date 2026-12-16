import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import ErrorBoundary from '../../components/ErrorBoundary';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import Legend from './components/Legend';
import eventService from '../../services/eventService';
import salonService from '../../services/salonService';
import { useVersionCheck } from '../../hooks/useVersionCheck';
import authService from '../../services/authService';
import socketService from '../../services/socketService';
import { loadState, saveSettingApi, invalidateStateCache, patchCachedEventGroup } from '../../services/stateService';
import Swal from 'sweetalert2';
import { toast } from '../../utils/toast';

// Caché en memoria para persistencia de datos del CRM entre cambios de layout
let memoryCache = null;

const getBaseEventId = (rawId) => String(rawId || '').trim().replace(/_(s|slot)\d+.*$/, '');

function belongsToReservation(ev, targetId, targetGroupId = null) {
  const eId = String(ev?.id || '').trim();
  const eBase = getBaseEventId(eId);
  const eGroup = String(ev?.groupId || '').trim();
  const tId = String(targetId || '').trim();
  const tBase = getBaseEventId(tId);
  const tGroup = String(targetGroupId || tBase || '').trim();
  if (!eId) return false;
  if (tId && eId === tId) return true;
  if (tBase && (eId === tBase || eBase === tBase)) return true;
  if (tGroup && (eGroup === tGroup || eId === tGroup)) return true;
  return false;
}

function mergeReservationSlots(prevEvents, targetId, incomingSlots, { groupId = null, mergeExistingQuote = true } = {}) {
  const list = Array.isArray(prevEvents) ? prevEvents : [];
  const existingGroup = list.filter(ev => belongsToReservation(ev, targetId, groupId));
  const inheritedQuote = mergeExistingQuote
    ? (existingGroup.find(ev => ev?.quote && Array.isArray(ev.quote.items) && ev.quote.items.length > 0)?.quote
        || existingGroup.find(ev => ev?.quote && typeof ev.quote === 'object')?.quote
        || null)
    : null;

  const remaining = list.filter(ev => !belongsToReservation(ev, targetId, groupId));
  if (!Array.isArray(incomingSlots) || incomingSlots.length === 0) {
    return remaining;
  }

  const normalized = incomingSlots.map(slot => {
    const hasIncomingQuote = slot?.quote && typeof slot.quote === 'object' && (
      (Array.isArray(slot.quote.items) && slot.quote.items.length > 0) || Object.keys(slot.quote).length > 0
    );
    if (!hasIncomingQuote && inheritedQuote) {
      return { ...slot, quote: inheritedQuote };
    }
    return slot;
  });

  return [...remaining, ...normalized];
}

export default function MainLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const isCalendarView = location.pathname === '/calendar' || location.pathname === '/nueva-reserva' || location.pathname.startsWith('/reserva/');
  // Sistema de control de versiones: polling cada 3h, modal obligatorio si hay update
  const { updateState, serverVersion, currentVersion, reload } = useVersionCheck({
    intervalMs: 3 * 60 * 60 * 1000,
  });
  
  const getStartOfWeek = (date) => {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day;
    return new Date(d.setDate(diff));
  };

  const [viewMode, setViewMode] = useState('week');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [customTitle, setCustomTitle] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [roomFilter, setRoomFilter] = useState('all');
  const [sellerFilter, setSellerFilter] = useState(() => {
    return localStorage.getItem('calendar_sellerFilter') || 'all';
  });
  const [loading, setLoading] = useState(true);
  const [isMobile, setIsMobile] = useState(() => {
    return typeof window !== 'undefined' ? window.innerWidth <= 768 : false;
  });

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Siempre iniciar en la semana actual cuando se cambia a vista semanal
  useEffect(() => {
    if (viewMode === 'week') {
      setCurrentDate(new Date());
    }
  }, [viewMode]);

  // Handler para cambio de vista
  const handleViewModeChange = (newMode) => {
    if (newMode === 'week') {
      setCurrentDate(new Date());
    }
    setViewMode(newMode);
  };
  
  const [events, setEvents] = useState([]);
  const [salones, setSalones] = useState([]);
  const [users, setUsers] = useState([]);
  const [occupancyWeeklyOps, setOccupancyWeeklyOps] = useState({});
  const [reminders, setReminders] = useState({});
  const [salonConflictDisabled, setSalonConflictDisabled] = useState([]);
  const [salonCapacities, setSalonCapacities] = useState({});
  const [disabledSalones, setDisabledSalones] = useState([]);

  async function loadInitialData(useCache = true) {
    if (useCache && memoryCache) {
      setEvents(memoryCache.events);
      setSalones(memoryCache.salones);
      setUsers(memoryCache.users);
      setOccupancyWeeklyOps(memoryCache.occupancyWeeklyOps);
      setReminders(memoryCache.reminders);
      setSalonConflictDisabled(memoryCache.salonConflictDisabled || []);
      setSalonCapacities(memoryCache.salonCapacities || {});
      setDisabledSalones(memoryCache.disabledSalones || []);
      setLoading(false);
      // Cargar del servidor en segundo plano de forma silenciosa
      loadInitialDataFromServer(true);
      return;
    }
    await loadInitialDataFromServer(false);
  }

  async function loadInitialDataFromServer(isBackground) {
    try {
      // Solo mostrar pantalla de carga en la primera carga (no en recargas silenciosas)
      if (!isBackground) {
        setLoading(true);
      }
      
      // Una única petición combinada en lugar de 3 consultas redundantes a /api/state
      const [stateRes, usersData] = await Promise.all([
        loadState().catch(() => ({})),
        authService.getLoginUsers().catch(() => [])
      ]);
      
      const eventsData = stateRes?.events || [];
      const salonesData = stateRes?.salones || [];
      const stateUsers = stateRes?.users || [];
      // Usar stateUsers (datos completos con goalTiers, salesTargetEnabled, etc.)
      // en lugar de usersData del endpoint de login que solo trae columnas básicas
      const loadedUsers = stateUsers.length > 0 ? stateUsers : usersData;
      const loadedOps = (stateRes?.occupancyWeeklyOps && typeof stateRes.occupancyWeeklyOps === 'object') 
        ? stateRes.occupancyWeeklyOps 
        : {};
      const loadedReminders = stateRes?.reminders || {};
      const loadedNoConflict = Array.isArray(stateRes?.salonConflictDisabled) ? stateRes.salonConflictDisabled : [];
      const loadedCapacities = (stateRes?.salonCapacities && typeof stateRes.salonCapacities === 'object') ? stateRes.salonCapacities : {};
      const loadedDisabledSalones = Array.isArray(stateRes?.disabledSalones) ? stateRes.disabledSalones : [];

      memoryCache = {
        events: eventsData,
        salones: salonesData,
        users: loadedUsers,
        occupancyWeeklyOps: loadedOps,
        reminders: loadedReminders,
        salonConflictDisabled: loadedNoConflict,
        salonCapacities: loadedCapacities,
        disabledSalones: loadedDisabledSalones
      };

      setEvents(eventsData);
      setSalones(salonesData);
      setUsers(loadedUsers);
      setOccupancyWeeklyOps(loadedOps);
      setReminders(loadedReminders);
      setSalonConflictDisabled(loadedNoConflict);
      setSalonCapacities(loadedCapacities);
      setDisabledSalones(loadedDisabledSalones);
    } catch (err) {
      console.error('Error cargando datos:', err);
    } finally {
      // Solo ocultar el indicador si estabamos en carga foreground
      if (!isBackground) {
        setLoading(false);
      } else {
        setLoading(false);
      }
    }
  }

  const fullReloadTimerRef = useRef(null);
  const eventSyncTimersRef = useRef(new Map());

  const applyEventsUpdate = useCallback((updater) => {
    setEvents(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (memoryCache) {
        memoryCache = { ...memoryCache, events: next };
      }
      return next;
    });
  }, []);

  const refreshEvent = useCallback(async (eventId) => {
    const rawId = String(eventId || '').trim();
    if (!rawId) return null;
    try {
      const res = await eventService.getReservation(rawId);
      const slots = Array.isArray(res?.expandedEvents) ? res.expandedEvents : (res?.event ? [res.event] : []);
      if (slots.length > 0) {
        applyEventsUpdate(prev => mergeReservationSlots(prev, rawId, slots, {
          groupId: res?.groupId || res?.baseId || rawId,
          mergeExistingQuote: false
        }));
      }
      return res?.event || slots[0] || null;
    } catch (err) {
      if (Number(err?.status) === 404) {
        applyEventsUpdate(prev => mergeReservationSlots(prev, rawId, null));
        patchCachedEventGroup(rawId, null);
      }
      return null;
    }
  }, [applyEventsUpdate]);

  const scheduleEventRefresh = useCallback((eventId) => {
    const key = getBaseEventId(eventId);
    if (!key) return;
    const prevTimer = eventSyncTimersRef.current.get(key);
    if (prevTimer) clearTimeout(prevTimer);
    const t = setTimeout(() => {
      eventSyncTimersRef.current.delete(key);
      refreshEvent(key);
    }, 220);
    eventSyncTimersRef.current.set(key, t);
  }, [refreshEvent]);

  const scheduleFullStateReload = useCallback(() => {
    if (fullReloadTimerRef.current) clearTimeout(fullReloadTimerRef.current);
    fullReloadTimerRef.current = setTimeout(() => {
      fullReloadTimerRef.current = null;
      invalidateStateCache();
      loadInitialDataFromServer(true);
    }, 650);
  }, []);

  useEffect(() => {
    if (!authService.getCurrentUser()) {
      memoryCache = null; // Limpiar caché en desautenticación
      navigate('/login', { replace: true });
      return undefined;
    }

    socketService.connect();

    loadInitialData(true);

    // Re-cargar el state cuando saveState() emite el evento entity:changed local.
    const handleStateChanged = (e) => {
      if (e?.detail?.entity === 'state') {
        scheduleFullStateReload();
      }
    };
    window.addEventListener('entity:changed', handleStateChanged);

    const handleIncrementalSocket = (payload = {}) => {
      const entityType = String(payload?.type || payload?.entity || '').toLowerCase();
      const action = String(payload?.action || '').toLowerCase();
      const targetId = payload?.baseId || payload?.id || payload?.eventId || payload?.eventoId || '';

      // Actualizaciones de eventos / cotizaciones / estatus: sincronizar solo esa reservación (~5 KB) sin bajar /api/state
      if (['events', 'quote', 'evento_status'].includes(entityType) && targetId) {
        if (action === 'deleted') {
          applyEventsUpdate(prev => mergeReservationSlots(prev, targetId, null, { groupId: payload?.groupId || null }));
          patchCachedEventGroup(targetId, null, { groupId: payload?.groupId || null });
          return;
        }
        if (entityType === 'evento_status' && payload?.status) {
          applyEventsUpdate(prev => prev.map(ev =>
            belongsToReservation(ev, targetId, payload?.groupId || null) ? { ...ev, status: payload.status } : ev
          ));
          return;
        }
        scheduleEventRefresh(targetId);
        return;
      }

      // Historial, recordatorios, checklists y anticipos ya tienen endpoints atómicos propios; no forzar recarga de 45 MB del calendario
      if (entityType === 'history' || entityType === 'reminders' || entityType === 'eventchecklists' || entityType === 'advances') {
        return;
      }

      // Cambios globales (usuarios, salones, configuraciones): recarga única con debounce
      scheduleFullStateReload();
    };

    const unsubscribeState = socketService.on('state-updated', handleIncrementalSocket);
    const unsubscribeEntity = socketService.on('entity:changed', handleIncrementalSocket);
    const syncTimers = eventSyncTimersRef.current;

    return () => {
      window.removeEventListener('entity:changed', handleStateChanged);
      unsubscribeState();
      unsubscribeEntity();
      if (fullReloadTimerRef.current) clearTimeout(fullReloadTimerRef.current);
      syncTimers.forEach(t => clearTimeout(t));
      syncTimers.clear();
    };
  }, [navigate, applyEventsUpdate, scheduleEventRefresh, scheduleFullStateReload]);

  // Auto-filtrar por el usuario actual al entrar al calendario
  useEffect(() => {
    const currentUser = authService.getCurrentUser();
    if (currentUser?.id) {
      const role = String(currentUser.role || '').trim().toLowerCase();
      const saved = localStorage.getItem('calendar_sellerFilter');

      if (!saved) {
        // Primera vez: auto-filtrar solo para no-admins
        if (role !== 'admin') {
          setSellerFilter(currentUser.id);
        }
      } else if (role !== 'admin' && saved !== currentUser.id && saved !== 'all') {
        // Un vendedor diferente inició sesión y el filtro guardado era para otro usuario específico
        // Reajustar a sus propios eventos
        setSellerFilter(currentUser.id);
      }
      // Para admin: respetar siempre el filtro guardado (ya se inicializó desde useState)
      // Para no-admin con filtro 'all' o su propio ID: respetar el filtro guardado
    }
  }, []);

  // Guardar el filtro de vendedor en localStorage cuando cambie
  useEffect(() => {
    localStorage.setItem('calendar_sellerFilter', sellerFilter);
  }, [sellerFilter]);

  const handleAddEvent = async (eventData) => {
    try {
      const isEditing = !!eventData.id;
      let savedEvent;
      
      if (isEditing) {
        savedEvent = await eventService.update(eventData.id, eventData);
      } else {
        savedEvent = await eventService.create(eventData);
      }

      // Actualizar memoria local y caché de forma incremental conservando la cotización previa si no venía en el payload
      if (savedEvent) {
        const expandedFromSaved = Array.isArray(savedEvent._allExpanded) ? savedEvent._allExpanded : [savedEvent];
        const targetId = savedEvent.id || eventData.id;
        const gid = savedEvent.groupId || targetId;
        applyEventsUpdate(prev => mergeReservationSlots(prev, targetId, expandedFromSaved, {
          groupId: gid,
          mergeExistingQuote: isEditing && !eventData?.isQuoteOnly
        }));
      }

      return savedEvent;
    } catch (err) {
      console.error('Error guardando evento:', err);
      toast('Error al guardar el evento');
      throw err;
    }
  };

  const handleDeleteEvent = async (eventId) => {
    try {
      // Optimistic: quitar del estado local inmediatamente
      applyEventsUpdate(prev => mergeReservationSlots(prev, eventId, null));
      await eventService.delete(eventId);
    } catch (err) {
      console.error('Error eliminando evento:', err);
      toast('Error al eliminar el evento');
      // Revertir trayendo solo esa reserva si falló
      refreshEvent(eventId);
    }
  };

  const handleUpdateEventStatus = async (eventId, status) => {
    try {
      // Optimistic: actualizar estado en memoria inmediatamente en toda la serie del evento
      applyEventsUpdate(prev => prev.map(e =>
        belongsToReservation(e, eventId) ? { ...e, status } : e
      ));
      // Usar el endpoint PATCH atómico dedicado (actualiza todos los slots del grupo sin bajar /api/state)
      await eventService.updateStatus(eventId, status, { applyToGroup: true });
    } catch (err) {
      console.error('Error actualizando estado:', err);
      const conflictMsg = err?.data?.message || err?.message || 'Error al actualizar el estado';
      toast(conflictMsg);
      // Revertir trayendo únicamente esa reserva
      refreshEvent(eventId);
      throw err;
    }
  };

  const handleUpdateOccupancyOps = async (weekIso, dayIso, values) => {
    const weekKey = String(weekIso || '').trim();
    const dayKey = String(dayIso || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(weekKey) || !/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) return;

    const currentWeek = (occupancyWeeklyOps && occupancyWeeklyOps[weekKey]) || {};
    const currentDay = currentWeek[dayKey] || { breakfasts: 0, rooms: 0 };
    const breakfasts = Math.max(0, Math.floor(Number(values?.breakfasts ?? currentDay.breakfasts ?? 0)));
    const rooms = Math.max(0, Math.floor(Number(values?.rooms ?? currentDay.rooms ?? 0)));
    const nextOps = {
      ...(occupancyWeeklyOps || {}),
      [weekKey]: {
        ...currentWeek,
        [dayKey]: { breakfasts, rooms }
      }
    };

    setOccupancyWeeklyOps(prev => ({
      ...(prev || {}),
      [weekKey]: {
        ...((prev && prev[weekKey]) || {}),
        [dayKey]: { breakfasts, rooms }
      }
    }));

    try {
      await saveSettingApi('occupancyWeeklyOps', nextOps);
    } catch (err) {
      console.error('Error guardando occupancyOps:', err);
    }
  };

  const dateRangeLabel = useMemo(() => {
    const options = { day: 'numeric', month: 'short' };
    
    if (viewMode === 'day') {
      return currentDate.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
    } else if (viewMode === 'timeline') {
      const weekday = currentDate.toLocaleDateString('es-ES', { weekday: 'short' });
      const day = currentDate.getDate();
      const month = currentDate.toLocaleDateString('es-ES', { month: 'short' });
      const year = currentDate.getFullYear();
      const cap = (str) => str.charAt(0).toUpperCase() + str.slice(1).replace('.', '');
      return `${cap(weekday)} ${day} ${cap(month)} ${year}`;
    } else if (viewMode === 'week') {
      const d = new Date(currentDate);
      const day = d.getDay();
      const diff = d.getDate() - day;
      const start = new Date(d.setDate(diff));
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      
      const sDay = start.getDate();
      const sMonth = start.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
      const eDay = end.getDate();
      const eMonth = end.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
      const year = end.getFullYear();

      const target = new Date(start.valueOf());
      const dayNr = (start.getDay() + 6) % 7;
      target.setDate(target.getDate() - dayNr + 3);
      const firstThursday = target.valueOf();
      target.setMonth(0, 1);
      if (target.getDay() !== 4) {
        target.setMonth(0, 1 + ((4 - target.getDay()) + 7) % 7);
      }
      const weekNum = 1 + Math.ceil((firstThursday - target) / 604800000);

      return `${sDay} ${sMonth} — ${eDay} ${eMonth} ${year} S${weekNum}`;
    } else if (viewMode === 'year') {
      return currentDate.getFullYear().toString();
    } else if (viewMode === 'agenda') {
      return `Agenda - ${currentDate.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}`.toUpperCase();
    } else {
      return currentDate.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }).toUpperCase();
    }
  }, [currentDate, viewMode]);

  const handleGoToday = () => {
    setCurrentDate(new Date());
  };

  const handlePrev = () => {
    const newDate = new Date(currentDate);
    if (viewMode === 'day' || viewMode === 'timeline') newDate.setDate(newDate.getDate() - 1);
    else if (viewMode === 'week') newDate.setDate(newDate.getDate() - 7);
    else if (viewMode === 'year') newDate.setFullYear(newDate.getFullYear() - 1);
    else newDate.setMonth(newDate.getMonth() - 1);
    setCurrentDate(newDate);
  };

  const handleNext = () => {
    const newDate = new Date(currentDate);
    if (viewMode === 'day' || viewMode === 'timeline') newDate.setDate(newDate.getDate() + 1);
    else if (viewMode === 'week') newDate.setDate(newDate.getDate() + 7);
    else if (viewMode === 'year') newDate.setFullYear(newDate.getFullYear() + 1);
    else newDate.setMonth(newDate.getMonth() + 1);
    setCurrentDate(newDate);
  };

  return (
    <div className="app lum-calendar" id="appShell" style={{ position: 'relative', minHeight: '100vh' }}>
      <Sidebar events={events} users={users} reminders={reminders} />
      
      <div className="lum-main" style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        {isCalendarView && !isMobile && (
          <>
            <Topbar 
              viewMode={viewMode} 
              setViewMode={handleViewModeChange} 
              dateLabel={customTitle || dateRangeLabel}
              currentDate={currentDate}
              setCurrentDate={setCurrentDate}
              onToday={handleGoToday}
              onPrev={handlePrev}
              onNext={handleNext}
              statusFilter={statusFilter}
              setStatusFilter={setStatusFilter}
              isCalendarView={isCalendarView}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              roomFilter={roomFilter}
              setRoomFilter={setRoomFilter}
              salones={salones}
              sellerFilter={sellerFilter}
              setSellerFilter={setSellerFilter}
              users={users}
            />
            {viewMode !== 'timeline' && (
              <Legend 
                statusFilter={statusFilter}
                setStatusFilter={setStatusFilter}
                events={events}
                currentDate={currentDate}
                viewMode={viewMode}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                roomFilter={roomFilter}
                setRoomFilter={setRoomFilter}
                sellerFilter={sellerFilter}
                setSellerFilter={setSellerFilter}
                onResetFilters={() => {
                  setStatusFilter('all');
                  setRoomFilter('all');
                  setSellerFilter('all');
                  setSearchQuery('');
                }}
              />
            )}
          </>
        )}
        
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'auto', position: 'relative' }}>
          {/* Subtle top indicator bar (fixed to the absolute top of the browser viewport) */}
          {loading && (
            <div style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              height: '3px',
              background: 'linear-gradient(90deg, #18c5bc 0%, #0c7f7b 50%, #18c5bc 100%)',
              backgroundSize: '200% 100%',
              animation: 'loadingProgress 1.5s infinite linear',
              zIndex: 10000,
              pointerEvents: 'none'
            }} />
          )}

          <ErrorBoundary>
            <Outlet context={{ 
              viewMode, 
              setViewMode,
              currentDate, 
              setCurrentDate,
              customTitle, 
              setCustomTitle,
              events, 
              salones,
              users,
              handleAddEvent,
              handleDeleteEvent,
              handleUpdateEventStatus,
              refreshData: loadInitialData,
              refreshEvent,
              loadingData: loading,
              statusFilter,
              setStatusFilter,
              searchQuery,
              setSearchQuery,
              roomFilter,
              setRoomFilter,
              sellerFilter,
              setSellerFilter,
              occupancyWeeklyOps,
              handleUpdateOccupancyOps,
              salonConflictDisabled,
              salonCapacities,
              disabledSalones,
              isMobile
            }} />
          </ErrorBoundary>
        </div>
      </div>
      
      <div className="toast" id="toast" aria-live="polite"></div>

    </div>
  );
}
