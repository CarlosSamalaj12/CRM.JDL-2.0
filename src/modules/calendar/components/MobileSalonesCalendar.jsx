import React, {
  useState,
  useMemo,
  useCallback,
  useRef,
  useEffect
} from 'react';
import { useNavigate } from 'react-router-dom';
import { STATUS_META, STATUS_META_LIST } from '../constants';
import authService from '../../../services/authService';
import './MobileSalonesCalendar.css';
import {
  DAY_START_HOUR,
  DAY_END_HOUR,
  MIN_SLOT_MINUTES,
  formatDateIso,
  timeToMinutes,
  minutesToTime,
  getStartOfWeekMonday
} from './mobileSalones/mobileSalonesUtils';
import MobileSalonesViews from './mobileSalones/MobileSalonesViews';
import MobileSalonesModals from './mobileSalones/MobileSalonesModals';

export default function MobileSalonesCalendar({
  events = [],
  salones = [],
  salonCapacities = {},
  disabledSalones = [],
  users = [],
  currentDate = new Date(),
  setCurrentDate = () => {},
  setViewMode = () => {},
  onSwitchToClassicCalendar = null
}) {
  const navigate = useNavigate();
  const [activeFilter, setActiveFilter] = useState('todas'); // 'todas' | 'libres' | 'parcial' | 'ocupados' | 'mantenimiento' | 'grandes'
  const [showLegend, setShowLegend] = useState(false);

  const currentUser = useMemo(() => authService.getCurrentUser() || {}, []);
  const userInitials = useMemo(() => {
    const name = currentUser?.name || currentUser?.nombre || 'CR';
    return name
      .split(' ')
      .filter(Boolean)
      .map(part => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'CR';
  }, [currentUser]);

  const selectedDateStr = useMemo(() => formatDateIso(currentDate), [currentDate]);
  const todayStr = useMemo(() => formatDateIso(new Date()), []);

  // Salones activos (excluyendo inhabilitados)
  const activeSalones = useMemo(() => {
    return salones.filter(s => !disabledSalones.includes(s));
  }, [salones, disabledSalones]);

  // Mapa de usuarios por ID para resolver vendedores
  const usersMap = useMemo(() => {
    const map = new Map();
    (users || []).forEach(u => {
      if (u?.id) map.set(String(u.id), u.name || u.nombre || 'Vendedor');
    });
    return map;
  }, [users]);

  // ─── TIRA SEMANAL (LUNES A DOMINGO) ───
  const weekDays = useMemo(() => {
    const monday = getStartOfWeekMonday(currentDate);
    const dayNames = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const iso = formatDateIso(d);
      
      // Obtener eventos del día para extraer los puntos de colores por estado
      const dayEvts = (events || []).filter(e => {
        if (e.status === 'Cancelado' || e.status === 'Perdido' || e.status === 'Mantenimiento Realizado') return false;
        return String(e.date || '').slice(0, 10) === iso;
      });

      // Estados únicos presentes en el día
      const uniqueStatuses = Array.from(new Set(dayEvts.map(e => e.status).filter(Boolean)));
      
      // Mapear colores de los estados
      const dotColors = uniqueStatuses.map(st => {
        const meta = STATUS_META[st];
        return meta?.color || '#3b82f6';
      }).slice(0, 3); // Máximo 3 puntos para mantener la estética limpia

      return {
        date: d,
        iso,
        dayName: dayNames[i],
        dayNum: d.getDate(),
        isToday: iso === todayStr,
        isSelected: iso === selectedDateStr,
        isWeekend: i >= 5, // SÁB y DOM en rojo sutil según maqueta
        dotColors: dotColors.length > 0 ? dotColors : ['#10b981'] // Verde si no hay eventos ocupados
      };
    });
  }, [currentDate, events, selectedDateStr, todayStr]);

  // ─── CÁLCULO DE DISPONIBILIDAD POR SALÓN PARA EL DÍA SELECCIONADO ───
  const salonesStatusList = useMemo(() => {
    const dayStartMin = DAY_START_HOUR * 60; // 360 (06:00)
    const dayEndMin = DAY_END_HOUR * 60;     // 1440 (24:00)
    const totalDayHours = DAY_END_HOUR - DAY_START_HOUR; // 18 horas

    return activeSalones.map(salonName => {
      const capacity = salonCapacities[salonName] || 0;

      // Eventos que ocupan este salón en la fecha seleccionada (fila diaria exacta + salón exacto)
      const target = salonName.trim().toLowerCase();
      const salonEvents = (events || []).filter(e => {
        if (e.status === 'Cancelado' || e.status === 'Perdido' || e.status === 'Mantenimiento Realizado') return false;
        if (String(e.date || '').slice(0, 10) !== selectedDateStr) return false;
        return String(e.salon || '').trim().toLowerCase() === target;
      });

      // ¿Tiene evento de Mantenimiento?
      const maintenanceEvt = salonEvents.find(e => e.status === 'Mantenimiento');
      if (maintenanceEvt) {
        const startM = Math.max(dayStartMin, timeToMinutes(maintenanceEvt.startTime || '06:00'));
        const endM = Math.min(dayEndMin, timeToMinutes(maintenanceEvt.endTime || '24:00'));
        const reopenHour = maintenanceEvt.endTime || '16:00';
        const hasReopen = endM < dayEndMin && (dayEndMin - endM) >= MIN_SLOT_MINUTES;

        return {
          salonName,
          capacity,
          category: capacity > 150 ? 'grande' : 'estandar',
          statusType: 'mantenimiento',
          badgeText: '● MANTENIMIENTO',
          badgeClass: 'badge-maintenance',
          accentColor: '#8a2be2',
          maintenanceInfo: {
            title: maintenanceEvt.name || 'Mantenimiento programado',
            description: maintenanceEvt.notes || `Horario restringido: ${minutesToTime(startM)} - ${minutesToTime(endM)}.`,
            reopenHour,
            hasReopen
          },
          events: salonEvents,
          timeline: []
        };
      }

      // Si no hay ningún evento programado -> 100% DISPONIBLE TODO EL DÍA
      if (salonEvents.length === 0) {
        return {
          salonName,
          capacity,
          category: capacity > 150 ? 'grande' : 'estandar',
          statusType: 'libres',
          badgeText: '● DISPONIBLE TODO EL DÍA',
          badgeClass: 'badge-available',
          accentColor: '#10b981',
          totalAvailableHours: totalDayHours,
          percentFree: 100,
          events: [],
          timeline: [
            {
              type: 'free',
              startTime: '06:00',
              endTime: '24:00',
              durationHours: totalDayHours
            }
          ]
        };
      }

      // Hay eventos: ordenamos cronológicamente y calculamos intervalos libres respetando 1h de margen en Confirmado / Pre reserva
      const sortedEvents = [...salonEvents].sort((a, b) => {
        return (a.startTime || '06:00').localeCompare(b.startTime || '06:00');
      });

      const eventBlocks = sortedEvents.map(evt => {
        const sellerName = usersMap.get(String(evt.userId)) || evt.seller || 'Ventas';
        const quoteTotal = evt.quote?.total || (evt.quote ? Number(evt.quote) : 0);
        return {
          type: 'event',
          id: evt.id,
          name: evt.name || 'Evento sin título',
          startTime: evt.startTime || '06:00',
          endTime: evt.endTime || '24:00',
          status: evt.status || 'Reserva sin Cotizacion',
          statusColor: STATUS_META[evt.status]?.color || '#3b82f6',
          pax: evt.pax || 0,
          quoteTotal,
          client: evt.clientName || evt.client || '',
          seller: sellerName,
          notes: evt.notes || ''
        };
      });

      const HARD_BUFFER_STATUSES = new Set(['Confirmado', 'Pre reserva']);
      const rawBlocked = sortedEvents
        .map(evt => {
          const evStart = Math.max(dayStartMin, timeToMinutes(evt.startTime || '06:00'));
          const evEnd = Math.min(dayEndMin, timeToMinutes(evt.endTime || '24:00'));
          const buffer = HARD_BUFFER_STATUSES.has(evt.status) ? 60 : 0;
          return {
            start: Math.max(dayStartMin, evStart - buffer),
            end: Math.min(dayEndMin, evEnd + buffer)
          };
        })
        .sort((a, b) => a.start - b.start);

      const mergedBlocked = [];
      for (const b of rawBlocked) {
        if (mergedBlocked.length === 0 || b.start > mergedBlocked[mergedBlocked.length - 1].end) {
          mergedBlocked.push({ ...b });
        } else {
          mergedBlocked[mergedBlocked.length - 1].end = Math.max(mergedBlocked[mergedBlocked.length - 1].end, b.end);
        }
      }

      const freeBlocks = [];
      let freePtr = dayStartMin;
      for (const b of mergedBlocked) {
        if (b.start > freePtr) {
          const gapMinutes = b.start - freePtr;
          if (gapMinutes >= MIN_SLOT_MINUTES) {
            freeBlocks.push({
              type: 'free',
              startTime: minutesToTime(freePtr),
              endTime: minutesToTime(b.start),
              durationHours: Math.round((gapMinutes / 60) * 10) / 10
            });
          }
        }
        freePtr = Math.max(freePtr, b.end);
      }
      if (freePtr < dayEndMin) {
        const gapMinutes = dayEndMin - freePtr;
        if (gapMinutes >= MIN_SLOT_MINUTES) {
          freeBlocks.push({
            type: 'free',
            startTime: minutesToTime(freePtr),
            endTime: minutesToTime(dayEndMin),
            durationHours: Math.round((gapMinutes / 60) * 10) / 10
          });
        }
      }

      const timeline = [...eventBlocks, ...freeBlocks].sort((a, b) => (
        timeToMinutes(a.startTime) - timeToMinutes(b.startTime)
      ));

      const hasFreeSlots = timeline.some(t => t.type === 'free');
      const isFullDay = !hasFreeSlots;

      return {
        salonName,
        capacity,
        category: capacity > 150 ? 'grande' : 'estandar',
        statusType: isFullDay ? 'ocupados' : 'parcial',
        badgeText: isFullDay 
          ? '● OCUPADO TODO EL DÍA' 
          : `● OCUPACIÓN PARCIAL (${salonEvents.length} ${salonEvents.length === 1 ? 'EVENTO' : 'EVENTOS'})`,
        badgeClass: isFullDay ? 'badge-occupied' : 'badge-partial',
        accentColor: isFullDay ? '#ef4444' : '#3b82f6',
        events: salonEvents,
        timeline
      };
    });
  }, [activeSalones, salonCapacities, events, selectedDateStr, usersMap]);

  // ─── CONTEOS PARA TARJETAS KPI Y CHIPS ───
  const kpiCounts = useMemo(() => {
    let libres = 0;
    let parcial = 0;
    let ocupados = 0;
    let mantenimiento = 0;

    salonesStatusList.forEach(s => {
      if (s.statusType === 'libres') libres++;
      else if (s.statusType === 'parcial') parcial++;
      else if (s.statusType === 'ocupados') ocupados++;
      else if (s.statusType === 'mantenimiento') mantenimiento++;
    });

    return {
      total: salonesStatusList.length,
      libres,
      parcial,
      ocupados: ocupados + parcial, // Todos los que tienen ocupación
      ocupadosExclusivos: ocupados,
      mantenimiento
    };
  }, [salonesStatusList]);

  // ─── LISTA FILTRADA DE SALONES ───
  const filteredSalones = useMemo(() => {
    return salonesStatusList.filter(s => {
      if (activeFilter === 'todas') return true;
      if (activeFilter === 'libres') return s.statusType === 'libres';
      if (activeFilter === 'parcial') return s.statusType === 'parcial';
      if (activeFilter === 'ocupados') return s.statusType === 'ocupados' || s.statusType === 'parcial';
      if (activeFilter === 'mantenimiento') return s.statusType === 'mantenimiento';
      if (activeFilter === 'grandes') return (s.capacity || 0) >= 150;
      return true;
    });
  }, [salonesStatusList, activeFilter]);

  const dateInputRef = useRef(null);
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [exactDateValue, setExactDateValue] = useState(() => formatDateIso(currentDate));
  const [pickerYear, setPickerYear] = useState(() => {
    return currentDate instanceof Date && !isNaN(currentDate.getTime()) 
      ? currentDate.getFullYear() 
      : new Date().getFullYear();
  });

  // Sincronizar el año del picker y el valor exacto cuando cambie currentDate o abra el modal
  useEffect(() => {
    if (currentDate instanceof Date && !isNaN(currentDate.getTime())) {
      setPickerYear(currentDate.getFullYear());
      setExactDateValue(formatDateIso(currentDate));
    }
  }, [currentDate, showMonthPicker]);

  const isTodaySelected = useMemo(() => {
    return selectedDateStr === todayStr;
  }, [selectedDateStr, todayStr]);

  // Modo de vista: 'timeline' (por defecto más práctico como la referencia) o 'cards'
  const [activeViewMode, setActiveViewMode] = useState('timeline');
  const [selectedBlockInfo, setSelectedBlockInfo] = useState(null);

  // 6 bloques de tiempo estándar como en la referencia (10h, 12h, 14h, 16h, 18h, 20h)
  const TIMELINE_BLOCKS = useMemo(() => [
    { id: '10h', label: '10h', startMin: 8 * 60, endMin: 11 * 60, title: '08:00 - 11:00' },
    { id: '12h', label: '12h', startMin: 11 * 60, endMin: 13 * 60, title: '11:00 - 13:00' },
    { id: '14h', label: '14h', startMin: 13 * 60, endMin: 15 * 60, title: '13:00 - 15:00' },
    { id: '16h', label: '16h', startMin: 15 * 60, endMin: 17 * 60, title: '15:00 - 17:00' },
    { id: '18h', label: '18h', startMin: 17 * 60, endMin: 19 * 60, title: '17:00 - 19:00' },
    { id: '20h', label: '20h', startMin: 19 * 60, endMin: 23 * 60, title: '19:00 - 23:00' },
  ], []);

  // Bloque actual activo si es la fecha de hoy
  const currentBlockId = useMemo(() => {
    if (!isTodaySelected) return null;
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const matched = TIMELINE_BLOCKS.find(b => nowMin >= b.startMin && nowMin < b.endMin);
    return matched ? matched.id : (nowMin < 8 * 60 ? '10h' : '20h');
  }, [isTodaySelected, TIMELINE_BLOCKS]);

  // Mapeo enriquecido para la vista de Timeline diario con paleta armonizada al CRM
  const salonesWithBlocks = useMemo(() => {
    return filteredSalones.map(s => {
      const blocks = TIMELINE_BLOCKS.map(block => {
        if (s.statusType === 'mantenimiento') {
          return {
            blockId: block.id,
            blockTitle: block.title,
            status: 'maintenance',
            pillVariant: 'maintenance',
            accentColor: '#7c3aed',
            bgColor: '#ede9fe'
          };
        }

        const evt = (s.events || []).find(e => {
          const evStart = timeToMinutes(e.startTime || '06:00');
          const evEnd = timeToMinutes(e.endTime || '24:00');
          return evStart < block.endMin && evEnd > block.startMin;
        });

        if (evt) {
          const stLower = (evt.status || '').toLowerCase();
          let pillVariant = 'occupied-blue';
          let accent = '#2563eb';
          let bg = '#dbeafe';

          if (stLower.includes('confirm')) {
            pillVariant = 'occupied';
            accent = '#e11d48';
            bg = '#ffe4e6';
          } else if (stLower.includes('tentat') || stLower.includes('cotiz') || stLower.includes('proceso') || stLower.includes('seguim')) {
            pillVariant = 'occupied-amber';
            accent = '#d97706';
            bg = '#fef3c7';
          } else if (stLower.includes('espera') || stLower.includes('pre')) {
            pillVariant = 'occupied-blue';
            accent = '#2563eb';
            bg = '#dbeafe';
          } else {
            pillVariant = 'occupied-slate';
            accent = '#64748b';
            bg = '#f1f5f9';
          }

          return {
            blockId: block.id,
            blockTitle: block.title,
            status: 'occupied',
            event: evt,
            pillVariant,
            accentColor: accent,
            bgColor: bg
          };
        }

        return {
          blockId: block.id,
          blockTitle: block.title,
          status: 'free',
          pillVariant: 'free',
          accentColor: '#10b981',
          bgColor: '#d1fae5'
        };
      });

      return {
        ...s,
        timelineBlocks: blocks
      };
    });
  }, [filteredSalones, TIMELINE_BLOCKS]);

  const MONTH_LIST = useMemo(() => [
    { num: 0, name: 'Enero', short: 'Ene' },
    { num: 1, name: 'Febrero', short: 'Feb' },
    { num: 2, name: 'Marzo', short: 'Mar' },
    { num: 3, name: 'Abril', short: 'Abr' },
    { num: 4, name: 'Mayo', short: 'May' },
    { num: 5, name: 'Junio', short: 'Jun' },
    { num: 6, name: 'Julio', short: 'Jul' },
    { num: 7, name: 'Agosto', short: 'Ago' },
    { num: 8, name: 'Septiembre', short: 'Sep' },
    { num: 9, name: 'Octubre', short: 'Oct' },
    { num: 10, name: 'Noviembre', short: 'Nov' },
    { num: 11, name: 'Diciembre', short: 'Dic' },
  ], []);

  // ─── NAVEGACIÓN DE FECHAS Y SEMANAS (ROBUSTA) ───
  const handlePrevWeek = useCallback((e) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    const current = currentDate instanceof Date && !isNaN(currentDate.getTime()) ? currentDate : new Date();
    const d = new Date(current.getTime());
    d.setDate(d.getDate() - 7);
    setCurrentDate(new Date(d.getTime()));
  }, [currentDate, setCurrentDate]);

  const handleNextWeek = useCallback((e) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    const current = currentDate instanceof Date && !isNaN(currentDate.getTime()) ? currentDate : new Date();
    const d = new Date(current.getTime());
    d.setDate(d.getDate() + 7);
    setCurrentDate(new Date(d.getTime()));
  }, [currentDate, setCurrentDate]);

  // Soporte de deslizamiento táctil (swipe) para cambiar de semana naturalmente
  const touchStartXRef = useRef(null);
  const touchStartYRef = useRef(null);

  const handleTouchStart = useCallback((e) => {
    if (e.touches && e.touches.length === 1) {
      touchStartXRef.current = e.touches[0].clientX;
      touchStartYRef.current = e.touches[0].clientY;
    }
  }, []);

  const handleTouchEnd = useCallback((e) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    if (!e.changedTouches || e.changedTouches.length === 0) return;
    const deltaX = e.changedTouches[0].clientX - touchStartXRef.current;
    const deltaY = e.changedTouches[0].clientY - touchStartYRef.current;
    touchStartXRef.current = null;
    touchStartYRef.current = null;

    // Deslizamiento horizontal intencional (> 45px) y no vertical
    if (Math.abs(deltaX) > 45 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5) {
      if (deltaX < 0) {
        handleNextWeek(); // Deslizar hacia la izquierda -> semana siguiente
      } else {
        handlePrevWeek(); // Deslizar hacia la derecha -> semana anterior
      }
    }
  }, [handleNextWeek, handlePrevWeek]);

  const handleGoToday = useCallback((e) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    setCurrentDate(new Date());
  }, [setCurrentDate]);

  const handleSelectDay = useCallback((dateObj) => {
    setCurrentDate(new Date(dateObj.getTime()));
  }, [setCurrentDate]);

  const handleSelectMonth = useCallback((monthNum) => {
    const currentDay = currentDate instanceof Date && !isNaN(currentDate.getTime()) ? currentDate.getDate() : 1;
    const daysInTargetMonth = new Date(pickerYear, monthNum + 1, 0).getDate();
    const safeDay = Math.min(currentDay, daysInTargetMonth);
    const newDate = new Date(pickerYear, monthNum, safeDay, 12, 0, 0);
    setCurrentDate(newDate);
    setShowMonthPicker(false);
  }, [currentDate, pickerYear, setCurrentDate]);

  const handleApplyExactDate = useCallback(() => {
    if (!exactDateValue) return;
    const [y, m, d] = exactDateValue.split('-').map(Number);
    if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
      const newD = new Date(y, m - 1, d, 12, 0, 0);
      setCurrentDate(newD);
      setShowMonthPicker(false);
    }
  }, [exactDateValue, setCurrentDate]);

  // Formato cabecera: "Mié 9 Sept 2026"
  const formattedHeaderDate = useMemo(() => {
    const weekday = currentDate.toLocaleDateString('es-ES', { weekday: 'short' });
    const day = currentDate.getDate();
    const month = currentDate.toLocaleDateString('es-ES', { month: 'short' });
    const year = currentDate.getFullYear();
    const cap = (str) => str.charAt(0).toUpperCase() + str.slice(1).replace('.', '');
    return `${cap(weekday)} ${day} ${cap(month)} ${year}`;
  }, [currentDate]);

  // ─── ACCIONES DE RESERVA ───
  const handleBookSalonFull = (salonName) => {
    navigate(`/nueva-reserva?date=${selectedDateStr}&salon=${encodeURIComponent(salonName)}`);
  };

  const handleBookFreeSlot = (salonName, startTime, endTime) => {
    navigate(`/nueva-reserva?date=${selectedDateStr}&salon=${encodeURIComponent(salonName)}&start=${startTime}&end=${endTime}`);
  };

  const handleOpenEvent = (eventId) => {
    if (!eventId) return;
    navigate(`/reserva/${eventId}`);
  };

  const handleCreateNewReservation = () => {
    navigate(`/nueva-reserva?date=${selectedDateStr}`);
  };

  const handleOpenDrawer = () => {
    window.dispatchEvent(new CustomEvent('open-mobile-drawer'));
  };

  return (
    <div className="mobile-salones-root">
      {/* ─── 1. TOP HEADER INSTITUCIONAL ─── */}
      <header className="ms-topbar">
        <div className="ms-topbar-left">
          <button className="ms-icon-btn" onClick={handleOpenDrawer} aria-label="Abrir menú de navegación">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#334155" strokeWidth="2.4" strokeLinecap="round">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
          <div className="ms-brand-info">
            <div className="ms-brand-title">
              <span>Jardines EMS</span>
            </div>
          </div>
        </div>

        <div className="ms-topbar-right">
          <button className="ms-icon-btn ms-notif-btn" onClick={() => navigate('/kanban?viewMode=tareas')} aria-label="Notificaciones y Tareas">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#475569" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            <span className="ms-notif-dot"></span>
          </button>
          <div className="ms-avatar-circle" title={currentUser?.name || 'Usuario'}>
            <span>{userInitials}</span>
          </div>
        </div>
      </header>

      {/* ─── 2. BARRA DE FECHA & NAVEGADOR DE SEMANAS ─── */}
      <div className="ms-date-control-card">
        <div className="ms-date-picker-row">
          <div className="ms-date-nav-group">
            <button
              type="button"
              className="ms-date-arrow"
              onClick={handlePrevWeek}
              aria-label="Semana anterior"
              title="Semana anterior (o desliza hacia la derecha)"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>

            <button
              type="button"
              className="ms-date-display"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setShowMonthPicker(true);
              }}
              title="Toca para seleccionar mes o fecha exacta"
              aria-label="Seleccionar mes y año"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="3" ry="3" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              <span className="ms-date-text">{formattedHeaderDate}</span>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="ms-date-caret">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            <button
              type="button"
              className="ms-date-arrow"
              onClick={handleNextWeek}
              aria-label="Semana siguiente"
              title="Semana siguiente (o desliza hacia la izquierda)"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          </div>

          <button
            type="button"
            className={`ms-today-btn ${isTodaySelected ? 'ms-today-active' : ''}`}
            onClick={handleGoToday}
            title="Ir al día de hoy"
          >
            Hoy
          </button>
        </div>

        {/* ─── TIRA SEMANAL HORIZONTAL (7 DÍAS + SWIPE) ─── */}
        <div
          className="ms-week-strip"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {weekDays.map(dayItem => (
            <button
              key={dayItem.iso}
              type="button"
              className={`ms-week-day-pill ${dayItem.isSelected ? 'ms-day-selected' : ''}`}
              onClick={() => handleSelectDay(dayItem.date)}
            >
              <span className={`ms-day-name ${dayItem.isWeekend ? 'ms-day-weekend' : ''}`}>
                {dayItem.dayName}
              </span>
              <div className="ms-day-num-wrap">
                <span className="ms-day-num">{dayItem.dayNum}</span>
                {dayItem.isSelected && <span className="ms-day-active-plus">+</span>}
                {dayItem.isToday && !dayItem.isSelected && <span className="ms-today-indicator" title="Hoy"></span>}
              </div>
              <div className="ms-day-dots">
                {dayItem.dotColors.map((color, idx) => (
                  <span
                    key={idx}
                    className="ms-dot"
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* ─── 3. TARJETAS KPI DE 1 CLIC (LIBRES, OCUPADOS, MANTENIMIENTO) ─── */}
      <div className="ms-kpi-grid">
        <button
          type="button"
          className={`ms-kpi-card ms-kpi-libres ${activeFilter === 'libres' ? 'ms-kpi-active' : ''}`}
          onClick={() => setActiveFilter(prev => prev === 'libres' ? 'todas' : 'libres')}
        >
          <div className="ms-kpi-top">
            <div className="ms-kpi-icon-wrap ms-icon-libres">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <span className="ms-kpi-number">{kpiCounts.libres}</span>
          </div>
          <div className="ms-kpi-bottom">
            <span className="ms-kpi-label">Libres</span>
            <span className="ms-kpi-unit">salones</span>
          </div>
        </button>

        <button
          type="button"
          className={`ms-kpi-card ms-kpi-ocupados ${activeFilter === 'ocupados' ? 'ms-kpi-active' : ''}`}
          onClick={() => setActiveFilter(prev => prev === 'ocupados' ? 'todas' : 'ocupados')}
        >
          <div className="ms-kpi-top">
            <div className="ms-kpi-icon-wrap ms-icon-ocupados">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
            </div>
            <span className="ms-kpi-number">{kpiCounts.ocupados}</span>
          </div>
          <div className="ms-kpi-bottom">
            <span className="ms-kpi-label">Ocupados</span>
            <span className="ms-kpi-unit">salones</span>
          </div>
        </button>

        <button
          type="button"
          className={`ms-kpi-card ms-kpi-mant ${activeFilter === 'mantenimiento' ? 'ms-kpi-active' : ''}`}
          onClick={() => setActiveFilter(prev => prev === 'mantenimiento' ? 'todas' : 'mantenimiento')}
        >
          <div className="ms-kpi-top">
            <div className="ms-kpi-icon-wrap ms-icon-mant">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
              </svg>
            </div>
            <span className="ms-kpi-number">{kpiCounts.mantenimiento}</span>
          </div>
          <div className="ms-kpi-bottom">
            <span className="ms-kpi-label">Mantenim.</span>
            <span className="ms-kpi-unit">salones</span>
          </div>
        </button>
      </div>

      {/* ─── 4. BARRA DE CHIPS DE FILTRO RÁPIDO ─── */}
      <div className="ms-chips-scroller">
        <button
          className={`ms-chip ${activeFilter === 'todas' ? 'active' : ''}`}
          onClick={() => setActiveFilter('todas')}
        >
          Todas ({kpiCounts.total})
        </button>
        <button
          className={`ms-chip ${activeFilter === 'libres' ? 'active' : ''}`}
          onClick={() => setActiveFilter('libres')}
        >
          Libres ({kpiCounts.libres})
        </button>
        <button
          className={`ms-chip ${activeFilter === 'parcial' ? 'active' : ''}`}
          onClick={() => setActiveFilter('parcial')}
        >
          Parcial ({kpiCounts.parcial})
        </button>
        <button
          className={`ms-chip ${activeFilter === 'ocupados' ? 'active' : ''}`}
          onClick={() => setActiveFilter('ocupados')}
        >
          Ocupados ({kpiCounts.ocupados})
        </button>
        <button
          className={`ms-chip ${activeFilter === 'grandes' ? 'active' : ''}`}
          onClick={() => setActiveFilter('grandes')}
        >
          Grandes (&gt;150)
        </button>
        {kpiCounts.mantenimiento > 0 && (
          <button
            className={`ms-chip ${activeFilter === 'mantenimiento' ? 'active' : ''}`}
            onClick={() => setActiveFilter('mantenimiento')}
          >
            Mantenimiento ({kpiCounts.mantenimiento})
          </button>
        )}
      </div>

      <MobileSalonesViews
        activeViewMode={activeViewMode}
        salonesWithBlocks={salonesWithBlocks}
        setActiveFilter={setActiveFilter}
        isTodaySelected={isTodaySelected}
        formattedHeaderDate={formattedHeaderDate}
        TIMELINE_BLOCKS={TIMELINE_BLOCKS}
        currentBlockId={currentBlockId}
        setSelectedBlockInfo={setSelectedBlockInfo}
        filteredSalones={filteredSalones}
        handleBookSalonFull={handleBookSalonFull}
        handleBookFreeSlot={handleBookFreeSlot}
        handleOpenEvent={handleOpenEvent}
      />

      {/* ─── 6. CÓDIGO DE COLORES OPERATIVO (DESPLEGABLE AL FINAL) ─── */}
      <div className="ms-legend-section">
        <button
          type="button"
          className="ms-legend-toggle"
          onClick={() => setShowLegend(prev => !prev)}
        >
          <div className="ms-legend-toggle-left">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '8px' }}>
              <circle cx="12" cy="12" r="10" />
              <path d="M12 2a14.5 14.5 0 0 0 0 20 10 10 0 0 0 0-20" />
            </svg>
            <span className="ms-legend-title">CÓDIGO DE COLORES OPERATIVO</span>
          </div>
          <div className="ms-legend-toggle-right">
            <span className="ms-legend-count">{STATUS_META_LIST.length} Estados</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ transform: showLegend ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease', marginLeft: '6px' }}>
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </div>
        </button>

        {showLegend && (
          <div className="ms-legend-content">
            <div className="ms-legend-grid">
              {STATUS_META_LIST.map(st => (
                <div key={st.key} className="ms-legend-item">
                  <span className="ms-legend-color-dot" style={{ backgroundColor: st.color }}></span>
                  <span className="ms-legend-name">{st.key}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Espaciador inferior para no tapar con la barra fija */}
      <div className="ms-bottom-spacer"></div>

      {/* ─── 7. BARRA INFERIOR UNIFICADA (VISTA TIMELINE / TARJETAS + NUEVA RESERVA) ─── */}
      <nav className="ms-bottom-bar-unified" aria-label="Controles principales">
        <button
          type="button"
          className={`ms-bottom-view-btn ${activeViewMode === 'timeline' ? 'ms-view-timeline-active' : ''}`}
          onClick={() => setActiveViewMode(prev => prev === 'timeline' ? 'cards' : 'timeline')}
          aria-label={activeViewMode === 'timeline' ? 'Cambiar a vista de tarjetas' : 'Cambiar a vista de timeline'}
        >
          {activeViewMode === 'timeline' ? (
            <>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="14" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
              </svg>
              <span>Vista Tarjetas</span>
            </>
          ) : (
            <>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="20" x2="18" y2="4" />
                <line x1="12" y1="20" x2="12" y2="4" />
                <line x1="6" y1="20" x2="6" y2="4" />
              </svg>
              <span>Vista Timeline</span>
            </>
          )}
        </button>

        <button
          type="button"
          className="ms-bottom-new-btn"
          onClick={handleCreateNewReservation}
          aria-label="Crear nueva reserva"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          <span>Nueva reserva</span>
        </button>
      </nav>

      <MobileSalonesModals
        showMonthPicker={showMonthPicker}
        setShowMonthPicker={setShowMonthPicker}
        setPickerYear={setPickerYear}
        pickerYear={pickerYear}
        MONTH_LIST={MONTH_LIST}
        currentDate={currentDate}
        handleSelectMonth={handleSelectMonth}
        exactDateValue={exactDateValue}
        setExactDateValue={setExactDateValue}
        handleApplyExactDate={handleApplyExactDate}
        setCurrentDate={setCurrentDate}
        selectedBlockInfo={selectedBlockInfo}
        setSelectedBlockInfo={setSelectedBlockInfo}
        handleBookFreeSlot={handleBookFreeSlot}
        handleBookSalonFull={handleBookSalonFull}
        handleOpenEvent={handleOpenEvent}
      />

      {/* ─── ESTILOS CSS DEDICADOS PARA LA VISTA MÓVIL ─── */}
    </div>
  );
}
