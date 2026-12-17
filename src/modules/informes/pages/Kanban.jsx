import { useEffect, useState, useCallback, useMemo, useContext, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { exportSheetsToExcel } from '../../../utils/excelUtils';
import { fetchEvents, fetchEventById, fetchWeeklyServices, getTareasSemanaMerged, getTareaSemanalById } from '../services/api.js';
import EventCard from '../components/EventCard.jsx';
import { useDataSyncMulti } from '../../../hooks/useDataSync.js';
import { useSocket } from '../context/SocketContext.jsx';
import { InformeActionsContext } from '../components/ReportsLayout.jsx';
import { IconGrid, IconTag, IconBuilding, IconCheckCircle, IconClock, IconAlertCircle, IconX, IconPrinter, IconFileText, IconDownload, IconClipboardList } from '../components/Icons.jsx';
import LoadingSpinner from '../../../components/LoadingSpinner';
import SettingsChecklist from '../../settings/SettingsChecklist';
import WeeklyTasks from '../components/WeeklyTasks.jsx';
import { dayNames, statusMap, formatDateShort, toLocalIsoDate, fmtTime, getEventGroupId, getServiceCounts } from './kanban/kanbanUtils';
import { buildPrintHtmlDoc, exportToPdfDoc } from './kanban/kanbanExport';
import KanbanMobileView from './kanban/KanbanMobileView';
import KanbanTableView from './kanban/KanbanTableView';

const kanbanMemoryCache = {};

export default function Kanban() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { setInformeActions } = useContext(InformeActionsContext) || {};
  const { onEvent } = useSocket() || {};

  const [mobileSearch, setMobileSearch] = useState('');
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);

  // Función para obtener la fecha inicial (URL param > localStorage > hoy)
  const getInitialDate = () => {
    const dateParam = searchParams.get('date');
    if (dateParam) return dateParam;
    const saved = localStorage.getItem('kanban_selectedDate');
    return saved || new Date().toLocaleDateString('en-CA');
  };

  const getInitialMobileDayIndex = () => {
    const savedIdx = localStorage.getItem('kanban_mobileDayIndex');
    if (savedIdx !== null) return parseInt(savedIdx, 10);
    return (new Date().getDay() + 6) % 7;
  };

  const [events, setEvents] = useState([]);
  const [eventsTotal, setEventsTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [selectedDate, setSelectedDate] = useState(getInitialDate());
  const [filterExiting, setFilterExiting] = useState(false);
  const [eventoResaltado, setEventoResaltado] = useState(null);
  const [mobileDayIndex, setMobileDayIndex] = useState(getInitialMobileDayIndex());
  const [isMobileView, setIsMobileView] = useState(() => (typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false));
  const [pdfLoading, setPdfLoading] = useState(false);
  const [expandedRows, setExpandedRows] = useState(new Set());
  const [weeklyServices, setWeeklyServices] = useState([]);
  const [weeklyTasks, setWeeklyTasks] = useState([]);
  const [taskCounts, setTaskCounts] = useState({});
  const [targetEventId, setTargetEventId] = useState(null);
  const [highlightTareaId, setHighlightTareaId] = useState(() => searchParams.get('highlightTarea') || null);

  const toggleRow = (id) => {
    setExpandedRows(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const getMonday = (dateStr) => {
    const d = new Date(dateStr + 'T12:00:00');
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    d.setDate(diff);
    return toLocalIsoDate(d);
  };

  const handlePrevWeek = () => {
    const d = new Date(selectedDate + 'T12:00:00');
    d.setDate(d.getDate() - 7);
    setSelectedDate(getMonday(toLocalIsoDate(d)));
  };

  const handleNextWeek = () => {
    const d = new Date(selectedDate + 'T12:00:00');
    d.setDate(d.getDate() + 7);
    setSelectedDate(getMonday(toLocalIsoDate(d)));
  };

  const handlePrevDay = () => {
    setMobileDayIndex(prev => (prev > 0 ? prev - 1 : 6));
  };

  const handleNextDay = () => {
    setMobileDayIndex(prev => (prev < 6 ? prev + 1 : 0));
  };

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    setIsMobileView(mq.matches);
    const handler = (e) => setIsMobileView(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Guardar fecha seleccionada en localStorage
  useEffect(() => {
    if (selectedDate) {
      localStorage.setItem('kanban_selectedDate', selectedDate.slice(0, 10));
    }
  }, [selectedDate]);

  // Guardar mobileDayIndex seleccionado en localStorage
  useEffect(() => {
    localStorage.setItem('kanban_mobileDayIndex', String(mobileDayIndex));
  }, [mobileDayIndex]);

  // Efecto para resaltar evento o tarea desde notificación y sincronizar pestaña viewMode
  useEffect(() => {
    const vmParam = searchParams.get('viewMode');
    if (vmParam && ['kanban', 'tabla', 'tareas'].includes(vmParam)) {
      setViewMode(vmParam);
    }

    const highlightEventoId = searchParams.get('highlightEvento');
    const paramHighlightTarea = searchParams.get('highlightTarea');
    const fechaParam = searchParams.get('fecha');

    if (!highlightEventoId && !paramHighlightTarea && !fechaParam) return;
    
    let scrollTimer;
    let clearTimer;

    const handleHighlight = async () => {
      let targetDate = fechaParam || null;

      if (!targetDate && paramHighlightTarea) {
        try {
          const t = await getTareaSemanalById(paramHighlightTarea);
          if (t?.fecha_tarea) {
            targetDate = String(t.fecha_tarea).slice(0, 10);
          }
        } catch { /* ignore */ }
      }

      if (paramHighlightTarea) {
        setHighlightTareaId(paramHighlightTarea);
      }

      if (highlightEventoId) {
        const evento = events.find(e => String(e.Idocupacion) === String(highlightEventoId));
        if (evento && !targetDate) {
          targetDate = (evento.FechaEvento || evento.displayDate || '').slice(0, 10);
        } else if (!targetDate) {
          try {
            const eventData = await fetchEventById(highlightEventoId);
            if (eventData && (eventData.FechaEvento || eventData.fecha)) {
              targetDate = String(eventData.FechaEvento || eventData.fecha || '').slice(0, 10);
            }
          } catch { /* ignore */ }
        }
        setEventoResaltado(highlightEventoId);
      }
      
      if (targetDate) {
        setSelectedDate(targetDate);

        // Sincronizar automáticamente el carrusel de días móviles al día correspondiente
        try {
          const d = new Date(targetDate + 'T12:00:00');
          const day = d.getDay();
          const dayIdx = day === 0 ? 6 : day - 1;
          setMobileDayIndex(dayIdx);
        } catch (err) {
          console.warn('[Kanban] Error al calcular el index móvil del día:', err);
        }
        
        if (highlightEventoId) {
          scrollTimer = setTimeout(() => {
            const elemento = document.getElementById(`evento-${highlightEventoId}`);
            if (elemento) {
              elemento.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          }, 500);
        }
      }
      
      // Quitar el resaltado y limpiar parámetros después de 8 segundos (dando margen a cargas en red móvil)
      clearTimer = setTimeout(() => {
        setEventoResaltado(null);
        const newParams = new URLSearchParams(searchParams);
        newParams.delete('highlightEvento');
        newParams.delete('highlightTarea');
        newParams.delete('fecha');
        newParams.delete('comentarioId');
        newParams.delete('notaId');
        setSearchParams(newParams, { replace: true });
      }, 8000);
    };
    
    handleHighlight();
    return () => {
      clearTimeout(scrollTimer);
      clearTimeout(clearTimer);
    };
  }, [searchParams, events]);

  const [viewMode, setViewMode] = useState(() => {
    const vm = searchParams.get('viewMode');
    if (vm && ['kanban', 'tabla', 'tareas'].includes(vm)) return vm;
    return 'kanban';
  });
  const currentUser = (() => {
    try {
      const raw = localStorage.getItem('user');
      if (!raw) return null;
      const u = JSON.parse(raw);
      const r = String(u.role || '').trim().toLowerCase();
      let rol = r;
      if (r === 'admin') rol = 'Admin';
      else if (r === 'frontoffice' || r === 'front_office' || r === 'recepcionista') rol = 'FrontOffice';
      else if (r === 'vendedor' || r === 'sales') rol = 'Vendedor';
      else if (r === 'coordinador') rol = 'Coordinador';
      else if (r === 'eventos') rol = 'Eventos';
      return { ...u, rol };
    } catch { return null; }
  })();
  const filterStatus = searchParams.get('status');
  const filterTipo = searchParams.get('tipo');
  const filterSalon = searchParams.get('salon');
  const filterAlertas = searchParams.get('alertas');
  const hasFilter = filterStatus || filterTipo || filterSalon || filterAlertas;

  const loadEvents = useCallback(() => {
    // Si ya tenemos tarjetas en memoria para esta fecha, NO bloquear con pantalla de carga
    const cached = kanbanMemoryCache[selectedDate];
    if (cached && cached.length > 0) {
      setEvents(cached);
      setEventsTotal(cached.length);
      setLoading(false);
    } else {
      setLoading(true);
    }

    fetchEvents(selectedDate)
      .then((eventsData) => {
        const mapped = (eventsData || []).map(e => {
          const fecha = String(e.FechaEvento || '').slice(0, 10);
          const d = new Date(fecha + 'T12:00:00');
          return {
            ...e,
            displayDate: fecha,
            cant_desayunos: Number(e.cant_desayunos) || 0,
            cant_refacciones_am: Number(e.cant_refacciones_am) || 0,
            cant_almuerzos: Number(e.cant_almuerzos) || 0,
            cant_refacciones_pm: Number(e.cant_refacciones_pm) || 0,
            cant_cenas: Number(e.cant_cenas) || 0,
            dayIndex: d.getDay(),
            dayLabel: `${dayNames[d.getDay()]} ${fecha}`,
          };
        });

        kanbanMemoryCache[selectedDate] = mapped;
        setEvents(mapped);
        setEventsTotal(mapped.length);
      })
      .catch((err) => setError(err.message || 'Error desconocido'))
      .finally(() => setLoading(false));
  }, [selectedDate]);

  const loadWeeklyTasks = useCallback(() => {
    const monday = getMonday(selectedDate);
    // Filtrar por usuario/equipo para que el contador del badge en EventCard
    // muestre solo las tareas que de verdad puede ver el usuario actual
    // (si no, "tareas pendientes" incluye tareas de otros equipos que no
    // aparecen al hacer click, causando confusión).
    const params = {};
    if (currentUser?.id) params.usuario_id = currentUser.id;
    if (currentUser?.teamId) params.equipo_id = currentUser.teamId;
    getTareasSemanaMerged(monday, params)
      .then(setWeeklyTasks)
      .catch(() => {});
  }, [selectedDate, currentUser?.id, currentUser?.teamId]);

  useEffect(() => {
    loadEvents();
    loadWeeklyTasks();
  }, [loadEvents, loadWeeklyTasks]);

  // Cargar servicios semanales con desglose por fecha
  useEffect(() => {
    fetchWeeklyServices(selectedDate)
      .then(data => setWeeklyServices(data))
      .catch(() => { /* fallback: usar datos de eventos */ });
  }, [selectedDate]);

  const loadEventsRef = useRef(loadEvents);
  useEffect(() => {
    loadEventsRef.current = loadEvents;
  }, [loadEvents]);

  useDataSyncMulti(['evento_status', 'evento', 'informe', 'informes', 'tarea_semanal', 'tarea_evento'], () => {
    Object.keys(kanbanMemoryCache).forEach((k) => delete kanbanMemoryCache[k]);
    loadEventsRef.current?.();
    loadWeeklyTasks();
  });

  useEffect(() => {
    if (typeof onEvent !== 'function') return;
    const offReassigned = onEvent('informe:reassigned', () => {
      Object.keys(kanbanMemoryCache).forEach((k) => delete kanbanMemoryCache[k]);
      loadEventsRef.current?.();
    });
    const offStateUpdated = onEvent('state-updated', (payload) => {
      if (payload?.type === 'informes' || payload?.type === 'informe') {
        Object.keys(kanbanMemoryCache).forEach((k) => delete kanbanMemoryCache[k]);
        loadEventsRef.current?.();
      }
    });
    return () => {
      if (typeof offReassigned === 'function') offReassigned();
      if (typeof offStateUpdated === 'function') offStateUpdated();
    };
  }, [onEvent]);

  const taskCountsMap = useMemo(() => {
    const map = {};
    if (Array.isArray(weeklyTasks)) {
      weeklyTasks.forEach(t => {
        if (t.completada) return;
        const key = String(t.id_ocupacion || '');
        if (key) {
          map[key] = (map[key] || 0) + 1;
        }
      });
    }
    return map;
  }, [weeklyTasks]);

  const selectedDateObj = new Date(selectedDate + 'T12:00:00');
  const fallbackDate = isNaN(selectedDateObj.getTime()) ? new Date() : selectedDateObj;
  const day = fallbackDate.getDay();
  const diff = fallbackDate.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(fallbackDate);
  monday.setDate(diff);

  const weekMeta = useMemo(() => {
    const sun = new Date(monday);
    sun.setDate(monday.getDate() + 6);

    const getWeekNum = (date) => {
      const target = new Date(date.valueOf());
      const dayNr = (date.getDay() + 6) % 7;
      target.setDate(target.getDate() - dayNr + 3);
      const firstThursday = target.valueOf();
      target.setMonth(0, 1);
      if (target.getDay() !== 4) {
        target.setMonth(0, 1 + ((4 - target.getDay()) + 7) % 7);
      }
      return 1 + Math.ceil((firstThursday - target) / 604800000);
    };

    const wNum = getWeekNum(monday);
    const mes1 = monday.toLocaleDateString('es-ES', { month: 'long' });
    const mes2 = sun.toLocaleDateString('es-ES', { month: 'long' });
    const anio1 = monday.getFullYear();
    const anio2 = sun.getFullYear();

    const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
    const mesCap1 = cap(mes1);
    const mesCap2 = cap(mes2);

    const mesLabel = (mes1 === mes2 && anio1 === anio2)
      ? `${mesCap1.toUpperCase()} ${anio1}`
      : `${mesCap1.toUpperCase()} - ${mesCap2.toUpperCase()} ${anio2}`;

    const rangoSemana = (mes1 === mes2 && anio1 === anio2)
      ? `Semana ${wNum} • Del ${monday.getDate()} al ${sun.getDate()} de ${mes1} de ${anio1}`
      : `Semana ${wNum} • Del ${monday.getDate()} de ${mes1} al ${sun.getDate()} de ${mes2} de ${anio2}`;

    return { weekNumber: wNum, mesLabel, rangoSemana, monday, sunday: sun };
  }, [monday]);

  const columns = dayNames.map((name, index) => {
    const currentDay = new Date(monday);
    currentDay.setDate(monday.getDate() + index);
    const formattedHeader = isMobileView
      ? currentDay.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })
      : currentDay.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    const yyyy = currentDay.getFullYear();
    const mm = String(currentDay.getMonth() + 1).padStart(2, '0');
    const dd = String(currentDay.getDate()).padStart(2, '0');
    const isoDate = `${yyyy}-${mm}-${dd}`;
    const realDayIndex = currentDay.getDay();
    return { dayIndex: realDayIndex, name: formattedHeader, isoDate, items: events.filter((e) => e.dayIndex === realDayIndex) };
  });

  const filteredColumns = columns.map((col) => ({
    ...col,
    items: col.items.filter((e) => {
      if (filterStatus && e.Estatuscotizacion !== Number(filterStatus)) return false;
      if (filterTipo && e.TipoEvento !== filterTipo) return false;
      if (filterSalon && e.Salon !== filterSalon) return false;
      if (filterAlertas && !(e.tiene_alertas == 1 || e.tiene_alertas === true)) return false;
      if (mobileSearch && mobileSearch.trim()) {
        const q = mobileSearch.toLowerCase().trim();
        const match = (e.Institucion || '').toLowerCase().includes(q) ||
                      (e.Salon || '').toLowerCase().includes(q) ||
                      (e.Vendedor || '').toLowerCase().includes(q) ||
                      (e.NombreEvento || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    }),
  }));

  const totalEvents = filteredColumns.reduce((sum, col) => sum + col.items.length, 0);

  const mobileWeekLabel = useMemo(() => {
    const sun = new Date(monday);
    sun.setDate(monday.getDate() + 6);
    const wNum = weekMeta.weekNumber;
    const mesSun = sun.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
    const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
    const d1 = String(monday.getDate()).padStart(2, '0');
    const d2 = String(sun.getDate()).padStart(2, '0');
    return `Semana ${wNum} · ${d1} al ${d2} ${cap(mesSun)}`;
  }, [monday, weekMeta]);

  const formattedPickerDate = useMemo(() => {
    const dd = String(monday.getDate()).padStart(2, '0');
    const mm = String(monday.getMonth() + 1).padStart(2, '0');
    const yyyy = monday.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }, [monday]);

  const currentCol = filteredColumns[mobileDayIndex] || filteredColumns[0];
  const dayEvents = currentCol?.items || [];

  const dayPax = useMemo(() => {
    return (currentCol?.items || []).reduce((acc, ev) => acc + (Number(ev.Pax || ev.pax || 0) || 0), 0);
  }, [currentCol]);



  const days = dayNames.map((_, index) => {
    const currentDay = new Date(monday);
    currentDay.setDate(monday.getDate() + index);
    const isoDate = `${currentDay.getFullYear()}-${String(currentDay.getMonth() + 1).padStart(2, '0')}-${String(currentDay.getDate()).padStart(2, '0')}`;
    const label = currentDay.toLocaleDateString('es-ES', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    });
    const realDayIndex = currentDay.getDay();
    const rawDayEvents = events.filter((e) => e.dayIndex === realDayIndex);

    // Para la Tabla Semanal: Si un evento es COMPARTIDO (PaxCompartido === 1 o true),
    // se consolida en una sola fila pero concatenando todos los salones ocupados separados por coma.
    // Si NO es compartido (PaxCompartido === 0), cada salón sale por separado.
    const consolidatedMap = new Map();
    for (const ev of rawDayEvents) {
      const isPrincipalMode = (ev.PaxCompartido === 2 || ev.PaxCompartido === 'principal');
      const isShared = isPrincipalMode || (ev.PaxCompartido === 1 || ev.PaxCompartido === true);
      const groupId = getEventGroupId(ev.Idocupacion);

      if (!isShared) {
        // No compartido: cada salón es una fila independiente
        consolidatedMap.set(ev.Idocupacion, { ...ev });
      } else {
        // Compartido: agrupar por reserva (groupId) para ese día
        const key = `shared_${groupId}_${isoDate}`;
        const isPrincipal = (ev.SalonPrincipal && String(ev.Salon || '').trim() === String(ev.SalonPrincipal || '').trim())
          || (ev.Idocupacion === groupId)
          || (!String(ev.Idocupacion || '').includes('_s'));

        if (!consolidatedMap.has(key)) {
          consolidatedMap.set(key, {
            ...ev,
            _isPrincipal: isPrincipal,
            _slots: [{ salon: ev.Salon, horaI: ev.HoraI, horaF: ev.HoraF, isPrincipal, idOcupacion: ev.Idocupacion }],
            cant_desayunos: Number(ev.cant_desayunos) || 0,
            cant_refacciones_am: Number(ev.cant_refacciones_am) || 0,
            cant_almuerzos: Number(ev.cant_almuerzos) || 0,
            cant_refacciones_pm: Number(ev.cant_refacciones_pm) || 0,
            cant_cenas: Number(ev.cant_cenas) || 0,
          });
        } else {
          const prev = consolidatedMap.get(key);
          prev._slots.push({ salon: ev.Salon, horaI: ev.HoraI, horaF: ev.HoraF, isPrincipal, idOcupacion: ev.Idocupacion });

          // Ordenar slots cronológicamente por hora de inicio
          prev._slots.sort((a, b) => String(a.horaI || '').localeCompare(String(b.horaI || '')));

          // Concatenar todos los salones únicos separados por coma
          const uniqueSalones = Array.from(new Set(prev._slots.map(s => String(s.salon || '').trim()).filter(Boolean)));
          prev.Salon = uniqueSalones.join(', ');

          // Ajustar horario que cubra el rango completo (desde el inicio más temprano hasta el fin más tardío)
          const validHorasI = prev._slots.map(s => s.horaI).filter(Boolean).sort();
          const validHorasF = prev._slots.map(s => s.horaF).filter(Boolean).sort();
          if (validHorasI.length > 0) prev.HoraI = validHorasI[0];
          if (validHorasF.length > 0) prev.HoraF = validHorasF[validHorasF.length - 1];

          if (isPrincipal && !prev._isPrincipal) {
            prev._isPrincipal = true;
            prev.Idocupacion = ev.Idocupacion;
            prev.SalonPrincipal = ev.SalonPrincipal;
            if (isPrincipalMode && ev.Pax) prev.Pax = ev.Pax;
          }

          // Sumar servicios de alimentación del día
          prev.cant_desayunos = (Number(prev.cant_desayunos) || 0) + (Number(ev.cant_desayunos) || 0);
          prev.cant_refacciones_am = (Number(prev.cant_refacciones_am) || 0) + (Number(ev.cant_refacciones_am) || 0);
          prev.cant_almuerzos = (Number(prev.cant_almuerzos) || 0) + (Number(ev.cant_almuerzos) || 0);
          prev.cant_refacciones_pm = (Number(prev.cant_refacciones_pm) || 0) + (Number(ev.cant_refacciones_pm) || 0);
          prev.cant_cenas = (Number(prev.cant_cenas) || 0) + (Number(ev.cant_cenas) || 0);
          prev.cant_notas = Math.max(Number(prev.cant_notas) || 0, Number(ev.cant_notas) || 0);
          if (ev.tiene_alertas == 1) prev.tiene_alertas = 1;
        }
      }
    }

    const tableEvents = Array.from(consolidatedMap.values()).filter((e) => {
      if (filterStatus && e.Estatuscotizacion !== Number(filterStatus)) return false;
      if (filterTipo && e.TipoEvento !== filterTipo) return false;
      if (filterSalon) {
        if (e._slots?.length) {
          if (!e._slots.some(s => s.salon === filterSalon)) return false;
        } else if (e.Salon !== filterSalon) {
          return false;
        }
      }
      if (filterAlertas && !(e.tiene_alertas == 1 || e.tiene_alertas === true)) return false;
      return true;
    });

    return { isoDate, label, events: tableEvents, shortDate: formatDateShort(isoDate) };
  }).filter((d) => d.events.length > 0);
  
  // En mobile vista tabla, filtrar por el día seleccionado en el selector de días
  const filteredDays = (isMobileView && viewMode === 'tabla' && columns[mobileDayIndex])
    ? days.filter(d => d.isoDate === columns[mobileDayIndex].isoDate)
    : days;
  const clearFilters = () => {
    if (filterExiting) return;
    setFilterExiting(true);
    setTimeout(() => {
      setSearchParams({});
      setFilterExiting(false);
    }, 250);
  };

  const exportToExcel = async () => {
    const rows = [];
    const seenFoodExcel = new Set();
    for (const day of days) {
      for (const e of day.events) {
        const groupId = getEventGroupId(e.Idocupacion);
        const foodKey = `${groupId}_${day.isoDate}`;
        const canReceiveFood = !seenFoodExcel.has(foodKey);
        if (canReceiveFood) seenFoodExcel.add(foodKey);

        const svcX = (canReceiveFood && weeklyServices.length > 0)
          ? getServiceCounts(weeklyServices, e.Idocupacion, day.isoDate)
          : null;
        rows.push({
          'Fecha': day.isoDate || e.displayDate || '',
          'Institución': e.Institucion || '',
          'Salón': e.Salon || '',
          'Horario': `${fmtTime(e.HoraI)} - ${fmtTime(e.HoraF)}`,
          'Pax': e.Pax || 0,
          'Des': svcX ? svcX.desayunos : (canReceiveFood ? (e.cant_desayunos || 0) : 0),
          'Ref. AM': svcX ? svcX.refacciones_am : (canReceiveFood ? (e.cant_refacciones_am || 0) : 0),
          'Alm.': svcX ? svcX.almuerzos : (canReceiveFood ? (e.cant_almuerzos || 0) : 0),
          'Ref. PM': svcX ? svcX.refacciones_pm : (canReceiveFood ? (e.cant_refacciones_pm || 0) : 0),
          'Cenas': svcX ? svcX.cenas : (canReceiveFood ? (e.cant_cenas || 0) : 0),
          'Tipo': e.TipoEvento || '',
          'Estado': statusMap[e.Estatuscotizacion]?.label || '',
          'Vendedor': e.Vendedor || '',
          'Alertas': (e.tiene_alertas == 1 || e.tiene_alertas === true) ? 'Sí' : 'No',
        });
      }
    }
    await exportSheetsToExcel([{ name: 'Eventos', rows }], `eventos-semana-${selectedDate}.xlsx`);
  };

  const buildPrintHtml = useCallback(() => buildPrintHtmlDoc({ currentUser, events, selectedDate, weeklyServices }), [currentUser, events, selectedDate, weeklyServices]);

  const exportToPdf = () => exportToPdfDoc({ currentUser, events, selectedDate, setPdfLoading, weeklyServices });

  const handlePrint = () => {
    const html = buildPrintHtml();

    // Agregar estilos @media print y controles de impresión
    const printHtml = html
      .replace('</style>', `
  @media print {
    @page { margin: 10mm; size: portrait; }
    body { padding: 0; }
    .no-print { display: none; }
    table { page-break-inside: auto; }
    tr { page-break-inside: avoid !important; break-inside: avoid !important; }
    thead { display: table-header-group !important; }
    .dia-header { page-break-after: avoid !important; break-after: avoid !important; }
  }
</style>`)
      .replace('</body>', `
  <div class="no-print" style="text-align:center;margin-top:20px;">
    <button onclick="window.print()" style="padding:10px 28px;background:linear-gradient(135deg, #6366f1 0%, #4f46e5 100%);color:#fff;border:none;border-radius:6px;font-size:14px;font-weight:700;cursor:pointer;box-shadow:0 2px 8px rgba(99,102,241,0.3);">Imprimir / PDF</button>
    <button onclick="window.close()" style="padding:10px 28px;background:#e2e8f0;color:#475569;border:none;border-radius:6px;font-size:14px;font-weight:600;cursor:pointer;margin-left:8px;">Cerrar</button>
  </div>
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 500); };</script>
</body>`);

    const printWindow = window.open('', '_blank', 'width=1200,height=800');
    if (printWindow) {
      printWindow.document.write(printHtml);
      printWindow.document.close();
    }
  };

  let filterLabel = '';
  if (filterStatus === '4') filterLabel = 'Confirmados';
  else if (filterStatus === '7') filterLabel = 'Pre-reservas';
  else if (filterStatus === '8') filterLabel = 'Mantenimiento';
  else if (filterTipo) filterLabel = `Tipo: ${filterTipo}`;
  else if (filterSalon) filterLabel = `Salón: ${filterSalon}`;
  else if (filterAlertas) filterLabel = '⚠️ Alertas';

  const kanbanActionsEl = useMemo(() => (
    <div className="kanban-filter" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap', minWidth: 0, width: '100%' }}>
      <div className="kanban-header-meta">
        <span className="kanban-header-meta-title">
          {viewMode === 'kanban' ? <><IconGrid size={15} /> Ocupación</> : viewMode === 'tabla' ? <><IconFileText size={15} /> Tabla</> : <><IconClipboardList size={15} /> Tareas</>}
        </span>
        <span className="kanban-header-meta-count">
          {totalEvents} eventos{hasFilter ? ' filtrados' : ''}
        </span>
      </div>
      <div className="view-toggle">
        <button className={`view-toggle-btn${viewMode === 'kanban' ? ' active' : ''}`} onClick={() => setViewMode('kanban')}>
          <IconGrid size={13} /> Ocupación
        </button>
        <button className={`view-toggle-btn${viewMode === 'tabla' ? ' active' : ''}`} onClick={() => setViewMode('tabla')}>
          <IconFileText size={13} /> Tabla
        </button>
        <button className={`view-toggle-btn${viewMode === 'tareas' ? ' active' : ''}`} onClick={() => setViewMode('tareas')}>
          <IconClipboardList size={13} /> Tareas
        </button>
      </div>
      <button
        className={`btn-ghost btn-sm ${filterAlertas ? 'active' : ''}`}
        onClick={() => {
          const newParams = new URLSearchParams(searchParams);
          if (filterAlertas) {
            newParams.delete('alertas');
          } else {
            newParams.set('alertas', '1');
          }
          setSearchParams(newParams);
        }}
        data-tooltip={filterAlertas ? 'Quitar filtro de alertas' : 'Mostrar solo eventos con alertas'}
        style={filterAlertas ? { background: 'rgba(245,158,11,0.15)', borderColor: 'rgba(245,158,11,0.4)', color: '#d97706' } : {}}
      >
        Alertas
      </button>
      <button className="btn-ghost btn-sm" onClick={exportToExcel} data-tooltip="Exportar a Excel">
        <IconDownload size={14} /> Excel
      </button>
      {viewMode === 'tabla' && (
        <button className="btn-ghost btn-sm" onClick={exportToPdf} data-tooltip="Exportar PDF sin abrir ventana">
          <IconFileText size={14} /> PDF
        </button>
      )}
      {viewMode === 'tabla' && (
        <button className="btn-ghost btn-sm" onClick={handlePrint} data-tooltip="Imprimir / PDF">
          <IconPrinter size={14} /> Imprimir
        </button>
      )}
      <div className="week-filter-container">
        <button
          type="button"
          className="btn-ghost btn-sm"
          onClick={handlePrevWeek}
          data-tooltip="Semana anterior"
        >
          ‹
        </button>
        <div className="week-filter-input-wrap">
          <input
            id="week-filter"
            type="date"
            value={selectedDate ? getMonday(selectedDate.slice(0, 10)) : ''}
            onChange={(e) => setSelectedDate(getMonday(e.target.value))}
          />
        </div>
        <button
          type="button"
          className="btn-ghost btn-sm"
          onClick={handleNextWeek}
          data-tooltip="Semana siguiente"
        >
          ›
        </button>
      </div>
    </div>
  ), [viewMode, filterAlertas, searchParams, setSearchParams, selectedDate, pdfLoading, totalEvents, hasFilter]);

  useEffect(() => {
    if (setInformeActions) {
      if (isMobileView) {
        setInformeActions(null);
      } else {
        setInformeActions(kanbanActionsEl);
      }
    }
    return () => {
      if (setInformeActions) setInformeActions(null);
    };
  }, [kanbanActionsEl, setInformeActions, isMobileView]);

  return (
    <section className="kanban-shell" style={{ minWidth: 0, maxWidth: '100%' }}>
      {/* ─── VISTA MÓVIL: ENCABEZADO Y CONTROLES DE ALTA FIDELIDAD ─── */}
      <KanbanMobileView filterAlertas={filterAlertas} filteredColumns={filteredColumns} formattedPickerDate={formattedPickerDate} getMonday={getMonday} handleNextWeek={handleNextWeek} handlePrevWeek={handlePrevWeek} isMobileView={isMobileView} mobileDayIndex={mobileDayIndex} mobileSearch={mobileSearch} mobileWeekLabel={mobileWeekLabel} searchParams={searchParams} selectedDate={selectedDate} setMobileDayIndex={setMobileDayIndex} setMobileSearch={setMobileSearch} setSearchParams={setSearchParams} setSelectedDate={setSelectedDate} setShowExportMenu={setShowExportMenu} setShowMobileSearch={setShowMobileSearch} setViewMode={setViewMode} showMobileSearch={showMobileSearch} taskCounts={taskCounts} viewMode={viewMode} weekMeta={weekMeta} />

      {/* Barra de Filtro Activo (si hay filtros aplicados) */}
      {(hasFilter || filterExiting) && (
        <div className={`kanban-filter-bar ${filterExiting ? 'filter-exit' : ''}`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span className="kanban-filter-badge">
              {filterStatus === '4' && <><IconCheckCircle size={14} /> {filterLabel}</>}
              {filterStatus === '7' && <><IconClock size={14} /> {filterLabel}</>}
              {filterStatus === '8' && <><IconAlertCircle size={14} /> {filterLabel}</>}
              {filterTipo && <><IconTag size={14} /> {filterLabel}</>}
              {filterSalon && <><IconBuilding size={14} /> {filterLabel}</>}
              {filterAlertas && <><span style={{fontSize:'1rem'}}>⚠️</span> Alertas</>}
            </span>
            <span className="kanban-filter-count">
              {totalEvents} de {eventsTotal} eventos
            </span>
          </div>
          <button className="btn-ghost btn-sm" onClick={clearFilters} data-tooltip="Quitar filtros">
            <IconX size={14} /> Limpiar filtros
          </button>
        </div>
      )}

      {loading && <p className="status-message">Cargando eventos...</p>}
      {error && <p className="status-message status-error">{error}</p>}

      {/* ─── VISTA PRINCIPAL DE OCUPACIÓN (KANBAN) ─── */}
      {!loading && !error && viewMode === 'kanban' && (
        <div className={`kanban-board ${isMobileView ? 'kanban-board--mobile' : ''}`}>
          {filteredColumns
            .filter((_, i) => !isMobileView || i === mobileDayIndex)
            .map((column, ci) => {
              return (
                <div key={column.name} id={`kcol-${ci}`} className="kanban-column" style={isMobileView ? { width: '100%', margin: 0 } : {}}>
                  <div className="kanban-column-header">
                    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',width:'100%',flexWrap:'wrap',gap:'4px'}}>
                      <span style={{textTransform:'capitalize'}}>{column.name}</span>
                      <span className="kanban-column-count">{column.items.length}</span>
                    </div>
                  </div>
                  <div className="kanban-column-body">
                    {column.items.length === 0 ? (
                      <p className="kanban-empty">Sin eventos este día</p>
                    ) : (
                      column.items.map((event) => (
                        <EventCard 
                          key={`${event.Idocupacion}-${event.displayDate}`} 
                          event={event} 
                          columnDate={column.isoDate}
                          highlighted={eventoResaltado === String(event.Idocupacion)}
                          onNavigateToTareas={(id) => {
                            setTargetEventId(id);
                            setViewMode('tareas');
                          }}
                          highlightNotaId={
                            (eventoResaltado === String(event.Idocupacion) || searchParams.get('highlightEvento') === String(event.Idocupacion))
                              ? searchParams.get('notaId')
                              : null
                          }
                          tareasCount={taskCountsMap[event.Idocupacion] || 0}
                        />
                      ))
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      )}

      {!loading && !error && viewMode === 'tareas' && (
        <WeeklyTasks
          selectedDate={selectedDate}
events={events}
          onDateChange={setSelectedDate}
          mobileDayIndex={mobileDayIndex}
          setMobileDayIndex={setMobileDayIndex}
          setTaskCounts={setTaskCounts}
          targetEventId={targetEventId}
          highlightTareaId={highlightTareaId}
          onTargetEventProcessed={() => setTargetEventId(null)}
          onHighlightTareaProcessed={() => setHighlightTareaId(null)}
          initialTareas={weeklyTasks.length > 0 ? weeklyTasks : null}
        />
      )}

      <KanbanTableView currentCol={currentCol} dayEvents={dayEvents} dayPax={dayPax} error={error} eventoResaltado={eventoResaltado} expandedRows={expandedRows} exportToExcel={exportToExcel} exportToPdf={exportToPdf} filteredDays={filteredDays} handlePrint={handlePrint} isMobileView={isMobileView} loading={loading} navigate={navigate} pdfLoading={pdfLoading} setExpandedRows={setExpandedRows} viewMode={viewMode} weekMeta={weekMeta} weeklyServices={weeklyServices} />
      {pdfLoading && <LoadingSpinner mensaje="Generando PDF..." />}
      <SettingsChecklist />


      {/* Menú Flotante de Exportación en Móvil */}
      {showExportMenu && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.5)',
            backdropFilter: 'blur(3px)',
            zIndex: 10000,
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
          }}
          onClick={() => setShowExportMenu(false)}
        >
          <div
            style={{
              background: '#ffffff',
              borderTopLeftRadius: '20px',
              borderTopRightRadius: '20px',
              padding: '20px 20px 30px',
              width: '100%',
              maxWidth: '500px',
              boxShadow: '0 -4px 20px rgba(0,0,0,0.15)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <IconDownload size={16} strokeWidth={2.3} />
                </div>
                <div>
                  <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>Exportar Ocupación</h4>
                  <span style={{ fontSize: '11.5px', color: '#64748b' }}>{mobileWeekLabel}</span>
                </div>
              </div>
              <button
                onClick={() => setShowExportMenu(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '18px', cursor: 'pointer', padding: '4px' }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  setShowExportMenu(false);
                  exportToExcel();
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '12px 14px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#1e293b',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span style={{ fontSize: '18px' }}>📊</span>
                <div>
                  <div>Descargar Excel (.xlsx)</div>
                  <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 500 }}>Tabla con todos los eventos y desglose de servicios</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowExportMenu(false);
                  exportToPdf();
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '12px 14px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#1e293b',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span style={{ fontSize: '18px' }}>📄</span>
                <div>
                  <div>Descargar PDF institucional</div>
                  <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 500 }}>Formato formal con logo y control por día</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowExportMenu(false);
                  handlePrint();
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '12px 14px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#1e293b',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span style={{ fontSize: '18px' }}>🖨️</span>
                <div>
                  <div>Imprimir vista semanal</div>
                  <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 500 }}>Abre el diálogo directo de impresión</div>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
