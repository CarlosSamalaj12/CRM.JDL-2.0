export const HOUR_HEIGHT = 84;
export const HOUR_START = 6;
export const HOUR_END = 24;

export function formatDate(date) {
  if (!date) return '';
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

export function getStartOfWeek(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day; // Sunday starts the week
  return new Date(d.setDate(diff));
}

export function formatHour(hour) {
  if (hour === 24) return '00:00';
  return `${String(hour).padStart(2, '0')}:00`;
}

export function timeToY(time) {
  if (!time) return 0;
  const [h, m] = time.split(':').map(Number);
  return ((h - HOUR_START) * 60 + m) / 60 * HOUR_HEIGHT;
}

export function formatTime(hour) {
  return `${String(Math.min(hour, 24)).padStart(2, '0')}:00`;
}

export const MAX_VISIBLE_LANES = 4;

export function computeEventLayouts(dayEvents, maxLanes = MAX_VISIBLE_LANES) {
  if (!dayEvents || dayEvents.length === 0) return {};
  
  const sorted = [...dayEvents].sort((a, b) => {
    const startDiff = (a.startTime || '').localeCompare(b.startTime || '');
    if (startDiff !== 0) return startDiff;
    return (a.endTime || '').localeCompare(b.endTime || '');
  });

  const clusters = [];
  for (const event of sorted) {
    let placed = false;
    for (const cluster of clusters) {
      const overlapsAny = cluster.some(e => {
        const aStart = e.startTime || '00:00';
        const aEnd = e.endTime || '23:59';
        const bStart = event.startTime || '00:00';
        const bEnd = event.endTime || '23:59';
        return aStart < bEnd && aEnd > bStart;
      });
      if (overlapsAny) {
        cluster.push(event);
        placed = true;
        break;
      }
    }
    if (!placed) {
      clusters.push([event]);
    }
  }

  const layouts = {};
  for (const cluster of clusters) {
    const lanes = [];
    const overflowEvents = [];
    for (const event of cluster) {
      let laneIndex = 0;
      let foundLane = false;
      for (let i = 0; i < lanes.length; i++) {
        if (lanes[i] <= (event.startTime || '00:00')) {
          laneIndex = i;
          lanes[i] = event.endTime || '23:59';
          foundLane = true;
          break;
        }
      }
      if (!foundLane) {
        laneIndex = lanes.length;
        lanes.push(event.endTime || '23:59');
      }
      if (laneIndex >= maxLanes) {
        overflowEvents.push(event);
        continue;
      }
      layouts[event.id] = { lane: laneIndex, totalLanes: 0 };
    }
    
    const visibleLanes = Math.min(lanes.length, maxLanes);
    for (const event of cluster) {
      if (layouts[event.id]) {
        layouts[event.id].totalLanes = visibleLanes;
      }
    }
    
    if (overflowEvents.length > 0) {
      const firstOv = overflowEvents[0];
      const lastOv = overflowEvents[overflowEvents.length - 1];
      const ovStart = firstOv.startTime || '00:00';
      const ovEnd = lastOv.endTime || '23:59';
      const ovTop = timeToY(ovStart);
      const ovHeight = Math.max(42, timeToY(ovEnd) - ovTop);
      layouts['__overflow__'] = {
        count: overflowEvents.length,
        top: ovTop,
        height: ovHeight,
        lane: 0,
        totalLanes: 1,
      };
    }
  }

  return layouts;
}



export function getEventSeriesBadge(ev, allEvents = []) {
  const groupId = String(ev?.groupId || '').trim();
  if (!groupId) return '';

  const series = (allEvents || [])
    .filter(item => String(item?.groupId || '').trim() === groupId)
    .sort((a, b) => {
      const byDate = String(a?.date || '').localeCompare(String(b?.date || ''));
      if (byDate !== 0) return byDate;
      const byStart = String(a?.startTime || '').localeCompare(String(b?.startTime || ''));
      if (byStart !== 0) return byStart;
      const bySalon = String(a?.salon || '').localeCompare(String(b?.salon || ''));
      if (bySalon !== 0) return bySalon;
      return String(a?.id || '').localeCompare(String(b?.id || ''));
    });

  if (series.length <= 1) return '';
  const index = series.findIndex(item => String(item?.id || '') === String(ev?.id || ''));
  if (index < 0) return '';
  return `Reserva ${index + 1}/${series.length}`;
}

export function getStatusAbbreviation(status) {
  switch (status) {
    case 'Reserva sin Cotizacion': return 'RSC';
    case '1er Cotizacion': return '1C';
    case 'Perdido': return 'P';
    case 'Seguimiento': return 'S';
    case 'Lista de Espera': return 'LE';
    case 'Pre reserva': return 'PR';
    case 'Confirmado': return 'C';
    case 'Cancelado': return 'CAN';
    case 'Mantenimiento': return 'MNT';
    case 'Mantenimiento Realizado': return 'MR';
    default: return '';
  }
}

export const weekViewStyle = { display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: '#f8fafc' };
export const weekScrollContainerStyle = { flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', position: 'relative' };
export const weekHeaderStyle = {
  display: 'flex', 
  background: '#ffffff', 
  borderBottom: '2px solid #cbd5e1', 
  position: 'sticky',
  top: 0,
  zIndex: 20,
  flexShrink: 0
};
export const weekHourColumnStyle = { 
  width: '70px', 
  flexShrink: 0, 
  borderRight: '1px solid #e2e8f0',
  borderBottom: '2px solid #cbd5e1',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: '12px',
  fontWeight: '800',
  color: '#94a3b8',
  background: '#f8fafc',
  position: 'sticky',
  left: 0,
  zIndex: 21
};
export const weekHeaderDaysStyle = { flex: 1, display: 'flex' };