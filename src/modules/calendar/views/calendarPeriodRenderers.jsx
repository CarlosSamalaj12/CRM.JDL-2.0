import { STATUS_META } from '../constants';
import { toast } from '../../../utils/toast';
import { HOUR_END, HOUR_HEIGHT, computeEventLayouts, formatDate, formatHour, formatTime, getStatusAbbreviation, timeToY } from './calendarUtils';
import SeriesBadge from './SeriesBadge';

export function renderMonthViewFn({ currentDate, getEventsForDay, handleDayClick, todayStr }) {
    const daysInMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate();
    const firstDayOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1).getDay();
    const startOffset = firstDayOfMonth;
    
    const monthDays = [];
    for (let i = 0; i < startOffset; i++) {
      const prevDate = new Date(currentDate);
      prevDate.setDate(prevDate.getDate() - (startOffset - i));
      monthDays.push({ date: prevDate, isCurrentMonth: false });
    }
    for (let i = 1; i <= daysInMonth; i++) {
      const date = new Date(currentDate.getFullYear(), currentDate.getMonth(), i);
      monthDays.push({ date, isCurrentMonth: true });
    }
    while (monthDays.length < 42) {
      const nextDate = new Date(currentDate);
      nextDate.setDate(nextDate.getDate() + (42 - monthDays.length));
      monthDays.push({ date: nextDate, isCurrentMonth: false });
    }

    return (
      <div className="cal-month-view" style={{ padding: '16px', height: '100%', overflow: 'auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', marginBottom: '16px' }}>
          {['DOM', 'LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB'].map(d => (
            <div key={d} style={{ textAlign: 'center', fontSize: '12.5px', fontWeight: '800', color: '#64748b', padding: '8px' }}>{d}</div>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
          {monthDays.map((item, idx) => {
            const dateStr = formatDate(item.date);
            const isToday = dateStr === todayStr;
            const dayEvents = getEventsForDay(dateStr);
            
            return (
              <div
                key={idx}
                className="cal-month-cell"
                onDoubleClick={() => handleDayClick(dateStr)}
                style={{
                  minHeight: '100px',
                  padding: '8px',
                  background: isToday ? '#f0f7ff' : item.isCurrentMonth ? 'white' : '#f8fafc',
                  borderRadius: '8px',
                  border: isToday ? '2px solid #2563eb' : '1px solid #e2e8f0',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px'
                }}
              >
                <div style={{ 
                  fontSize: '14px', fontWeight: '700', 
                  color: item.isCurrentMonth ? '#0f172a' : '#94a3b8',
                  textAlign: 'center'
                }}>{item.date.getDate()}</div>
                {dayEvents.slice(0, 4).map(ev => {
                  const color = STATUS_META[ev.status]?.color || '#64748b';
                  const abbrev = getStatusAbbreviation(ev.status);
                  return (
                    <div
                      key={ev.id}
                      onClick={(e) => { e.stopPropagation(); handleDayClick(dateStr); }}
                      style={{
                        fontSize: '10px',
                        padding: '1px 4px',
                        borderRadius: '3px',
                        background: `${color}20`,
                        color: color,
                        fontWeight: '600',
                        whiteSpace: 'nowrap',
                        maxWidth: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '3px',
                        cursor: 'pointer'
                      }}
                    >
                      <span style={{
                        display: 'inline-block',
                        width: '6px',
                        height: '6px',
                        borderRadius: '50%',
                        background: color,
                        flexShrink: 0
                      }} />
                      {abbrev && <span style={{ fontWeight: 800, flexShrink: 0, fontSize: '9px' }}>{abbrev}</span>}
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{ev.name}</span>
                    </div>
                  );
                })}
                {dayEvents.length > 4 && (
                  <div
                    onClick={(e) => { e.stopPropagation(); handleDayClick(dateStr); }}
                    style={{ fontSize: '10px', color: '#6366f1', textAlign: 'center', cursor: 'pointer', fontWeight: '700', padding: '1px 0' }}
                  >
                    +{dayEvents.length - 4} más
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

export function renderDayViewFn({ currentDate, events, getEventSeriesBadge, getEventsForDay, handleCellTouchEnd, handleCellTouchMove, handleCellTouchStart, handleEventClick, hourSlots, navigate, selectionActive, selectionCurrent, selectionStart, setEventTooltip, setSelectionActive, setSelectionCurrent, setSelectionStart, todayStr, users }) {
    const dateStr = formatDate(currentDate);
    const dayEvents = [...getEventsForDay(dateStr)].sort((a, b) => {
      const startDiff = (a.startTime || '').localeCompare(b.startTime || '');
      if (startDiff !== 0) return startDiff;
      return (a.endTime || '').localeCompare(b.endTime || '');
    });
    const isToday = dateStr === todayStr;
    const layouts = computeEventLayouts(dayEvents, 12);

    return (
      <div className="cal-day-view" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: '#f8fafc' }}>
        {/* Cabecera Pinned */}
        <div style={{ 
          height: '60px', 
          borderBottom: '2px solid #cbd5e1', 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center', 
          background: isToday ? '#f0f7ff' : 'white',
          flexShrink: 0,
          zIndex: 20
        }}>
          <div style={{ fontSize: '15px', fontWeight: '900', color: isToday ? '#2563eb' : '#0f172a', letterSpacing: '0.5px' }}>
            {currentDate.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase()}
          </div>
        </div>

        {/* Cuerpo Desplazable */}
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', position: 'relative' }}>
          {/* Columna de etiquetas de horas */}
          <div style={{ 
            width: '70px', 
            flexShrink: 0, 
            background: '#f8fafc', 
            borderRight: '1px solid #e2e8f0',
            position: 'sticky',
            left: 0,
            zIndex: 10
          }}>
            {hourSlots.map(hour => (
              <div key={hour} style={{ 
                height: HOUR_HEIGHT, 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center', 
                borderBottom: '1px solid #dbe4f0'
              }}>
                <span style={{ fontSize: '10px', fontWeight: '800', color: '#7c8ea5', lineHeight: 1 }}>
                  {formatHour(hour)}
                </span>
              </div>
            ))}
            <div style={{ 
              height: HOUR_HEIGHT, 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center',
              borderBottom: '1px solid #dbe4f0',
              background: '#f8fafc'
            }}>
              <span style={{ fontSize: '10px', fontWeight: '800', color: '#7c8ea5', lineHeight: 1 }}>
                {formatHour(HOUR_END)}
              </span>
            </div>
          </div>

          {/* Cuadrícula de un solo día */}
          <div style={{ flex: 1, position: 'relative', zIndex: 1, background: 'white' }}>
            {hourSlots.map(hour => {
              const isSelected = selectionActive && selectionStart && selectionCurrent && (() => {
                const minDate = selectionStart.dateStr <= selectionCurrent.dateStr ? selectionStart.dateStr : selectionCurrent.dateStr;
                const maxDate = selectionStart.dateStr <= selectionCurrent.dateStr ? selectionCurrent.dateStr : selectionStart.dateStr;
                const minHour = Math.min(selectionStart.hour, selectionCurrent.hour);
                const maxHour = Math.max(selectionStart.hour, selectionCurrent.hour);
                return dateStr >= minDate && dateStr <= maxDate && hour >= minHour && hour <= maxHour;
              })();

              const minDate = selectionStart?.dateStr <= selectionCurrent?.dateStr ? selectionStart?.dateStr : selectionCurrent?.dateStr;
              const maxDate = selectionStart?.dateStr <= selectionCurrent?.dateStr ? selectionCurrent?.dateStr : selectionStart?.dateStr;

              const isLeftMost = dateStr === minDate;
              const isRightMost = dateStr === maxDate;
              const isTopCell = isSelected && hour === Math.min(selectionStart.hour, selectionCurrent.hour);
              const isBottomCell = isSelected && hour === Math.max(selectionStart.hour, selectionCurrent.hour);

              return (
                <div 
                  key={hour} 
                  className="cal-hour-cell"
                  data-date={dateStr}
                  data-hour={hour}
                  style={{ 
                    height: HOUR_HEIGHT, 
                    boxSizing: 'border-box',
                    userSelect: 'none',
                    cursor: 'cell',
                    background: isSelected ? 'rgba(37, 99, 235, 0.12)' : 'transparent',
                    borderLeft: isSelected && isLeftMost ? '1.5px solid #2563eb' : 'none',
                    borderRight: isSelected && isRightMost ? '1.5px solid #2563eb' : 'none',
                    borderTop: isSelected && isTopCell ? '1.5px solid #2563eb' : 'none',
                    borderBottom: isSelected && isBottomCell ? '1.5px solid #2563eb' : '1px solid #dbe4f0',
                    boxShadow: isSelected ? 'inset 0 0 0 1px rgba(37,99,235,0.08)' : 'none',
                  }}
                  onMouseDown={(e) => {
                    if (e.button !== 0) return; // solo click izquierdo
                    if (dateStr < todayStr) {
                      toast('No se pueden programar eventos en fechas anteriores a hoy.');
                      return;
                    }
                    setSelectionStart({ dateStr, hour });
                    setSelectionCurrent({ dateStr, hour });
                    setSelectionActive(true);
                  }}
                  onDoubleClick={(e) => {
                    if (e.button !== 0) return;
                    if (dateStr < todayStr) {
                      toast('No se pueden programar eventos en fechas anteriores a hoy.');
                      return;
                    }
                    navigate(`/nueva-reserva?date=${dateStr}&endDate=${dateStr}&start=${formatTime(hour)}&end=${formatTime(hour + 1)}`);
                  }}
                  onMouseEnter={() => {
                    if (selectionActive) {
                      if (dateStr < todayStr) return; // No permitir arrastrar a fechas pasadas
                      setSelectionCurrent({ dateStr, hour });
                    }
                  }}
                  onTouchStart={(e) => handleCellTouchStart(e, dateStr, hour)}
                  onTouchMove={handleCellTouchMove}
                  onTouchEnd={handleCellTouchEnd}
                />
              );
            })}
            <div style={{
              height: HOUR_HEIGHT,
              boxSizing: 'border-box',
              borderBottom: '1px solid #dbe4f0',
              background: 'transparent'
            }} />
            
            {(() => {
              return dayEvents.map((ev) => {
              const layout = layouts[ev.id] || { lane: 0, totalLanes: 1 };
              const top = timeToY(ev.startTime);
              const height = Math.max(44, timeToY(ev.endTime) - top);
              const isCompactHeight = height <= 72;
              const color = STATUS_META[ev.status]?.color || '#64748b';
              const seriesBadge = getEventSeriesBadge(ev, events);
              const seller = users.find(u => String(u.id) === String(ev.userId));
              const sellerName = seller?.fullName || seller?.name || ev.seller || 'Ventas';
              
              const isMaint = ev.status === 'Mantenimiento' || ev.status === 'Mantenimiento Realizado';
              const normalBg = isMaint
                ? `repeating-linear-gradient(45deg, ${color}12, ${color}12 8px, ${color}20 8px, ${color}20 16px) #ffffff`
                : `linear-gradient(0deg, ${color}12, ${color}12) #ffffff`;
              const hoverBg = isMaint
                ? `repeating-linear-gradient(45deg, ${color}20, ${color}20 8px, ${color}30 8px, ${color}30 16px) #ffffff`
                : `linear-gradient(0deg, ${color}20, ${color}20) #ffffff`;

              const lane = layout.lane;
              const totalLanes = layout.totalLanes;
              
              const leftPct = (lane * 100) / totalLanes;
              const widthPct = 100 / totalLanes;
              
              return (
                <div
                  key={ev.id}
                  onClick={(e) => { e.stopPropagation(); handleEventClick(ev.id); }}
                  style={{
                    position: 'absolute',
                    top: `${top}px`,
                    left: `calc(${leftPct}% + 8px)`,
                    width: `calc(${widthPct}% - 16px)`,
                    height: `${height - 2}px`,
                    background: normalBg,
                    borderLeft: `4px solid ${color}`,
                    borderRadius: '10px',
                    padding: '8px 12px',
                    cursor: 'pointer',
                    zIndex: 1 + lane,
                    boxShadow: '0 3px 10px rgba(15, 23, 42, 0.08)',
                    transition: 'all 0.2s',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: '4px',
                    overflow: 'hidden'
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.transform = 'scale(1.01)';
                    e.currentTarget.style.boxShadow = '0 6px 16px rgba(0, 0, 0, 0.08)';
                    e.currentTarget.style.background = hoverBg;
                    const r = e.currentTarget.getBoundingClientRect();
                    setEventTooltip({
                      x: r.left + r.width / 2,
                      y: r.top,
                      name: ev.name,
                      status: ev.status,
                      startTime: ev.startTime,
                      endTime: ev.endTime,
                      salon: ev.salon,
                      seller: sellerName,
                      pax: ev.pax || ev.quote?.people || 0,
                      quote: ev.quote?.total || 0,
                      notes: ev.notes || ''
                    });
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.transform = 'none';
                    e.currentTarget.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.02)';
                    e.currentTarget.style.background = normalBg;
                    setEventTooltip(null);
                  }}
                >
                    {isCompactHeight && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0, overflow: 'hidden' }}>
                        <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: color, display: 'inline-block', flexShrink: 0 }} />
                        <span style={{ fontSize: '9px', fontWeight: '800', color: '#334155', textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {ev.status}
                        </span>
                      </div>
                      <span style={{
                        width: '22px',
                        height: '14px',
                        borderRadius: '4px',
                        backgroundColor: '#cbd5e1',
                        color: '#1e293b',
                        fontSize: '9px',
                        fontWeight: '900',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}>
                        {getStatusAbbreviation(ev.status)}
                      </span>
                    </div>
                  )}
                  <div style={{
                    fontSize: isCompactHeight ? '11px' : '13px',
                    fontWeight: '800',
                    color: '#0f172a',
                    display: '-webkit-box',
                    WebkitLineClamp: 1,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                    lineHeight: isCompactHeight ? '1.15' : '1.2',
                    minHeight: isCompactHeight ? '14px' : '16px'
                  }}>
                    {ev.status === 'Mantenimiento' ? 'Mantenimiento: ' : ev.status === 'Mantenimiento Realizado' ? 'Mantenimiento realizado: ' : ''}{ev.name}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: isCompactHeight ? '8px' : '12px', fontSize: isCompactHeight ? '9.5px' : '11px', color: '#475569', flexWrap: 'wrap', overflow: 'hidden' }}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Horario: {ev.startTime} - {ev.endTime}</span>
                    {!isCompactHeight && (
                      <>
                        <span>|</span>
                        <span style={{ color: color, fontWeight: '700' }}>Salón: {ev.salon}</span>
                      </>
                    )}
                    {!isCompactHeight && ev.pax && (
                      <>
                        <span>|</span>
                        <span>PAX: {ev.pax}</span>
                      </>
                    )}
                    {!isCompactHeight && seriesBadge && <SeriesBadge label={seriesBadge} color={color} compact={isCompactHeight} />}
                  </div>
                </div>
              );
            });
            })()}
          </div>
        </div>
      </div>
    );
  }

export function renderYearViewFn({ currentDate, getEventsForDay, setCurrentDate, setViewMode, todayStr }) {
    const year = currentDate.getFullYear();
    const months = Array.from({ length: 12 }, (_, i) => new Date(year, i, 1));

    return (
      <div className="cal-year-view" style={{ 
        padding: '24px', 
        height: '100%', 
        overflowY: 'auto', 
        background: '#f8fafc',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
        gap: '24px'
      }}>
        {months.map((monthDate, mIdx) => {
          const monthName = monthDate.toLocaleDateString('es-ES', { month: 'long' });
          const daysInMonth = new Date(year, mIdx + 1, 0).getDate();
          const firstDayOfWeek = new Date(year, mIdx, 1).getDay();
          
          const monthDays = [];
          const prevMonthDaysInMonth = new Date(year, mIdx, 0).getDate();
          
          for (let i = firstDayOfWeek - 1; i >= 0; i--) {
            monthDays.push({
              date: new Date(year, mIdx - 1, prevMonthDaysInMonth - i),
              isCurrentMonth: false
            });
          }
          
          for (let i = 1; i <= daysInMonth; i++) {
            monthDays.push({
              date: new Date(year, mIdx, i),
              isCurrentMonth: true
            });
          }
          
          const totalCells = monthDays.length > 35 ? 42 : 35;
          const nextMonthDaysNeeded = totalCells - monthDays.length;
          for (let i = 1; i <= nextMonthDaysNeeded; i++) {
            monthDays.push({
              date: new Date(year, mIdx + 1, i),
              isCurrentMonth: false
            });
          }

          return (
            <div key={mIdx} style={{
              background: 'white',
              borderRadius: '24px',
              padding: '20px',
              boxShadow: '0 4px 20px rgba(15, 23, 42, 0.05)',
              border: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              transition: 'transform 0.2s, box-shadow 0.2s',
              cursor: 'default'
            }}
            onMouseEnter={e => {
              e.currentTarget.style.transform = 'translateY(-4px)';
              e.currentTarget.style.boxShadow = '0 12px 30px rgba(15, 23, 42, 0.08)';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.transform = 'none';
              e.currentTarget.style.boxShadow = '0 4px 20px rgba(15, 23, 42, 0.05)';
            }}
            >
              <div style={{ 
                fontSize: '15px', 
                fontWeight: '900', 
                color: '#0f172a', 
                textTransform: 'uppercase',
                letterSpacing: '1px',
                textAlign: 'center',
                paddingBottom: '4px'
              }}>
                {monthName}
              </div>

              <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(7, 1fr)', 
                border: '1px solid #e2e8f0', 
                borderRadius: '12px',
                overflow: 'hidden',
                background: '#f8fafc'
              }}>
                {['DOM', 'LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB'].map((d, i) => (
                  <div key={i} style={{ 
                    fontSize: '9px', 
                    fontWeight: '800', 
                    color: '#64748b',
                    padding: '6px 0',
                    textAlign: 'center',
                    borderBottom: '1px solid #e2e8f0',
                    borderRight: i < 6 ? '1px solid #e2e8f0' : 'none',
                    background: '#f1f5f9'
                  }}>
                    {d}
                  </div>
                ))}

                {monthDays.map((item, dIdx) => {
                  const dateStr = formatDate(item.date);
                  const isToday = dateStr === todayStr;
                  const dayEvents = getEventsForDay(dateStr);
                  const hasEvents = dayEvents.length > 0;
                  const primaryEvent = dayEvents[0];
                  const eventColor = primaryEvent ? (STATUS_META[primaryEvent.status]?.color || '#2563eb') : 'transparent';
                  const colIdx = dIdx % 7;

                  return (
                    <div
                      key={dIdx}
                      onClick={() => {
                        setCurrentDate(item.date);
                        setViewMode('day');
                      }}
                      style={{
                        height: '36px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '11px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        position: 'relative',
                        borderBottom: dIdx < totalCells - 7 ? '1px solid #e2e8f0' : 'none',
                        borderRight: colIdx < 6 ? '1px solid #e2e8f0' : 'none',
                        background: isToday 
                          ? '#2563eb' 
                          : hasEvents 
                            ? `${eventColor}12` 
                            : !item.isCurrentMonth 
                              ? '#f8fafc' 
                              : 'white',
                        color: isToday 
                          ? 'white' 
                          : hasEvents 
                            ? eventColor 
                            : !item.isCurrentMonth 
                              ? '#94a3b8' 
                              : '#334155',
                        transition: 'all 0.15s'
                      }}

                      onMouseEnter={e => {
                        if (!isToday) {
                          e.currentTarget.style.background = hasEvents ? `${eventColor}25` : '#f1f5f9';
                        }
                      }}
                      onMouseLeave={e => {
                        if (!isToday) {
                          e.currentTarget.style.background = hasEvents 
                            ? `${eventColor}12` 
                            : !item.isCurrentMonth 
                              ? '#f8fafc' 
                              : 'white';
                        }
                      }}
                    >
                      <span style={{ 
                        zIndex: 2,
                        position: 'relative',
                        fontWeight: hasEvents ? '800' : '700'
                      }}>
                        {item.date.getDate()}
                      </span>
                      
                      {hasEvents && !isToday && (
                        <span style={{ 
                          position: 'absolute', 
                          bottom: '3px', 
                          width: '4px', 
                          height: '4px', 
                          borderRadius: '50%', 
                          background: eventColor,
                          zIndex: 2
                        }} />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

export function renderAgendaViewFn({ events, filteredEvents, getEventSeriesBadge, navigate, todayStr }) {
    const sortedEvents = [...filteredEvents]
      .filter(ev => ev.date >= todayStr)
      .sort((a, b) => {
        return a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime);
      });

    return (
      <div className="cal-agenda-view" style={{ 
        padding: '32px 24px', 
        height: '100%', 
        overflowY: 'auto', 
        background: '#f8fafc',
        display: 'flex',
        flexDirection: 'column',
        gap: '24px',
        alignItems: 'center'
      }}>
        <div style={{ width: '100%', maxWidth: '850px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <div>
              <h2 style={{ fontSize: '20px', fontWeight: '800', color: '#0f172a', margin: 0 }}>Cronograma de Reservas</h2>
              <p style={{ fontSize: '12px', color: '#64748b', margin: '4px 0 0 0' }}>Listado ordenado cronológicamente de tus reservas programadas.</p>
            </div>
            <span style={{ 
              marginLeft: 'auto', 
              padding: '6px 12px', 
              borderRadius: '20px', 
              background: '#e2e8f0', 
              color: '#475569', 
              fontSize: '11px', 
              fontWeight: '700' 
            }}>
              {sortedEvents.length} {sortedEvents.length === 1 ? 'evento' : 'eventos'}
            </span>
          </div>

          {sortedEvents.length === 0 ? (
            <div style={{
              background: 'white',
              borderRadius: '24px',
              padding: '48px 24px',
              textAlign: 'center',
              border: '1px dashed #cbd5e1',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '12px'
            }}>
              <span style={{ fontSize: '22px', fontWeight: '800', color: '#94a3b8' }}>Agenda</span>
              <h3 style={{ fontSize: '15px', fontWeight: '800', color: '#334155', margin: 0 }}>No hay eventos agendados</h3>
              <p style={{ fontSize: '12px', color: '#64748b', margin: 0, maxWidth: '320px' }}>
                No se encontraron reservas que coincidan con los filtros activos. Intenta cambiar de estado o crea una nueva reserva.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {sortedEvents.map((ev) => {
                const color = STATUS_META[ev.status]?.color || '#64748b';
                const seriesBadge = getEventSeriesBadge(ev, events);
                const eventDate = new Date(`${ev.date}T00:00:00`);
                const dayNum = eventDate.getDate();
                const monthName = eventDate.toLocaleDateString('es-ES', { month: 'short' }).toUpperCase();
                const weekdayName = eventDate.toLocaleDateString('es-ES', { weekday: 'long' });

                return (
                  <div
                    key={ev.id}
                    onClick={() => navigate(`/reserva/${ev.id}`)}
                    style={{
                      background: 'rgba(255, 255, 255, 0.9)',
                      border: '1px solid rgba(226, 232, 240, 0.8)',
                      borderRadius: '16px',
                      padding: '16px 20px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '20px',
                      cursor: 'pointer',
                      boxShadow: '0 4px 15px -3px rgba(0,0,0,0.02)',
                      borderLeft: `4px solid ${color}`,
                      transition: 'all 0.2s',
                      backdropFilter: 'blur(8px)'
                    }}
                    onMouseEnter={e => {
                      e.currentTarget.style.transform = 'translateY(-2px)';
                      e.currentTarget.style.boxShadow = '0 10px 20px -5px rgba(0,0,0,0.06)';
                      e.currentTarget.style.background = '#ffffff';
                    }}
                    onMouseLeave={e => {
                      e.currentTarget.style.transform = 'none';
                      e.currentTarget.style.boxShadow = '0 4px 15px -3px rgba(0,0,0,0.02)';
                      e.currentTarget.style.background = 'rgba(255, 255, 255, 0.9)';
                    }}
                  >
                    <div style={{
                      width: '50px',
                      height: '52px',
                      borderRadius: '12px',
                      background: '#f1f5f9',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}>
                      <span style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a', lineHeight: 1 }}>{dayNum}</span>
                      <span style={{ fontSize: '9px', fontWeight: '800', color: '#64748b', marginTop: '2px' }}>{monthName}</span>
                    </div>

                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '13px', fontWeight: '800', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {ev.name}
                        </span>
                        <span style={{ 
                          fontSize: '9px', 
                          fontWeight: '800', 
                          color: '#64748b', 
                          textTransform: 'capitalize',
                          background: '#f1f5f9',
                          padding: '2px 6px',
                          borderRadius: '6px'
                        }}>
                          {weekdayName}
                        </span>
                      </div>
                      
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', fontSize: '11px', color: '#64748b' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontWeight: '600' }}>
                          Horario: {ev.startTime} - {ev.endTime}
                        </span>
                        <span>|</span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontWeight: '600', color: '#475569' }}>
                          Salón: {ev.salon}
                        </span>
                        {ev.pax && (
                          <>
                            <span>|</span>
                            <span>PAX: {ev.pax}</span>
                          </>
                        )}
                        <SeriesBadge label={seriesBadge} color={color} />
                      </div>
                      
                      {ev.trackingUser && (
                        <div style={{ fontSize: '10px', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                          Encargado: <strong style={{ color: '#64748b' }}>{ev.trackingUser}</strong>
                        </div>
                      )}
                    </div>

                    <div style={{ flexShrink: 0 }}>
                      <span style={{
                        padding: '6px 12px',
                        borderRadius: '20px',
                        fontSize: '10px',
                        fontWeight: '800',
                        color: color,
                        background: `${color}12`,
                        border: `1px solid ${color}30`,
                        textTransform: 'uppercase'
                      }}>
                        {ev.status}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }
