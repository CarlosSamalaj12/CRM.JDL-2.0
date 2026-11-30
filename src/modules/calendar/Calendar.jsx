import { useMemo, useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useOutletContext, useNavigate, useLocation } from 'react-router-dom';
import ReservationForm from './components/ReservationForm';
import MobileSalonesCalendar from './components/MobileSalonesCalendar';
import DesktopTimelineView from './components/DesktopTimelineView';
import { toast } from '../../utils/toast';
import '../../styles/tooltips.css';
import './components/reservationBento.css';
import './Calendar.css';
import { HOUR_START, HOUR_END, formatDate, addDays, getStartOfWeek, formatTime, getEventSeriesBadge } from './views/calendarUtils';
import { renderWeekViewFn } from './views/calendarWeekRenderer';
import { renderAgendaViewFn, renderDayViewFn, renderMonthViewFn, renderYearViewFn } from './views/calendarPeriodRenderers';

export default function Calendar() {
  const outlet = useOutletContext() || {};
  const navigate = useNavigate();
  const location = useLocation();
  const { 
    viewMode = 'week', 
    setViewMode = () => {},
    currentDate = new Date(), 
    setCurrentDate = () => {},
    events = [], 
    salones = [],
    salonCapacities = {},
    disabledSalones = [],
    users = [],
    statusFilter = 'all',
    searchQuery = '',
    roomFilter = 'all',
    sellerFilter = 'all',
    isMobile: outletIsMobile
  } = outlet;

  const [isMobile, setIsMobile] = useState(() => {
    if (typeof outletIsMobile === 'boolean') return outletIsMobile;
    return typeof window !== 'undefined' ? window.innerWidth <= 768 : false;
  });
  const [mobileViewMode, setMobileViewMode] = useState('salones'); // 'salones' | 'classic'

  useEffect(() => {
    if (typeof outletIsMobile === 'boolean') {
      setIsMobile(outletIsMobile);
      return;
    }
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [outletIsMobile]);

  const todayRef = useRef(null);

  useEffect(() => {
    if (viewMode === 'week' && todayRef.current) {
      const timerId = setTimeout(() => {
        todayRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'center'
        });
      }, 100);
      return () => clearTimeout(timerId);
    }
  }, [viewMode, currentDate]);

  const [selectionActive, setSelectionActive] = useState(false);
  const [selectionStart, setSelectionStart] = useState(null);
  const [selectionCurrent, setSelectionCurrent] = useState(null);
  const [eventTooltip, setEventTooltip] = useState(null);

  useEffect(() => {
    if (!selectionActive) return;

    const handleGlobalMouseUp = () => {
      if (selectionActive && selectionStart && selectionCurrent) {
        const minDate = selectionStart.dateStr <= selectionCurrent.dateStr ? selectionStart.dateStr : selectionCurrent.dateStr;
        const maxDate = selectionStart.dateStr <= selectionCurrent.dateStr ? selectionCurrent.dateStr : selectionStart.dateStr;
        const minHour = Math.min(selectionStart.hour, selectionCurrent.hour);
        const maxHour = Math.max(selectionStart.hour, selectionCurrent.hour);
        
        const isSingleCell = minDate === maxDate && minHour === maxHour;
        
        // Solo abrimos si hay más de una celda seleccionada (arrastre)
        if (!isSingleCell) {
          navigate(`/nueva-reserva?date=${minDate}&endDate=${maxDate}&start=${formatTime(minHour)}&end=${formatTime(maxHour + 1)}`);
        }
      }
      setSelectionActive(false);
      setSelectionStart(null);
      setSelectionCurrent(null);
    };

    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => {
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [selectionActive, selectionStart, selectionCurrent, navigate]);

  const weekStart = useMemo(() => getStartOfWeek(currentDate), [currentDate]);

  const navigateCalendar = (direction) => {
    const amount = direction === 'next' ? 1 : -1;
    const newDate = new Date(currentDate);
    if (viewMode === 'day' || viewMode === 'timeline') {
      newDate.setDate(newDate.getDate() + amount);
    } else if (viewMode === 'week') {
      newDate.setDate(newDate.getDate() + amount * 7);
    } else if (viewMode === 'month') {
      newDate.setMonth(newDate.getMonth() + amount);
    } else if (viewMode === 'year') {
      newDate.setFullYear(newDate.getFullYear() + amount);
    }
    setCurrentDate(newDate);
  };

  const touchStartRef = useRef({ x: 0, y: 0, time: 0 });
  const touchSelectionTimerRef = useRef(null);
  const lastTapRef = useRef({ time: 0, cell: '' });

  const handleTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      time: Date.now()
    };
  };

  const handleTouchEnd = (e) => {
    if (e.changedTouches.length !== 1) return;
    const endX = e.changedTouches[0].clientX;
    const endY = e.changedTouches[0].clientY;
    const start = touchStartRef.current;
    const diffX = endX - start.x;
    const diffY = endY - start.y;
    const duration = Date.now() - start.time;

    if (duration < 500 && Math.abs(diffX) > 70 && Math.abs(diffY) < 60) {
      if (viewMode === 'week') {
        const scrollContainer = document.querySelector('.cal-week-scroll-container');
        if (scrollContainer) {
          const scrollLeft = scrollContainer.scrollLeft;
          const maxScrollLeft = scrollContainer.scrollWidth - scrollContainer.clientWidth;
          
          if (diffX > 70 && scrollLeft <= 5) {
            navigateCalendar('prev');
          } else if (diffX < -70 && scrollLeft >= maxScrollLeft - 5) {
            navigateCalendar('next');
          }
        }
      } else if (viewMode === 'month' || viewMode === 'day') {
        if (diffX > 70) {
          navigateCalendar('prev');
        } else if (diffX < -70) {
          navigateCalendar('next');
        }
      }
    }
  };

  const handleCellTouchStart = (e, dateStr, hour) => {
    const now = Date.now();
    const cellId = `${dateStr}-${hour}`;
    const lastTap = lastTapRef.current;
    
    if (lastTap.cell === cellId && now - lastTap.time < 300) {
      if (dateStr < todayStr) {
        toast('No se pueden programar eventos en fechas anteriores a hoy.');
        return;
      }
      navigate(`/nueva-reserva?date=${dateStr}&endDate=${dateStr}&start=${formatTime(hour)}&end=${formatTime(hour + 1)}`);
      setSelectionActive(false);
      return;
    }
    lastTapRef.current = { time: now, cell: cellId };

    if (dateStr < todayStr) return;
    
    if (touchSelectionTimerRef.current) {
      clearTimeout(touchSelectionTimerRef.current);
    }
    
    const touch = e.touches[0];
    const startX = touch.clientX;
    const startY = touch.clientY;
    
    touchSelectionTimerRef.current = setTimeout(() => {
      setSelectionStart({ dateStr, hour });
      setSelectionCurrent({ dateStr, hour });
      setSelectionActive(true);
      if (navigator.vibrate) {
        navigator.vibrate(40);
      }
    }, 280);
    
    touchStartRef.current = { x: startX, y: startY, time: now };
  };

  const handleCellTouchMove = (e) => {
    const touch = e.touches[0];
    const start = touchStartRef.current;
    const diffX = touch.clientX - start.x;
    const diffY = touch.clientY - start.y;
    
    if (!selectionActive) {
      if (Math.abs(diffX) > 10 || Math.abs(diffY) > 10) {
        if (touchSelectionTimerRef.current) {
          clearTimeout(touchSelectionTimerRef.current);
          touchSelectionTimerRef.current = null;
        }
      }
      return;
    }
    
    if (selectionActive) {
      e.preventDefault();
      const element = document.elementFromPoint(touch.clientX, touch.clientY);
      if (element) {
        const cellEl = element.closest('.cal-hour-cell');
        if (cellEl) {
          const dateStr = cellEl.getAttribute('data-date');
          const hour = parseInt(cellEl.getAttribute('data-hour'), 10);
          if (dateStr && !isNaN(hour)) {
            setSelectionCurrent({ dateStr, hour });
          }
        }
      }
    }
  };

  const handleCellTouchEnd = (e) => {
    if (touchSelectionTimerRef.current) {
      clearTimeout(touchSelectionTimerRef.current);
      touchSelectionTimerRef.current = null;
    }
    
    if (selectionActive) {
      if (selectionStart && selectionCurrent) {
        const minDate = selectionStart.dateStr <= selectionCurrent.dateStr ? selectionStart.dateStr : selectionCurrent.dateStr;
        const maxDate = selectionStart.dateStr <= selectionCurrent.dateStr ? selectionCurrent.dateStr : selectionStart.dateStr;
        const minHour = Math.min(selectionStart.hour, selectionCurrent.hour);
        const maxHour = Math.max(selectionStart.hour, selectionCurrent.hour);
        
        const isSingleCell = minDate === maxDate && minHour === maxHour;
        
        if (!isSingleCell) {
          navigate(`/nueva-reserva?date=${minDate}&endDate=${maxDate}&start=${formatTime(minHour)}&end=${formatTime(maxHour + 1)}`);
        } else {
          navigate(`/nueva-reserva?date=${minDate}&endDate=${maxDate}&start=${formatTime(minHour)}&end=${formatTime(minHour + 1)}`);
        }
      }
      setSelectionActive(false);
      setSelectionStart(null);
      setSelectionCurrent(null);
    }
  };

  const todayStr = formatDate(new Date());

  const filteredEvents = useMemo(() => {
    let result = events || [];

    if (statusFilter !== 'all') {
      result = result.filter(ev => ev.status === statusFilter);
    }

    if (roomFilter && roomFilter !== 'all') {
      result = result.filter(ev => ev.salon?.toLowerCase().includes(roomFilter.toLowerCase()));
    }

    if (sellerFilter && sellerFilter !== 'all') {
      result = result.filter(ev => String(ev.userId) === String(sellerFilter));
    }

    if (searchQuery) {
      const term = searchQuery.toLowerCase();
      result = result.filter(ev => 
        ev.name?.toLowerCase().includes(term) ||
        ev.clientName?.toLowerCase().includes(term) ||
        ev.clientPhone?.toLowerCase().includes(term) ||
        ev.salon?.toLowerCase().includes(term) ||
        ev.notes?.toLowerCase().includes(term) ||
        ev.id?.toLowerCase().includes(term)
      );
    }

    return result;
  }, [events, statusFilter, roomFilter, sellerFilter, searchQuery]);

  const seriesBadgesMap = useMemo(() => {
    const groupMap = new Map();
    for (const ev of (events || [])) {
      const gid = String(ev?.groupId || '').trim();
      if (gid) {
        if (!groupMap.has(gid)) groupMap.set(gid, []);
        groupMap.get(gid).push(ev);
      }
    }

    const badgeMap = new Map();
    groupMap.forEach((list) => {
      if (list.length > 1) {
        list.sort((a, b) => {
          const byDate = String(a?.date || '').localeCompare(String(b?.date || ''));
          if (byDate !== 0) return byDate;
          const byStart = String(a?.startTime || '').localeCompare(String(b?.startTime || ''));
          if (byStart !== 0) return byStart;
          return String(a?.id || '').localeCompare(String(b?.id || ''));
        });
        list.forEach((ev, idx) => {
          badgeMap.set(String(ev.id), `Reserva ${idx + 1}/${list.length}`);
        });
      }
    });
    return badgeMap;
  }, [events]);

  const getEventSeriesBadge = (ev) => {
    if (!ev?.id) return '';
    return seriesBadgesMap.get(String(ev.id)) || '';
  };

  const eventsByDateMap = useMemo(() => {
    const map = new Map();
    for (const ev of filteredEvents) {
      const dateStr = ev.date;
      if (!dateStr) continue;
      if (!map.has(dateStr)) {
        map.set(dateStr, []);
      }
      map.get(dateStr).push(ev);
    }
    return map;
  }, [filteredEvents]);

  const getEventsForDay = (dateStr) => {
    return eventsByDateMap.get(dateStr) || [];
  };

  const hourSlots = Array.from({ length: HOUR_END - HOUR_START }, (_, i) => HOUR_START + i);

  const handleDayClick = (dateStr) => {
    if (dateStr < todayStr) {
      toast('No se pueden programar eventos en fechas anteriores a hoy.');
      return;
    }
    navigate(`/nueva-reserva?date=${dateStr}&start=10:00&end=12:00`);
  };

  const handleEventClick = (eventId) => {
    navigate(`/reserva/${eventId}`);
  };



  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const renderWeekView = () => renderWeekViewFn({ events, filteredEvents, getEventSeriesBadge, getEventsForDay, handleCellTouchEnd, handleCellTouchMove, handleCellTouchStart, handleDayClick, handleEventClick, hourSlots, navigate, selectionActive, selectionCurrent, selectionStart, setCurrentDate, setEventTooltip, setSelectionActive, setSelectionCurrent, setSelectionStart, setViewMode, todayRef, todayStr, users, weekDates });

  const renderMonthView = () => renderMonthViewFn({ currentDate, getEventsForDay, handleDayClick, todayStr });

  const renderDayView = () => renderDayViewFn({ currentDate, events, getEventSeriesBadge, getEventsForDay, handleCellTouchEnd, handleCellTouchMove, handleCellTouchStart, handleEventClick, hourSlots, navigate, selectionActive, selectionCurrent, selectionStart, setEventTooltip, setSelectionActive, setSelectionCurrent, setSelectionStart, todayStr, users });

  const renderYearView = () => renderYearViewFn({ currentDate, getEventsForDay, setCurrentDate, setViewMode, todayStr });

  const renderAgendaView = () => renderAgendaViewFn({ events, filteredEvents, getEventSeriesBadge, navigate, todayStr });

  return (
    <div className="calendar-container" 
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      style={{ 
        flex: 1, 
        margin: viewMode === 'timeline' ? '0' : '0 0 20px 0',
        display: 'flex', 
        flexDirection: 'column', 
        background: viewMode === 'timeline' ? '#f8fafc' : 'white',
        border: viewMode === 'timeline' ? 'none' : '1.5px solid #e2e8f0',
        borderRadius: viewMode === 'timeline' ? '0' : '16px',
        overflow: 'hidden',
        boxShadow: viewMode === 'timeline' ? 'none' : '0 4px 12px rgba(15, 23, 42, 0.04)'
      }}>
      {/* Contenido del calendario */}
      {isMobile && mobileViewMode === 'salones' ? (
        <MobileSalonesCalendar
          events={events}
          salones={salones}
          salonCapacities={salonCapacities}
          disabledSalones={disabledSalones}
          users={users}
          currentDate={currentDate}
          setCurrentDate={setCurrentDate}
          setViewMode={setViewMode}
          onSwitchToClassicCalendar={() => setMobileViewMode('classic')}
        />
      ) : (
        <div style={{ flex: 1, overflow: (viewMode === 'year' || viewMode === 'agenda' || viewMode === 'timeline') ? 'auto' : 'hidden', display: 'flex', flexDirection: 'column' }}>
          {isMobile && mobileViewMode === 'classic' && (
            <div style={{
              background: '#f5f3ff',
              borderBottom: '1px solid #ddd6fe',
              padding: '10px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              position: 'sticky',
              top: 0,
              zIndex: 30
            }}>
              <div style={{ display: 'flex', gap: '6px' }}>
                {['month', 'week', 'day', 'agenda', 'timeline'].map(m => (
                  <button
                    key={m}
                    onClick={() => setViewMode(m)}
                    style={{
                      padding: '4px 8px',
                      fontSize: '11px',
                      fontWeight: 700,
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      background: viewMode === m ? '#4338ca' : '#fff',
                      color: viewMode === m ? '#fff' : '#334155',
                      cursor: 'pointer'
                    }}
                  >
                    {m === 'month' ? 'Mes' : m === 'week' ? 'Semana' : m === 'day' ? 'Día' : m === 'agenda' ? 'Agenda' : 'Timeline'}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setMobileViewMode('salones')}
                style={{
                  background: '#4338ca',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '6px 12px',
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <span>🏨 Salones (1 Clic)</span>
              </button>
            </div>
          )}

          {viewMode === 'week' && renderWeekView()}
          {viewMode === 'month' && renderMonthView()}
          {viewMode === 'day' && renderDayView()}
          {viewMode === 'year' && renderYearView()}
          {viewMode === 'agenda' && renderAgendaView()}
          {viewMode === 'timeline' && (
            <DesktopTimelineView
              events={events}
              salones={salones}
              salonCapacities={salonCapacities}
              disabledSalones={disabledSalones}
              users={users}
              currentDate={currentDate}
              setCurrentDate={setCurrentDate}
              searchQuery={searchQuery}
              roomFilter={roomFilter}
              sellerFilter={sellerFilter}
              statusFilter={statusFilter}
            />
          )}
        </div>
      )}

      {/* Modal de reserva */}
      {(location.pathname === '/nueva-reserva' || location.pathname.startsWith('/reserva/')) && createPortal(
        <div className="reservation-modal-overlay" onClick={() => {}}>
          <div className="reservation-modal-content" onClick={e => e.stopPropagation()}>
            <ReservationForm />
          </div>
        </div>,
        document.body
      )}


      {eventTooltip && (() => {
        const tooltipHeight = 200;
        const spaceAbove = eventTooltip.y;
        const showBelow = spaceAbove < tooltipHeight;
        return (
        <div style={{
          position: 'fixed',
          top: showBelow ? eventTooltip.y + 8 : eventTooltip.y - 8,
          left: eventTooltip.x,
          transform: showBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
          background: '#1e293b',
          color: '#fff',
          padding: '10px 14px',
          borderRadius: '10px',
          fontSize: '12px',
          fontWeight: 500,
          zIndex: 99999,
          pointerEvents: 'none',
          boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
          maxWidth: '360px',
          lineHeight: 1.4
        }}>
          <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '6px', color: '#f1f5f9' }}>{eventTooltip.name}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#cbd5e1' }}>
            <span><span style={{ color: '#94a3b8' }}>Estado:</span> {eventTooltip.status}</span>
            <span><span style={{ color: '#94a3b8' }}>Horario:</span> {eventTooltip.startTime} - {eventTooltip.endTime}</span>
            <span><span style={{ color: '#94a3b8' }}>Salón:</span> {eventTooltip.salon || '—'}</span>
            <span><span style={{ color: '#94a3b8' }}>Vendedor:</span> {eventTooltip.seller}</span>
            <span><span style={{ color: '#94a3b8' }}>PAX:</span> {eventTooltip.pax}</span>
            <span><span style={{ color: '#94a3b8' }}>Cot:</span> Q {String(Number(eventTooltip.quote || 0).toLocaleString('en-US', { minimumFractionDigits: 2 }))}</span>
            {eventTooltip.notes && <span style={{ marginTop: '2px' }}><span style={{ color: '#94a3b8' }}>Notas:</span> {eventTooltip.notes}</span>}
          </div>
        </div>
        );
      })()}

    </div>
  );
}

