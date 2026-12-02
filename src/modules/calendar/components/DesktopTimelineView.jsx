import React, { useState, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { STATUS_META } from '../constants';
import './DesktopTimelineView.css';

const DAY_START_HOUR = 6;  // 06:00
const DAY_END_HOUR = 24;   // 24:00
const MIN_SLOT_MINUTES = 60; // 1 hora mínima para considerar libre

function timeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function minutesToTime(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatDateIso(d) {
  if (!d || !(d instanceof Date) || isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getStartOfWeekMonday(date) {
  const d = new Date(date);
  const day = d.getDay();
  // domingo = 0 -> queremos lunes como día 0
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function getEventCodeBadge(evt) {
  if (!evt) return '';
  const isPre = (evt.status || '').toLowerCase().includes('pre');
  const rawId = String(evt.id || '').replace(/[^0-9]/g, '');
  const idNum = rawId ? rawId.slice(-3) : '294';
  if (isPre) return `PR-${idNum}`;
  return `#EV-${idNum}`;
}

function getEventCardStyle(status = '') {
  const st = (status || '').toLowerCase();
  if (st.includes('confirm')) {
    return {
      bg: '#fff1f2',
      border: '#fecdd3',
      text: '#881337',
      statusText: '#be123c',
      badgeBg: '#ffe4e6',
      badgeBorder: '#fca5a5',
      badgeText: '#9f1239',
      icon: '📑'
    };
  }
  if (st.includes('cotiz') || st.includes('proceso') || st.includes('seguim') || st.includes('1er')) {
    return {
      bg: '#fffbeb',
      border: '#fde68a',
      text: '#78350f',
      statusText: '#b45309',
      badgeBg: '#fef3c7',
      badgeBorder: '#fcd34d',
      badgeText: '#92400e',
      icon: '📑'
    };
  }
  if (st.includes('pre') || st.includes('espera')) {
    return {
      bg: '#f5f3ff',
      border: '#ddd6fe',
      text: '#4c1d95',
      statusText: '#6d28d9',
      badgeBg: '#ede9fe',
      badgeBorder: '#c4b5fd',
      badgeText: '#5b21b6',
      icon: '📑'
    };
  }
  if (st.includes('manten')) {
    return {
      bg: '#faf5ff',
      border: '#e9d5ff',
      text: '#581c87',
      statusText: '#7e22ce',
      badgeBg: '#f3e8ff',
      badgeBorder: '#d8b4fe',
      badgeText: '#6b21a8',
      icon: '🔧'
    };
  }
  return {
    bg: '#f8fafc',
    border: '#e2e8f0',
    text: '#1e293b',
    statusText: '#475569',
    badgeBg: '#f1f5f9',
    badgeBorder: '#cbd5e1',
    badgeText: '#334155',
    icon: '📑'
  };
}

export default function DesktopTimelineView({
  events = [],
  salones = [],
  salonCapacities = {},
  disabledSalones = [],
  users = [],
  currentDate = new Date(),
  setCurrentDate = () => {},
  searchQuery = '',
  roomFilter = 'all',
  sellerFilter = 'all',
  statusFilter = 'all'
}) {
  const navigate = useNavigate();

  // Modo de vista interno: 'timeline' (Matriz de 6 bloques) o 'cards' (Tarjetas detalladas)
  const [displayMode, setDisplayMode] = useState('timeline');
  const [activeFilter, setActiveFilter] = useState('todas'); // 'todas' | 'libres' | 'parcial' | 'ocupados' | 'mantenimiento' | 'grandes'
  const [selectedBlockInfo, setSelectedBlockInfo] = useState(null);
  const [hoveredBlock, setHoveredBlock] = useState(null);

  const selectedDateStr = useMemo(() => formatDateIso(currentDate), [currentDate]);
  const todayStr = useMemo(() => formatDateIso(new Date()), []);
  const isTodaySelected = selectedDateStr === todayStr;

  // Salones activos (sin inhabilitados)
  const activeSalones = useMemo(() => {
    return salones
      .map(s => typeof s === 'string' ? s : (s?.name || s?.label || ''))
      .filter(s => s && !disabledSalones.includes(s));
  }, [salones, disabledSalones]);

  // Mapa de usuarios para vendedores
  const usersMap = useMemo(() => {
    const map = new Map();
    (users || []).forEach(u => {
      const id = String(u?.id || u?.userId || '');
      const name = u?.name || u?.nombre || '';
      if (id && name) map.set(id, name);
    });
    return map;
  }, [users]);

  // 6 bloques estándar (10h, 12h, 14h, 16h, 18h, 20h)
  const TIMELINE_BLOCKS = useMemo(() => [
    { id: '10h', label: '10h', startMin: 8 * 60, endMin: 11 * 60, title: '08:00 - 11:00', start: '08:00', end: '11:00' },
    { id: '12h', label: '12h', startMin: 11 * 60, endMin: 13 * 60, title: '11:00 - 13:00', start: '11:00', end: '13:00' },
    { id: '14h', label: '14h', startMin: 13 * 60, endMin: 15 * 60, title: '13:00 - 15:00', start: '13:00', end: '15:00' },
    { id: '16h', label: '16h', startMin: 15 * 60, endMin: 17 * 60, title: '15:00 - 17:00', start: '15:00', end: '17:00' },
    { id: '18h', label: '18h', startMin: 17 * 60, endMin: 19 * 60, title: '17:00 - 19:00', start: '17:00', end: '19:00' },
    { id: '20h', label: '20h', startMin: 19 * 60, endMin: 23 * 60, title: '19:00 - 23:00', start: '19:00', end: '23:00' },
  ], []);

  // Bloque actual en tiempo real si estamos en HOY
  const currentBlockId = useMemo(() => {
    if (!isTodaySelected) return null;
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const matched = TIMELINE_BLOCKS.find(b => nowMin >= b.startMin && nowMin < b.endMin);
    return matched ? matched.id : (nowMin < 8 * 60 ? '10h' : '20h');
  }, [isTodaySelected, TIMELINE_BLOCKS]);

  // ─── TIRA SEMANAL COMPACTA DE 7 DÍAS ───
  const weekDays = useMemo(() => {
    const monday = getStartOfWeekMonday(currentDate);
    const dayNames = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const iso = formatDateIso(d);

      const dayEvts = (events || []).filter(e => {
        if (e.status === 'Cancelado' || e.status === 'Perdido' || e.status === 'Mantenimiento Realizado') return false;
        return String(e.date || '').slice(0, 10) === iso;
      });

      const uniqueStatuses = Array.from(new Set(dayEvts.map(e => e.status).filter(Boolean)));
      const dotColors = uniqueStatuses.map(st => {
        const meta = STATUS_META[st];
        return meta?.color || '#3b82f6';
      }).slice(0, 3);

      return {
        date: d,
        iso,
        dayName: dayNames[i],
        dayNum: d.getDate(),
        isToday: iso === todayStr,
        isSelected: iso === selectedDateStr,
        isWeekend: i >= 5,
        eventCount: dayEvts.length,
        dotColors: dotColors.length > 0 ? dotColors : ['#10b981']
      };
    });
  }, [currentDate, events, selectedDateStr, todayStr]);

  // ─── COMPUTAR ESTADO DE SALONES PARA LA FECHA SELECCIONADA ───
  const salonesStatusList = useMemo(() => {
    const dayStartMin = DAY_START_HOUR * 60; // 360 (06:00)
    const dayEndMin = DAY_END_HOUR * 60;     // 1440 (24:00)
    const totalDayHours = DAY_END_HOUR - DAY_START_HOUR; // 18h

    return activeSalones.map(salonName => {
      const capacity = salonCapacities[salonName] || 0;

      // Eventos del salón en la fecha seleccionada (fila diaria exacta + salón exacto)
      const target = salonName.trim().toLowerCase();
      const salonEvents = (events || []).filter(e => {
        if (e.status === 'Cancelado' || e.status === 'Perdido' || e.status === 'Mantenimiento Realizado') return false;
        if (String(e.date || '').slice(0, 10) !== selectedDateStr) return false;
        return String(e.salon || '').trim().toLowerCase() === target;
      });

      // Mantenimiento
      const maintenanceEvt = salonEvents.find(e => e.status === 'Mantenimiento');
      if (maintenanceEvt) {
        return {
          salonName,
          capacity,
          category: capacity > 150 ? 'grande' : 'estandar',
          statusType: 'mantenimiento',
          badgeText: 'Mantenimiento',
          badgeClass: 'dt-badge-maintenance',
          accentColor: '#8a2be2',
          maintenanceInfo: {
            title: maintenanceEvt.name || 'Mantenimiento programado',
            description: maintenanceEvt.notes || 'Área bajo labores de mantenimiento.',
            hours: `${maintenanceEvt.startTime || '06:00'} - ${maintenanceEvt.endTime || '24:00'}`
          },
          events: salonEvents,
          timeline: []
        };
      }

      // Si no hay eventos -> 100% Libre
      if (salonEvents.length === 0) {
        return {
          salonName,
          capacity,
          category: capacity > 150 ? 'grande' : 'estandar',
          statusType: 'libres',
          badgeText: 'Libre todo el día',
          badgeClass: 'dt-badge-available',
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

      // Con eventos: ordenamos cronológicamente y respetamos margen de 1h alrededor de Confirmado / Pre reserva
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
          ? 'Ocupado todo el día' 
          : `Parcial (${salonEvents.length} evt)`,
        badgeClass: isFullDay ? 'dt-badge-occupied' : 'dt-badge-partial',
        accentColor: isFullDay ? '#ef4444' : '#3b82f6',
        events: salonEvents,
        timeline
      };
    });
  }, [activeSalones, salonCapacities, events, selectedDateStr, usersMap]);

  // ─── CONTEOS DE KPIS ───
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
      ocupados: ocupados + parcial,
      ocupadosExclusivos: ocupados,
      mantenimiento
    };
  }, [salonesStatusList]);

  // ─── FILTRADO INTEGRADO (CHIPS + TOPBAR SEARCH / FILTERS) ───
  const filteredSalones = useMemo(() => {
    return salonesStatusList.filter(s => {
      // 1. Chip rápido
      if (activeFilter === 'libres' && s.statusType !== 'libres') return false;
      if (activeFilter === 'parcial' && s.statusType !== 'parcial') return false;
      if (activeFilter === 'ocupados' && s.statusType !== 'ocupados' && s.statusType !== 'parcial') return false;
      if (activeFilter === 'mantenimiento' && s.statusType !== 'mantenimiento') return false;
      if (activeFilter === 'grandes' && (s.capacity || 0) < 150) return false;

      // 2. Filtro de salón de Topbar
      if (roomFilter && roomFilter !== 'all') {
        if (s.salonName.toLowerCase() !== roomFilter.toLowerCase()) return false;
      }

      // 3. Filtro de estado de Topbar
      if (statusFilter && statusFilter !== 'all') {
        if (statusFilter === 'Mantenimiento') {
          if (s.statusType !== 'mantenimiento') return false;
        } else {
          const hasMatchingEvent = (s.events || []).some(e => e.status === statusFilter);
          if (!hasMatchingEvent) return false;
        }
      }

      // 4. Filtro de vendedor de Topbar
      if (sellerFilter && sellerFilter !== 'all') {
        const hasMatchingSeller = (s.events || []).some(e => {
          const sId = String(e.userId || '');
          const sName = usersMap.get(sId) || e.seller || '';
          return sId === String(sellerFilter) || sName.toLowerCase().includes(sellerFilter.toLowerCase());
        });
        if (!hasMatchingSeller) return false;
      }

      // 5. Búsqueda de Topbar
      if (searchQuery && searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = s.salonName.toLowerCase().includes(q);
        const matchEvents = (s.events || []).some(e => 
          (e.name || '').toLowerCase().includes(q) ||
          (e.client || '').toLowerCase().includes(q) ||
          (e.clientName || '').toLowerCase().includes(q) ||
          (e.seller || '').toLowerCase().includes(q)
        );
        if (!matchName && !matchEvents) return false;
      }

      return true;
    });
  }, [salonesStatusList, activeFilter, roomFilter, statusFilter, sellerFilter, searchQuery, usersMap]);

  // ─── SALONES CON SUS 6 BLOQUES MAPEADOS ───
  const salonesWithBlocks = useMemo(() => {
    return filteredSalones.map(s => {
      const blocks = TIMELINE_BLOCKS.map(block => {
        if (s.statusType === 'mantenimiento') {
          return {
            blockId: block.id,
            blockTitle: block.title,
            start: block.start,
            end: block.end,
            status: 'maintenance',
            pillVariant: 'maintenance',
            cardStyle: getEventCardStyle('Mantenimiento'),
            codeBadge: 'MNT',
            label: 'Mantenimiento',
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

          const sellerName = usersMap.get(String(evt.userId)) || evt.seller || 'Ventas';
          const quoteTotal = evt.quote?.total || (evt.quote ? Number(evt.quote) : 0);
          const cardStyle = getEventCardStyle(evt.status);
          const codeBadge = getEventCodeBadge(evt);

          return {
            blockId: block.id,
            blockTitle: block.title,
            start: block.start,
            end: block.end,
            status: 'occupied',
            event: {
              ...evt,
              sellerName,
              quoteTotal
            },
            cardStyle,
            codeBadge,
            pillVariant,
            accentColor: accent,
            bgColor: bg
          };
        }

        return {
          blockId: block.id,
          blockTitle: block.title,
          start: block.start,
          end: block.end,
          status: 'free',
          pillVariant: 'free',
          label: 'Libre',
          accentColor: '#10b981',
          bgColor: '#d1fae5'
        };
      });

      return {
        ...s,
        timelineBlocks: blocks
      };
    });
  }, [filteredSalones, TIMELINE_BLOCKS, usersMap]);

  // ─── NAVEGACIÓN SEMANAL ───
  const handlePrevWeek = useCallback(() => {
    const d = new Date(currentDate);
    d.setDate(d.getDate() - 7);
    setCurrentDate(d);
  }, [currentDate, setCurrentDate]);

  const handleNextWeek = useCallback(() => {
    const d = new Date(currentDate);
    d.setDate(d.getDate() + 7);
    setCurrentDate(d);
  }, [currentDate, setCurrentDate]);

  // ─── ACCIONES DE RESERVA Y APERTURA ───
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

  return (
    <main className="dt-workspace" data-purpose="timeline-workspace">
      {/* BEGIN: Calendar Day Pills and Quick Statistics Filter Bar */}
      <section className="dt-ribbon-bar" data-purpose="date-selector-pills">
        {/* Weekday Navigation Pills */}
        <div className="dt-weekday-nav">
          <button
            type="button"
            className="dt-week-arrow-btn"
            onClick={handlePrevWeek}
            title="Semana anterior"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>

          {weekDays.map(day => {
            const isSelected = day.isSelected;
            return (
              <button
                key={day.iso}
                type="button"
                className={`dt-day-pill ${isSelected ? 'dt-day-pill-active' : ''}`}
                onClick={() => setCurrentDate(new Date(day.date.getTime()))}
                title={`${day.dayName} ${day.dayNum} (${day.eventCount} eventos)`}
              >
                <span className="dt-day-name">{day.dayName}</span>
                <span className="dt-day-num">{day.dayNum}</span>
                {isSelected ? (
                  <span className="dt-day-pulse-dot" />
                ) : day.eventCount > 0 ? (
                  <span
                    className="dt-day-status-dot"
                    style={{
                      backgroundColor: day.isWeekend ? '#f43f5e' : (day.dotColors[0] || '#10b981')
                    }}
                  />
                ) : null}
              </button>
            );
          })}

          <button
            type="button"
            className="dt-week-arrow-btn"
            onClick={handleNextWeek}
            title="Semana siguiente"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>
        </div>

        {/* Filter Count Badges & Grid/Card switch */}
        <div className="dt-ribbon-right">
          <div className="dt-kpi-container">
            <button
              type="button"
              className={`dt-kpi-item ${activeFilter === 'todas' ? 'dt-kpi-all' : ''}`}
              onClick={() => setActiveFilter('todas')}
              title="Ver todos los salones"
            >
              <span>Todos</span>
              <span className="dt-kpi-pill-cnt">{kpiCounts.total}</span>
            </button>

            <button
              type="button"
              className={`dt-kpi-item dt-kpi-emerald ${activeFilter === 'libres' ? 'dt-kpi-active-emerald' : ''}`}
              onClick={() => setActiveFilter(activeFilter === 'libres' ? 'todas' : 'libres')}
              title="Filtrar salones libres todo el día"
            >
              <span className="dt-kpi-dot dt-dot-emerald" />
              <span>Libres</span>
              <span style={{ fontWeight: 700 }}>{kpiCounts.libres}</span>
            </button>

            <button
              type="button"
              className={`dt-kpi-item dt-kpi-indigo ${activeFilter === 'parcial' ? 'dt-kpi-active-indigo' : ''}`}
              onClick={() => setActiveFilter(activeFilter === 'parcial' ? 'todas' : 'parcial')}
              title="Filtrar salones con ocupación parcial"
            >
              <span className="dt-kpi-dot dt-dot-indigo" />
              <span>Parcial</span>
              <span style={{ fontWeight: 700 }}>{kpiCounts.parcial}</span>
            </button>

            <button
              type="button"
              className={`dt-kpi-item dt-kpi-rose ${activeFilter === 'ocupados' ? 'dt-kpi-active-rose' : ''}`}
              onClick={() => setActiveFilter(activeFilter === 'ocupados' ? 'todas' : 'ocupados')}
              title="Filtrar salones con eventos confirmados u ocupados"
            >
              <span className="dt-kpi-dot dt-dot-rose" />
              <span>Ocupados</span>
              <span style={{ fontWeight: 700 }}>{kpiCounts.ocupados}</span>
            </button>

            <button
              type="button"
              className={`dt-kpi-item dt-kpi-pax ${activeFilter === 'grandes' ? 'dt-kpi-active-dark' : ''}`}
              onClick={() => setActiveFilter(activeFilter === 'grandes' ? 'todas' : 'grandes')}
              title="Filtrar salones con capacidad mayor a 150 comensales"
            >
              <span>&gt;150 PAX</span>
            </button>
          </div>

          {/* Grid / Card switch */}
          <div className="dt-view-switch">
            <button
              type="button"
              className={`dt-view-switch-btn ${displayMode === 'timeline' ? 'dt-view-switch-btn-active' : ''}`}
              onClick={() => setDisplayMode('timeline')}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="3" width="4" height="18" rx="1" />
                <rect x="10" y="3" width="4" height="18" rx="1" />
                <rect x="16" y="3" width="4" height="18" rx="1" />
              </svg>
              <span>Matriz</span>
            </button>
            <button
              type="button"
              className={`dt-view-switch-btn ${displayMode === 'cards' ? 'dt-view-switch-btn-active' : ''}`}
              onClick={() => setDisplayMode('cards')}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="8" y1="6" x2="21" y2="6" />
                <line x1="8" y1="12" x2="21" y2="12" />
                <line x1="8" y1="18" x2="21" y2="18" />
                <line x1="3" y1="6" x2="3.01" y2="6" />
                <line x1="3" y1="12" x2="3.01" y2="12" />
                <line x1="3" y1="18" x2="3.01" y2="18" />
              </svg>
              <span>Tarjetas</span>
            </button>
          </div>
        </div>
      </section>

      {/* BEGIN: Venue Scheduling Timeline Table (12-column grid) */}
      {displayMode === 'timeline' ? (
        <div className="dt-timeline-grid-container" data-purpose="timeline-grid-container">
        <div className="dt-timeline-card">
          {/* Table Header / Timeline Hours */}
          <div className="dt-grid-12 dt-header-row">
            {/* Salón Column Header (col-span-3) */}
            <div className="dt-col-span-3 dt-salon-header-cell">
              <span className="dt-sh-label">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
                  <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
                  <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
                  <path d="M10 6h4" />
                  <path d="M10 10h4" />
                  <path d="M10 14h4" />
                  <path d="M10 18h4" />
                </svg>
                <span>SALÓN / ÁREA</span>
              </span>
              <span className="dt-sh-badge">
                {salonesWithBlocks.length} ÁREAS
              </span>
            </div>

            {/* Time Intervals Headers (col-span-9, grid-cols-6) */}
            <div className="dt-col-span-9 dt-grid-6 dt-header-intervals">
              {TIMELINE_BLOCKS.map(b => {
                const isActiveTime = currentBlockId === b.id;
                return (
                  <div key={b.id} className={`dt-interval-header-cell ${isActiveTime ? 'dt-interval-active-bg' : ''}`}>
                    <div className={`dt-interval-code ${isActiveTime ? 'dt-interval-active-code' : ''}`}>
                      <span>{b.label.toUpperCase()}</span>
                      {isActiveTime && <span className="dt-actual-badge">ACTUAL</span>}
                    </div>
                    <div className={`dt-interval-range ${isActiveTime ? 'dt-interval-active-range' : ''}`}>
                      {b.title}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Table Body Venue Rows */}
          <div className="dt-body-rows">
            {salonesWithBlocks.length === 0 ? (
              <div className="dt-empty-row">
                <p>No hay salones bajo este filtro para la fecha seleccionada.</p>
                <button type="button" onClick={() => setActiveFilter('todas')}>Ver todos los salones</button>
              </div>
            ) : (
              salonesWithBlocks.map(s => {
                const isAllFree = s.statusType === 'libres';
                return (
                  <div key={s.salonName} className="dt-grid-12 dt-venue-row group">
                    {/* Columna Salón (col-span-3) */}
                    <div className="dt-col-span-3 dt-venue-cell">
                      <div>
                        <h3 className="dt-venue-name">{s.salonName}</h3>
                        <div className="dt-venue-meta-line">
                          {s.capacity > 0 && (
                            <span className="dt-cap-pill">Cap. {s.capacity} PAX</span>
                          )}
                          <span className={`dt-vstatus-pill dt-vstatus-${s.statusType}`}>
                            <span className="dt-vstatus-dot" />
                            <span>
                              {s.statusType === 'libres' ? 'Libre día' : s.statusType === 'parcial' ? 'Parcial' : s.statusType === 'ocupados' ? 'Ocupado' : 'Mantenimiento'}
                            </span>
                          </span>
                        </div>
                      </div>
                      {isAllFree && (
                        <button
                          type="button"
                          className="dt-btn-full-day"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleBookSalonFull(s.salonName);
                          }}
                          title="Reservar todo el día en este salón"
                        >
                          + Todo el día
                        </button>
                      )}
                    </div>

                    {/* Bloques de Horas (col-span-9, grid-cols-6) */}
                    <div className="dt-col-span-9 dt-grid-6 dt-slots-grid">
                      {s.timelineBlocks.map(block => {
                        const isFree = block.status === 'free';
                        const isOccupied = block.status === 'occupied';
                        const isActiveTime = currentBlockId === block.blockId;

                        if (isFree) {
                          return (
                            <button
                              key={block.blockId}
                              type="button"
                              className={`dt-slot-free-btn ${isActiveTime ? 'dt-slot-free-active' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleBookFreeSlot(s.salonName, block.start, block.end);
                              }}
                              onMouseEnter={(e) => {
                                const rect = e.currentTarget.getBoundingClientRect();
                                setHoveredBlock({
                                  salonName: s.salonName,
                                  capacity: s.capacity,
                                  blockTitle: block.blockTitle,
                                  status: 'free',
                                  x: rect.left + rect.width / 2,
                                  y: rect.top
                                });
                              }}
                              onMouseLeave={() => setHoveredBlock(null)}
                              title={`Libre: ${block.start} a ${block.end}. Clic para reservar.`}
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                              <span>Libre</span>
                              <span className="dt-slot-subtext">+ Reservar</span>
                            </button>
                          );
                        }

                        if (isOccupied && block.event) {
                          const stLower = String(block.event.status || '').toLowerCase();
                          let statusTheme = 'amber';
                          let statusLabel = 'Cotizado';
                          let badgeCode = block.codeBadge || `#EV-${block.event.id}`;
                          
                          if (stLower.includes('confirm') || stLower.includes('ganad') || stLower.includes('pagad')) {
                            statusTheme = 'rose';
                            statusLabel = 'Confirmado';
                          } else if (stLower.includes('pre') || stLower.includes('bloqueo')) {
                            statusTheme = 'indigo';
                            statusLabel = 'Pre-reserva';
                            if (!block.codeBadge) badgeCode = `PR-${block.event.id}`;
                          }

                          return (
                            <div
                              key={block.blockId}
                              className={`dt-slot-card dt-slot-card-${statusTheme}`}
                              onClick={() => {
                                setHoveredBlock(null);
                                setSelectedBlockInfo({
                                  salonName: s.salonName,
                                  capacity: s.capacity,
                                  blockTitle: block.blockTitle,
                                  blockLabel: block.blockId,
                                  start: block.start,
                                  end: block.end,
                                  status: block.status,
                                  event: block.event
                                });
                              }}
                              onMouseEnter={(e) => {
                                const rect = e.currentTarget.getBoundingClientRect();
                                setHoveredBlock({
                                  salonName: s.salonName,
                                  capacity: s.capacity,
                                  blockTitle: block.blockTitle,
                                  status: 'occupied',
                                  event: block.event,
                                  x: rect.left + rect.width / 2,
                                  y: rect.top
                                });
                              }}
                              onMouseLeave={() => setHoveredBlock(null)}
                            >
                              <div className="dt-slot-card-top">
                                <span className="dt-slot-status-label">
                                  {statusTheme === 'rose' ? (
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                                      <polyline points="22 4 12 14.01 9 11.01" />
                                    </svg>
                                  ) : statusTheme === 'indigo' ? (
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
                                    </svg>
                                  ) : (
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                                      <polyline points="14 2 14 8 20 8" />
                                      <line x1="16" y1="13" x2="8" y2="13" />
                                      <line x1="16" y1="17" x2="8" y2="17" />
                                      <line x1="10" y1="9" x2="8" y2="9" />
                                    </svg>
                                  )}
                                  <span>{statusLabel}</span>
                                </span>
                                <span className="dt-slot-code-badge">{badgeCode}</span>
                              </div>
                              <span className="dt-slot-card-title truncate" title={block.event.name}>
                                {block.event.name} {block.event.pax > 0 ? `· ${block.event.pax}p` : ''}
                              </span>
                            </div>
                          );
                        }

                        // Mantenimiento
                        return (
                          <div
                            key={block.blockId}
                            className="dt-slot-card dt-slot-card-purple"
                            onClick={() => {
                              setHoveredBlock(null);
                              setSelectedBlockInfo({
                                salonName: s.salonName,
                                capacity: s.capacity,
                                blockTitle: block.blockTitle,
                                blockLabel: block.blockId,
                                start: block.start,
                                end: block.end,
                                status: 'maintenance'
                              });
                            }}
                          >
                            <div className="dt-slot-card-top">
                              <span className="dt-slot-status-label">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
                                </svg>
                                <span>Mantenimiento</span>
                              </span>
                              <span className="dt-slot-code-badge">MNT</span>
                            </div>
                            <span className="dt-slot-card-title truncate">Labores preventivas</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
      ) : (
        /* ─── VISTA ALTERNATIVA: TARJETAS DETALLADAS CRONOLÓGICAS (GRID MULTI-COLUMNA) ─── */
        <div className="dt-cards-container" data-purpose="cards-container">
          {filteredSalones.length === 0 ? (
            <div className="dt-cards-empty">
              <div className="dt-cards-empty-card">
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <p className="dt-empty-title">No se encontraron áreas bajo los filtros actuales</p>
                <p className="dt-empty-sub">Prueba cambiando el filtro de estado, vendedor o la búsqueda.</p>
              </div>
            </div>
          ) : (
            filteredSalones.map(salon => {
              return (
                <div
                  key={salon.salonName}
                  className="dt-card-salon"
                  style={{ borderTopColor: salon.accentColor || '#4f46e5' }}
                >
                  <div className="dt-cs-header">
                    <div>
                      <h3 className="dt-cs-title">{salon.salonName}</h3>
                      <div className="dt-cs-meta-row">
                        {salon.capacity > 0 && <span className="dt-cs-cap">CAP. {salon.capacity} PAX</span>}
                        <span className={`dt-status-pill-small ${salon.badgeClass}`}>{salon.badgeText}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="dt-cs-book-all"
                      onClick={() => handleBookSalonFull(salon.salonName)}
                    >
                      + Todo el día
                    </button>
                  </div>

                  {/* Si está en mantenimiento */}
                  {salon.statusType === 'mantenimiento' ? (
                    <div className="dt-cs-maint-box">
                      <div className="dt-cs-maint-header">
                        <span>🔧 {salon.maintenanceInfo?.title || 'Mantenimiento programado'}</span>
                        <span className="dt-cs-maint-time">{salon.maintenanceInfo?.hours || '06:00 - 24:00'}</span>
                      </div>
                      {salon.maintenanceInfo?.description && (
                        <p className="dt-cs-maint-desc">{salon.maintenanceInfo.description}</p>
                      )}
                    </div>
                  ) : (
                    <>
                      {/* Timeline visualizador de ocupación */}
                      <div className="dt-cs-timeline-bar">
                        <div className="dt-cs-timeline-hours">
                          <span>06:00</span>
                          <span>12:00</span>
                          <span>18:00</span>
                          <span>24:00</span>
                        </div>
                        <div className="dt-cs-track">
                          {(salon.timeline || []).map((item, idx) => {
                            const startM = timeToMinutes(item.startTime);
                            const endM = timeToMinutes(item.endTime);
                            const leftPercent = Math.max(0, ((startM - 360) / 1080) * 100);
                            const widthPercent = Math.max(1, ((endM - startM) / 1080) * 100);

                            if (item.type === 'free') {
                              return (
                                <div
                                  key={idx}
                                  className="dt-cs-seg dt-cs-seg-free"
                                  style={{ left: `${leftPercent}%`, width: `${widthPercent}%` }}
                                  title={`Libre: ${item.startTime} - ${item.endTime} (${item.durationHours}h)`}
                                  onClick={() => handleBookFreeSlot(salon.salonName, item.startTime, item.endTime)}
                                />
                              );
                            }

                            return (
                              <div
                                key={idx}
                                className="dt-cs-seg dt-cs-seg-occupied"
                                style={{
                                  left: `${leftPercent}%`,
                                  width: `${widthPercent}%`,
                                  backgroundColor: item.statusColor || '#ef4444'
                                }}
                                title={`${item.name} (${item.startTime} - ${item.endTime})`}
                                onClick={() => handleOpenEvent(item.id)}
                              />
                            );
                          })}
                        </div>
                      </div>

                      {/* Desglose de bloques libres y eventos */}
                      <div className="dt-cs-body-items">
                        {(salon.timeline || []).map((item, idx) => {
                          if (item.type === 'free') {
                            return (
                              <div key={idx} className="dt-cs-slot-free">
                                <div className="dt-cs-slot-info">
                                  <span className="dt-cs-slot-badge-free">DISPONIBLE</span>
                                  <span className="dt-cs-slot-hours">{item.startTime} - {item.endTime}</span>
                                  <span className="dt-cs-slot-dur">({item.durationHours}h)</span>
                                </div>
                                <button
                                  type="button"
                                  className="dt-cs-slot-btn"
                                  onClick={() => handleBookFreeSlot(salon.salonName, item.startTime, item.endTime)}
                                >
                                  + Reservar
                                </button>
                              </div>
                            );
                          }

                          return (
                            <div
                              key={idx}
                              className="dt-cs-event-card"
                              style={{ borderLeftColor: item.statusColor || '#4f46e5' }}
                            >
                              <div className="dt-cs-evt-top">
                                <span
                                  className="dt-cs-evt-status"
                                  style={{
                                    backgroundColor: `${item.statusColor}18`,
                                    color: item.statusColor,
                                    borderColor: `${item.statusColor}40`
                                  }}
                                >
                                  {item.status?.toUpperCase()}
                                </span>
                                <span className="dt-cs-evt-hours">{item.startTime} - {item.endTime}</span>
                              </div>
                              <h4 className="dt-cs-evt-title">{item.name}</h4>
                              <div className="dt-cs-evt-details">
                                {item.pax > 0 && <span>👤 {item.pax} PAX</span>}
                                {item.seller && <span>🏷️ {item.seller}</span>}
                                {item.client && <span>🏢 {item.client}</span>}
                              </div>
                              <div className="dt-cs-evt-footer">
                                {item.quoteTotal > 0 ? (
                                  <span className="dt-cs-evt-quote">
                                    Cot: Q {Number(item.quoteTotal).toLocaleString('es-GT', { minimumFractionDigits: 2 })}
                                  </span>
                                ) : (
                                  <span className="dt-cs-evt-quote" style={{ color: '#94a3b8' }}>
                                    Sin cotización
                                  </span>
                                )}
                                <button
                                  type="button"
                                  className="dt-cs-evt-link"
                                  onClick={() => handleOpenEvent(item.id)}
                                >
                                  Ver reserva →
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* BEGIN: Bottom Status Legend Bar */}
      <footer className="dt-status-legend-bar" data-purpose="status-legend-bar">
        <div className="dt-sl-left">
          <span className="dt-sl-title">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
            <span>CÓDIGO DE ESTADOS:</span>
          </span>
          <div className="dt-sl-item">
            <span className="dt-sl-dot dt-dot-emerald" />
            <span>Libre</span>
          </div>
          <div className="dt-sl-item">
            <span className="dt-sl-dot dt-dot-rose" />
            <span>Confirmado</span>
          </div>
          <div className="dt-sl-item">
            <span className="dt-sl-dot dt-dot-amber" />
            <span>Cotizado</span>
          </div>
          <div className="dt-sl-item">
            <span className="dt-sl-dot dt-dot-indigo" />
            <span>Pre-reserva</span>
          </div>
          <div className="dt-sl-item">
            <span className="dt-sl-dot dt-dot-purple" />
            <span>Mantenimiento</span>
          </div>
        </div>

        <div className="dt-sl-right">
          <span>Zona Horaria: <strong className="dt-sl-bold">GMT-6 (Guatemala)</strong></span>
          <span className="dt-sl-sep">•</span>
          <span className="dt-sl-sync">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 6L9 17l-5-5" />
            </svg>
            <span>Sincronizado en tiempo real</span>
          </span>
        </div>
      </footer>


      {/* ─── TOOLTIP FLOTANTE ENRIQUECIDO EN HOVER ─── */}
      {hoveredBlock && (
        <div
          className="dt-floating-tooltip"
          style={{
            top: hoveredBlock.y - 8,
            left: hoveredBlock.x,
            transform: 'translate(-50%, -100%)'
          }}
        >
          <div className="dt-tt-header">
            <strong>{hoveredBlock.salonName}</strong>
            <span className="dt-tt-time">{hoveredBlock.blockTitle}</span>
          </div>
          {hoveredBlock.status === 'free' ? (
            <div className="dt-tt-free-body">
              <span className="dt-tt-green-dot">●</span>
              <span>Totalmente disponible • Clic para reservar</span>
            </div>
          ) : hoveredBlock.event ? (
            <div className="dt-tt-event-body">
              <div className="dt-tt-event-title">{hoveredBlock.event.name}</div>
              <div className="dt-tt-meta-row">
                <span><strong>Estado:</strong> {hoveredBlock.event.status}</span>
                <span><strong>Horario:</strong> {hoveredBlock.event.startTime} - {hoveredBlock.event.endTime}</span>
              </div>
              <div className="dt-tt-meta-row">
                <span><strong>Comensales:</strong> {hoveredBlock.event.pax || 0} PAX</span>
                {hoveredBlock.event.sellerName && <span><strong>Vendedor:</strong> {hoveredBlock.event.sellerName}</span>}
              </div>
              {hoveredBlock.event.quoteTotal > 0 && (
                <div className="dt-tt-quote">
                  Cotización: Q {Number(hoveredBlock.event.quoteTotal).toLocaleString('es-GT', { minimumFractionDigits: 2 })}
                </div>
              )}
            </div>
          ) : (
            <div className="dt-tt-maint-body">
              <span>Área en mantenimiento</span>
            </div>
          )}
        </div>
      )}

      {/* ─── MODAL INTERACTIVO AL HACER CLIC EN UN BLOQUE ─── */}
      {selectedBlockInfo && typeof document !== 'undefined' && createPortal(
        <div
          className="dt-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedBlockInfo(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="dt-modal-dialog" onClick={e => e.stopPropagation()}>
            <div className="dt-modal-header">
              <div className="dt-modal-title-group">
                <div className="dt-modal-icon-badge">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                </div>
                <div>
                  <h3 className="dt-modal-salon-title">{selectedBlockInfo.salonName}</h3>
                  <span className="dt-modal-time-sub">
                    Bloque {selectedBlockInfo.blockTitle} ({selectedBlockInfo.start} a {selectedBlockInfo.end})
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="dt-modal-close-btn"
                onClick={() => setSelectedBlockInfo(null)}
                aria-label="Cerrar diálogo"
              >
                ✕
              </button>
            </div>

            {selectedBlockInfo.status === 'free' ? (
              <div className="dt-modal-body">
                <div className="dt-modal-free-banner">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <div>
                    <strong>Salón Disponible en este Bloque</strong>
                    <p>No existen eventos registrados entre las {selectedBlockInfo.start} y las {selectedBlockInfo.end}.</p>
                  </div>
                </div>

                <div className="dt-modal-actions-list">
                  <button
                    type="button"
                    className="dt-btn-primary dt-btn-full"
                    onClick={() => {
                      handleBookFreeSlot(selectedBlockInfo.salonName, selectedBlockInfo.start, selectedBlockInfo.end);
                      setSelectedBlockInfo(null);
                    }}
                  >
                    + Reservar este bloque horario ({selectedBlockInfo.blockTitle})
                  </button>
                  <button
                    type="button"
                    className="dt-btn-secondary dt-btn-full"
                    onClick={() => {
                      handleBookSalonFull(selectedBlockInfo.salonName);
                      setSelectedBlockInfo(null);
                    }}
                  >
                    Reservar todo el día en este salón
                  </button>
                </div>
              </div>
            ) : selectedBlockInfo.status === 'occupied' && selectedBlockInfo.event ? (
              <div className="dt-modal-body">
                <div className="dt-modal-event-box">
                  <div className="dt-modal-evt-badge-row">
                    <span
                      className="dt-cs-evt-status"
                      style={{
                        backgroundColor: `${selectedBlockInfo.event.statusColor || '#4f46e5'}18`,
                        color: selectedBlockInfo.event.statusColor || '#4f46e5',
                        borderColor: `${selectedBlockInfo.event.statusColor || '#4f46e5'}40`
                      }}
                    >
                      {selectedBlockInfo.event.status?.toUpperCase()}
                    </span>
                    <span className="dt-modal-evt-hours">
                      {selectedBlockInfo.event.startTime} - {selectedBlockInfo.event.endTime}
                    </span>
                  </div>

                  <h4 className="dt-modal-evt-name">{selectedBlockInfo.event.name}</h4>

                  <div className="dt-modal-grid-meta">
                    <div className="dt-modal-meta-item">
                      <span className="dt-m-label">Comensales:</span>
                      <span className="dt-m-val">👤 {selectedBlockInfo.event.pax || 0} PAX</span>
                    </div>
                    <div className="dt-modal-meta-item">
                      <span className="dt-m-label">Vendedor:</span>
                      <span className="dt-m-val">🏷️ {selectedBlockInfo.event.sellerName || 'Ventas'}</span>
                    </div>
                    {selectedBlockInfo.event.client && (
                      <div className="dt-modal-meta-item" style={{ gridColumn: '1 / -1' }}>
                        <span className="dt-m-label">Cliente / Institución:</span>
                        <span className="dt-m-val">🏢 {selectedBlockInfo.event.client}</span>
                      </div>
                    )}
                    {selectedBlockInfo.event.notes && (
                      <div className="dt-modal-meta-item" style={{ gridColumn: '1 / -1' }}>
                        <span className="dt-m-label">Observaciones:</span>
                        <span className="dt-m-val">{selectedBlockInfo.event.notes}</span>
                      </div>
                    )}
                  </div>

                  {selectedBlockInfo.event.quoteTotal > 0 && (
                    <div className="dt-modal-quote-banner">
                      <span>Cotización Total:</span>
                      <strong>Q {Number(selectedBlockInfo.event.quoteTotal).toLocaleString('es-GT', { minimumFractionDigits: 2 })}</strong>
                    </div>
                  )}
                </div>

                <div className="dt-modal-actions-list">
                  <button
                    type="button"
                    className="dt-btn-primary dt-btn-full"
                    onClick={() => {
                      handleOpenEvent(selectedBlockInfo.event.id);
                      setSelectedBlockInfo(null);
                    }}
                  >
                    Ver detalle completo de la reserva
                  </button>
                  <button
                    type="button"
                    className="dt-btn-secondary dt-btn-full"
                    onClick={() => setSelectedBlockInfo(null)}
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            ) : (
              <div className="dt-modal-body">
                <div className="dt-modal-free-banner" style={{ background: '#f5f3ff', borderColor: '#ddd6fe' }}>
                  <span>🔧 Área en mantenimiento preventivo durante esta fecha.</span>
                </div>
                <button
                  type="button"
                  className="dt-btn-secondary dt-btn-full"
                  onClick={() => setSelectedBlockInfo(null)}
                >
                  Cerrar
                </button>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* ─── ESTILOS CSS DEDICADOS ULTRA FIDEDIGNOS (100% BLUEPRINT) ─── */}
    </main>
  );
}
