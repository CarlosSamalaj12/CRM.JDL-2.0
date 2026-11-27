import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import { formatMoney } from '../../utils/numberToWords';
import { getEquipos } from '../../services/api.js';
import { getHabitacionesApi, getMetasHabitacionesApi } from '../../services/habitacionesService';
import ReportInfo from './components/ReportInfo';
import MultiSelect from './components/MultiSelect';
import MobileCollapsibleFilters from './components/MobileCollapsibleFilters';
import { getEventSeriesFinancialMeta, getQuoteTotalGtq } from './components/eventSeriesUtils';

// ── Minimalist Vector Icons ──
function IconCalendar({ size = 15, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function IconTrendingUp({ size = 16, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
      <polyline points="17 6 23 6 23 12" />
    </svg>
  );
}

function IconTarget({ size = 16, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}

function IconUsers({ size = 16, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function IconAward({ size = 16, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="7" />
      <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
    </svg>
  );
}

function IconStar({ size = 16, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

function IconDownload({ size = 14, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function IconChevronLeft({ size = 14, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

function IconClock({ size = 15, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function IconCheckCircle({ size = 14, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

function IconLayers({ size = 15, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="12 2 2 7 12 12 22 7 12 2" />
      <polyline points="2 17 12 22 22 17" />
      <polyline points="2 12 12 17 22 12" />
    </svg>
  );
}

function IconEventSparkles({ size = 15, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
      <circle cx="12" cy="15" r="1.5" fill={color} />
    </svg>
  );
}

function IconBed({ size = 15, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 7v14M21 7v14M3 13h18M6 13V9a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4" />
      <circle cx="9" cy="10" r="1" fill={color} />
    </svg>
  );
}

function isHabitacionInStatusFilter(habEstado, statusFilter) {
  if (!statusFilter || statusFilter.size === 0) return true;
  const raw = String(habEstado || '').trim().toLowerCase();
  for (const sf of statusFilter) {
    const s = String(sf).trim().toLowerCase();
    if (raw === s) return true;
    if (s === 'confirmado' && (raw === 'confirmada' || raw === 'confirmado')) return true;
    if (s === 'confirmada' && (raw === 'confirmada' || raw === 'confirmado')) return true;
    if (s === 'pre reserva' && (raw === 'pre reserva' || raw === 'pre-reserva' || raw === 'prereserva')) return true;
    if (s === 'cancelado' && (raw === 'cancelada' || raw === 'cancelado')) return true;
  }
  return false;
}

function getLocalDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMonthName(m) {
  return ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'][m] || '';
}

function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

const ALL_STATUSES = [
  'Pre reserva', 'Reserva sin Cotizacion', '1er Cotizacion', 'Seguimiento',
  'Lista de Espera', 'Confirmado', 'Cancelado', 'Perdido'
];

// Estados que cuentan como "potencial a cerrar" (lo que se podría sumar a la venta confirmada
// si se logra convertir el evento). La venta confirmada viene solo de "Confirmado".
const POTENTIAL_STATUSES = ['Pre reserva', '1er Cotizacion', 'Seguimiento', 'Lista de Espera'];
const CONFIRMED_STATUS = 'Confirmado';

const STATUS_COLORS = {
  'Pre reserva': { bg: '#fef3c7', text: '#92400e', border: '#fcd34d' },
  'Reserva sin Cotizacion': { bg: '#f1f5f9', text: '#475569', border: '#cbd5e1' },
  '1er Cotizacion': { bg: '#dbeafe', text: '#1e40af', border: '#93c5fd' },
  'Seguimiento': { bg: '#e0e7ff', text: '#3730a3', border: '#a5b4fc' },
  'Lista de Espera': { bg: '#fef3c7', text: '#92400e', border: '#fcd34d' },
  'Confirmado': { bg: '#d1fae5', text: '#065f46', border: '#6ee7b7' },
  'Cancelado': { bg: '#fee2e2', text: '#991b1b', border: '#fca5a5' },
  'Mantenimiento': { bg: '#f3e8ff', text: '#6b21a8', border: '#c4b5fd' },
  'Perdido': { bg: '#fce7f3', text: '#9d174d', border: '#f9a8d4' },
  'Realizado': { bg: '#d1fae5', text: '#065f46', border: '#6ee7b7' },
};

function TeamIcon({ name, size = 20, color = '#ffffff' }) {
  if (name === 'trending-up') return <IconTrendingUp size={size} color={color} />;
  if (name === 'award') return <IconAward size={size} color={color} />;
  if (name === 'star') return <IconStar size={size} color={color} />;
  if (name === 'target') return <IconTarget size={size} color={color} />;
  if (name === 'users') return <IconUsers size={size} color={color} />;
  if (name === 'calendar') return <IconCalendar size={size} color={color} />;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
      <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
    </svg>
  );
}

// Colores/íconos vectoriales para los equipos (rotan si hay más de los definidos)
const TEAM_THEMES = [
  { color: '#10b981', bg: '#dcfce7', textColor: '#065f46', icon: 'briefcase' },
  { color: '#3b82f6', bg: '#dbeafe', textColor: '#1e40af', icon: 'trending-up' },
  { color: '#8b5cf6', bg: '#ede9fe', textColor: '#5b21b6', icon: 'award' },
  { color: '#f59e0b', bg: '#fef3c7', textColor: '#92400e', icon: 'star' },
  { color: '#ec4899', bg: '#fce7f3', textColor: '#9d174d', icon: 'target' },
  { color: '#06b6d4', bg: '#cffafe', textColor: '#155e75', icon: 'users' },
  { color: '#ef4444', bg: '#fee2e2', textColor: '#991b1b', icon: 'award' },
  { color: '#84cc16', bg: '#ecfccb', textColor: '#3f6212', icon: 'calendar' },
];

export default function ReportsProyeccionMetas({ onClose }) {
  const { events, users } = useOutletContext();
  const sellerUsers = useMemo(() => (users || []).filter(u => {
    const r = String(u.role || '').toLowerCase();
    const isActive = u.active !== false;
    // Solo vendedores activos con meta habilitada
    return r === 'vendedor' && isActive && u.salesTargetEnabled === true;
  }), [users]);

  const today = new Date();
  const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const lastOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);

  const [fromDate, setFromDate] = useState(getLocalDateStr(firstOfMonth));
  const [toDate, setToDate] = useState(getLocalDateStr(lastOfMonth));
  const [projectionMode, setProjectionMode] = useState('consolidado'); // 'consolidado' | 'eventos' | 'habitaciones'
  const [habitacionesList, setHabitacionesList] = useState([]);
  const [habitacionesMetasMap, setHabitacionesMetasMap] = useState(new Map());
  const [userFilter, setUserFilter] = useState(new Set()); // Set vacío = "Todos"
  const [statusFilter, setStatusFilter] = useState(new Set(['Confirmado', 'Pre reserva']));
  const [hoveredBar, setHoveredBar] = useState(null);
  const [hoveredBarPos, setHoveredBarPos] = useState(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const reportRef = useRef(null);

  useEffect(() => {
    let isCancelled = false;
    (async () => {
      try {
        const [habRes, metasRes] = await Promise.all([
          getHabitacionesApi({ desde: fromDate, hasta: toDate }),
          getMetasHabitacionesApi()
        ]);
        if (!isCancelled) {
          setHabitacionesList(habRes?.reservas || []);
          const mMap = new Map();
          (metasRes?.todas || []).forEach(m => {
            if (m.id_usuario) mMap.set(String(m.id_usuario), Number(m.monto || 0));
          });
          setHabitacionesMetasMap(mMap);
        }
      } catch (err) {
        console.warn('Error cargando habitaciones para proyección de metas:', err);
      }
    })();
    return () => { isCancelled = true; };
  }, [fromDate, toDate]);

  // ── Compute days elapsed and remaining ──
  // Los rangos de fechas son INCLUSIVOS en ambos extremos (e.g. 1-31 de julio = 31 días).
  // El cálculo (end - start) en ms da 30 días para ese rango, así que se suma +1.
  // Usamos Math.floor + 1 para no pasarnos cuando hay horas/minutos en "now"
  // (e.g. now=29jul 15:39 → elapsedMs=28.65 días → floor=28 → +1=29, no 30).
  const periodInfo = useMemo(() => {
    const start = new Date(fromDate + 'T00:00:00');
    const end = new Date(toDate + 'T00:00:00');
    const now = new Date();
    const clamp = (d) => d < start ? start : (d > end ? end : d);
    const elapsedMs = clamp(now).getTime() - start.getTime();
    const totalMs = end.getTime() - start.getTime();
    // +1 para incluir ambos extremos (Jul 1 → Jul 31 = 31 días, no 30)
    const elapsedDays = Math.max(1, Math.floor(elapsedMs / 86400000) + 1);
    const totalDays = Math.max(1, Math.floor(totalMs / 86400000) + 1);
    const remainingDays = Math.max(0, totalDays - elapsedDays);
    return { elapsedDays, totalDays, remainingDays };
  }, [fromDate, toDate]);

  // Clave del mes actual (YYYY-MM) para resaltar en gráficos
  const currentMonthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;

  // ── Equipos de trabajo ──
  const [equipos, setEquipos] = useState([]);
  useEffect(() => {
    (async () => {
      try {
        const data = await getEquipos();
        setEquipos(Array.isArray(data) ? data : (data?.equipos || []));
      } catch (err) {
        console.warn('No se pudieron cargar los equipos:', err);
        setEquipos([]);
      }
    })();
  }, []);

  // Mapeo teamId â†’ info del equipo
  const equipoById = useMemo(() => {
    const map = new Map();
    for (const eq of equipos) {
      const id = String(eq.id ?? eq.equipo_id ?? '').trim();
      if (id) {
        map.set(id, {
          id,
          nombre: eq.nombre || eq.name || 'Sin nombre',
          descripcion: eq.descripcion || eq.description || ''
        });
      }
    }
    return map;
  }, [equipos]);

  // ── Generate months ──
  const monthList = useMemo(() => {
    const months = [];
    const start = new Date(fromDate + 'T00:00:00');
    const end = new Date(toDate + 'T00:00:00');
    const cur = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cur <= end) {
      const y = cur.getFullYear();
      const m = cur.getMonth();
      months.push({
        key: `${y}-${String(m + 1).padStart(2, '0')}`,
        year: y,
        month: m,
        monthName: getMonthName(m),
        amount: 0,
      });
      cur.setMonth(cur.getMonth() + 1);
    }
    return months;
  }, [fromDate, toDate]);

  // ── Set compartido de userIds con meta habilitada (fuente única de verdad) ──
  const usersWithGoalIds = useMemo(() => {
    return new Set(
      (users || [])
        .filter(u => {
          const role = String(u.role || '').toLowerCase();
          return (role === 'vendedor' || role === 'admin') && u.salesTargetEnabled === true;
        })
        .map(u => String(u.id))
    );
  }, [users]);

  // ── Aggregate sales by user ──
  const projectionData = useMemo(() => {
    if (!events || !monthList.length || !users) return { userRows: [] };

    // Aggregate sales by userId (deduplicando por groupId igual que Comisiones)
    const salesByUser = {};
    const eventsByUser = {};
    // Potencial por vendedor: dinero en pendiente (los 4 estados pre-cierre),
    // NO se filtra por statusFilter (siempre se muestra el pendiente completo).
    const potentialByUser = {};
    const potentialEventsByUser = {};
    const seenReservations = new Set();
    for (const ev of events) {
      const reservationKey = ev.groupId || ev.id;
      if (reservationKey) {
        if (seenReservations.has(reservationKey)) continue;
        seenReservations.add(reservationKey);
      }

      const financialMeta = getEventSeriesFinancialMeta(ev, events);
      const primaryEvent = financialMeta.primaryEvent || ev;
      const d = String(financialMeta.startDate || primaryEvent?.eventDateStart || primaryEvent?.date || ev?.eventDateStart || ev?.date || '').trim();
      if (!d || d < fromDate || d > toDate) continue;

      const userId = String(primaryEvent?.userId || ev?.userId || '').trim();
      if (!userId) continue;
      if (userFilter.size > 0 && !userFilter.has(userId)) continue;
      if (!usersWithGoalIds.has(userId)) continue;

      const quote = primaryEvent?.quote || ev?.quote;
      const amount = Math.max(0, getQuoteTotalGtq(quote));
      if (amount <= 0) continue;

      const status = String(primaryEvent?.status || ev?.status || '').trim();

      // Venta confirmada (respeta statusFilter)
      if (statusFilter.has(status)) {
        salesByUser[userId] = (salesByUser[userId] || 0) + amount;
        eventsByUser[userId] = (eventsByUser[userId] || 0) + 1;
      }

      // Potencial a cerrar (4 estados pre-cierre)
      if (POTENTIAL_STATUSES.includes(status)) {
        potentialByUser[userId] = (potentialByUser[userId] || 0) + amount;
        potentialEventsByUser[userId] = (potentialEventsByUser[userId] || 0) + 1;
      }
    }

    // Acumular ventas y potencial de habitaciones por vendedor
    const roomSalesByUser = {};
    const roomCountByUser = {};
    const roomPotentialByUser = {};
    const roomPotentialCountByUser = {};

    for (const hab of habitacionesList) {
      const uId = String(hab.id_vendedor || '').trim();
      if (!uId) continue;
      if (usersWithGoalIds.size > 0 && !usersWithGoalIds.has(uId)) continue;
      if (userFilter.size > 0 && !userFilter.has(uId)) continue;
      const m = Number(hab.monto_total || 0);
      const habEst = String(hab.estado || '').trim();
      if (isHabitacionInStatusFilter(habEst, statusFilter)) {
        roomSalesByUser[uId] = (roomSalesByUser[uId] || 0) + m;
        roomCountByUser[uId] = (roomCountByUser[uId] || 0) + 1;
      }
      const rawEst = habEst.toLowerCase();
      if (rawEst.includes('pre') || (rawEst.includes('reserva') && !rawEst.includes('confirm'))) {
        roomPotentialByUser[uId] = (roomPotentialByUser[uId] || 0) + m;
        roomPotentialCountByUser[uId] = (roomPotentialCountByUser[uId] || 0) + 1;
      }
    }

    const rows = [];
    for (const user of users) {
      const role = String(user.role || '').toLowerCase();
      // Solo procesar usuarios con meta habilitada
      if ((role !== 'vendedor' && role !== 'admin') || user.salesTargetEnabled !== true) continue;
      const userId = String(user.id).trim();
      if (!userId) continue;

      let currentSales = 0;
      let eventCount = 0;
      let userPotential = 0;
      let userPotentialCount = 0;

      if (projectionMode === 'eventos') {
        currentSales = salesByUser[userId] || 0;
        eventCount = eventsByUser[userId] || 0;
        userPotential = potentialByUser[userId] || 0;
        userPotentialCount = potentialEventsByUser[userId] || 0;
      } else if (projectionMode === 'habitaciones') {
        currentSales = roomSalesByUser[userId] || 0;
        eventCount = roomCountByUser[userId] || 0;
        userPotential = roomPotentialByUser[userId] || 0;
        userPotentialCount = roomPotentialCountByUser[userId] || 0;
      } else { // 'consolidado'
        currentSales = (salesByUser[userId] || 0) + (roomSalesByUser[userId] || 0);
        eventCount = (eventsByUser[userId] || 0) + (roomCountByUser[userId] || 0);
        userPotential = (potentialByUser[userId] || 0) + (roomPotentialByUser[userId] || 0);
        userPotentialCount = (potentialEventsByUser[userId] || 0) + (roomPotentialCountByUser[userId] || 0);
      }

      let tiers = [];
      if (projectionMode === 'habitaciones' && habitacionesMetasMap.has(userId) && habitacionesMetasMap.get(userId) > 0) {
        const habTarget = habitacionesMetasMap.get(userId);
        tiers = [{ name: 'Meta Habitaciones', amount: habTarget, percentage: 100 }];
      } else {
        tiers = Array.isArray(user.goalTiers) ? [...user.goalTiers].filter(t => t.amount > 0).sort((a, b) => a.amount - b.amount) : [];
      }
      const hasTiers = tiers.length > 0;

      // Find current tier and next tier
      let reachedTier = null;
      let nextTier = null;
      let currentTierIdx = -1;

      if (hasTiers) {
        for (let i = 0; i < tiers.length; i++) {
          if (currentSales >= tiers[i].amount) {
            reachedTier = tiers[i];
            currentTierIdx = i;
          }
        }
        nextTier = tiers[currentTierIdx + 1] || null;
      }

      // Calculate projections
      const neededForNext = nextTier ? Math.max(0, nextTier.amount - currentSales) : 0;
      const dailyAvg = periodInfo.elapsedDays > 0 ? currentSales / periodInfo.elapsedDays : 0;
      const projectedTotal = dailyAvg * periodInfo.totalDays;
      const projectedCommission = reachedTier ? (projectedTotal * reachedTier.percentage) / 100 : 0;
      const potentialCommissionNext = nextTier ? (projectedTotal * nextTier.percentage) / 100 : 0;
      const dailyNeeded = periodInfo.remainingDays > 0 ? neededForNext / periodInfo.remainingDays : 0;
      const canReachNext = projectedTotal >= (nextTier?.amount || Infinity);
      const pctToNext = nextTier && currentSales > 0
        ? Math.min(100, Math.max(0, ((currentSales - (reachedTier?.amount || 0)) / (nextTier.amount - (reachedTier?.amount || 0))) * 100))
        : 0;

      rows.push({
        userId,
        name: user.fullName || user.name || userId,
        currentSales,
        eventCount,
        eventAvg: eventCount > 0 ? currentSales / eventCount : 0,
        dailyAvg,
        projectedTotal,
        projectedCommission,
        hasTiers,
        tiers,
        reachedTier,
        nextTier,
        neededForNext,
        dailyNeeded,
        canReachNext,
        pctToNext,
        gapStatus: neededForNext === 0 ? 'complete' : (dailyNeeded <= dailyAvg ? 'on_track' : 'needs_boost'),
        potentialCommissionNext,
        potential: userPotential,
        potentialEventCount: userPotentialCount,
      });
    }

    // Sort: users with tiers first, then by current sales desc
    rows.sort((a, b) => {
      if (a.hasTiers && !b.hasTiers) return -1;
      if (!a.hasTiers && b.hasTiers) return 1;
      return b.currentSales - a.currentSales;
    });

    return { userRows: rows };
  }, [events, monthList, users, periodInfo, userFilter, statusFilter, usersWithGoalIds, fromDate, toDate, projectionMode, habitacionesList, habitacionesMetasMap]);

  const { userRows } = projectionData;

  // ── Aggregated KPIs ──
  const totalCurrentSales = useMemo(() => userRows.reduce((s, r) => s + r.currentSales, 0), [userRows]);
  const totalProjected = useMemo(() => userRows.reduce((s, r) => s + r.projectedTotal, 0), [userRows]);
  const totalGapNeeded = useMemo(() => userRows.reduce((s, r) => s + r.neededForNext, 0), [userRows]);
  const usersOnTrack = useMemo(() => userRows.filter(r => r.hasTiers && r.gapStatus === 'on_track').length, [userRows]);
  const usersNeedBoost = useMemo(() => userRows.filter(r => r.hasTiers && r.gapStatus === 'needs_boost').length, [userRows]);
  const usersComplete = useMemo(() => userRows.filter(r => r.hasTiers && r.gapStatus === 'complete').length, [userRows]);

  // Max bar amount: cubre las 3 series (sales, sales+gap, potencial)
  // así el chart no se recorta si algún vendedor tiene un potencial grande.
  const maxSales = useMemo(() => {
    if (userRows.length === 0) return 0;
    return Math.max(...userRows.map(r => Math.max(
      r.currentSales,
      r.neededForNext > 0 ? r.currentSales + r.neededForNext : 0,
      r.potential
    )));
  }, [userRows]);

  // Tiers únicos (deduplicados por nombre+monto) de todos los vendedores,
  // para dibujar líneas de referencia en el chart.
  const allTiers = useMemo(() => {
    const map = new Map();
    for (const u of (users || [])) {
      const tiers = Array.isArray(u.goalTiers) ? u.goalTiers : [];
      for (const t of tiers) {
        if (t && t.amount > 0) {
          const key = `${t.name || 'Tier'}_${t.amount}`;
          if (!map.has(key)) {
            map.set(key, { name: t.name || 'Tier', amount: Number(t.amount) || 0 });
          }
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.amount - b.amount);
  }, [users]);

  // Ajusta maxBarAmount para incluir también el tier más alto
  const maxBarAmount = useMemo(() => {
    const maxRow = maxSales;
    const maxTier = allTiers.length > 0 ? Math.max(...allTiers.map(t => t.amount)) : 0;
    return Math.max(maxRow, maxTier) * 1.1 || 1;
  }, [maxSales, allTiers]);

  // ── Potencial de venta: dinero en pendiente (estados pre-cierre) por mes ──
  // Compara la venta confirmada (Confirmado) con el potencial a cerrar
  // (Pre reserva + 1er Cotizacion + Seguimiento + Lista de Espera).
  // Ignora el statusFilter del reporte principal — el potencial siempre muestra el pendiente completo.
  const potentialData = useMemo(() => {
    if (!events || !monthList.length) {
      return { months: [], totalActual: 0, totalPotential: 0, coveragePct: 0, crecimientoPct: 0 };
    }

    const monthActual = {};
    const monthPotential = {};
    const monthCounts = { actual: 0, potential: 0 };
    for (const m of monthList) {
      monthActual[m.key] = 0;
      monthPotential[m.key] = 0;
    }

    // Usar el set compartido de usersWithGoalIds (definido fuera)

    if (projectionMode !== 'habitaciones' && events) {
      const seenForMonths = new Set();
      for (const ev of events) {
        const reservationKey = ev.groupId || ev.id;
        if (reservationKey) {
          if (seenForMonths.has(reservationKey)) continue;
          seenForMonths.add(reservationKey);
        }

        const financialMeta = getEventSeriesFinancialMeta(ev, events);
        const primaryEvent = financialMeta.primaryEvent || ev;
        const d = String(financialMeta.startDate || primaryEvent?.eventDateStart || primaryEvent?.date || ev?.eventDateStart || ev?.date || '').trim();
        if (!d || d < fromDate || d > toDate) continue;

        const userId = String(primaryEvent?.userId || ev?.userId || '').trim();
        // Solo contar eventos de usuarios con meta habilitada
        if (!usersWithGoalIds.has(userId)) continue;
        if (userFilter.size > 0 && !userFilter.has(userId)) continue;

        const quote = primaryEvent?.quote || ev?.quote;
        const amount = Math.max(0, getQuoteTotalGtq(quote));
        if (amount <= 0) continue;

        const status = String(primaryEvent?.status || ev?.status || '').trim();
        const monthKey = d.substring(0, 7);
        if (monthActual[monthKey] === undefined) continue;

        if (statusFilter.has(status)) {
          monthActual[monthKey] += amount;
          monthCounts.actual += 1;
        } else if (POTENTIAL_STATUSES.includes(status)) {
          monthPotential[monthKey] += amount;
          monthCounts.potential += 1;
        }
      }
    }

    if (projectionMode !== 'eventos' && habitacionesList) {
      for (const hab of habitacionesList) {
        const userId = String(hab.id_vendedor || '').trim();
        if (!usersWithGoalIds.has(userId)) continue;
        if (userFilter.size > 0 && !userFilter.has(userId)) continue;

        const d = String(hab.fecha_check_in || hab.fecha_checkin || hab.fecha_inicio || hab.fecha_reserva || '').trim().slice(0, 10);
        if (!d || d < fromDate || d > toDate) continue;

        const monthKey = d.substring(0, 7);
        if (monthActual[monthKey] === undefined) continue;

        const amount = Number(hab.monto_total || 0);
        if (amount <= 0) continue;

        const habEst = String(hab.estado || '').trim();
        if (isHabitacionInStatusFilter(habEst, statusFilter)) {
          monthActual[monthKey] += amount;
          monthCounts.actual += 1;
        }
        const rawEst = habEst.toLowerCase();
        if (rawEst.includes('pre') || (rawEst.includes('reserva') && !rawEst.includes('confirm'))) {
          monthPotential[monthKey] += amount;
          monthCounts.potential += 1;
        }
      }
    }

    const months = monthList.map(m => {
      const actual = monthActual[m.key] || 0;
      const potential = monthPotential[m.key] || 0;
      return {
        ...m,
        actual,
        potential,
        total: actual + potential,
        ratio: actual + potential > 0 ? (actual / (actual + potential)) * 100 : 0,
      };
    });

    const totalActual = months.reduce((s, m) => s + m.actual, 0);
    const totalPotential = months.reduce((s, m) => s + m.potential, 0);
    const grandTotal = totalActual + totalPotential;
    const coveragePct = grandTotal > 0 ? (totalPotential / grandTotal) * 100 : 0;
    const crecimientoPct = totalActual > 0 ? (totalPotential / totalActual) * 100 : 0;

    return { months, totalActual, totalPotential, coveragePct, crecimientoPct, monthCounts };
  }, [events, monthList, userFilter, statusFilter, fromDate, toDate, usersWithGoalIds, projectionMode, habitacionesList]);

  // ── Tooltip data ──
  const hoveredRow = useMemo(
    () => (hoveredBar !== null && userRows[hoveredBar]) ? userRows[hoveredBar] : null,
    [hoveredBar, userRows]
  );

  // ── Animation state ──
  const [animationPhase, setAnimationPhase] = useState('complete');
  const [visibleBars, setVisibleBars] = useState(9999);
  const animationKeyRef = useRef(0);
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (userRows.length > 0) {
      if (isFirstRender.current) {
        isFirstRender.current = false;
        setAnimationPhase('complete');
        setVisibleBars(userRows.length);
        return;
      }
      animationKeyRef.current += 1;
      const currentKey = animationKeyRef.current;
      setAnimationPhase('initial');
      setVisibleBars(0);

      let interval;
      const timer = setTimeout(() => {
        if (currentKey !== animationKeyRef.current) return;
        setAnimationPhase('animating');
        let i = 0;
        interval = setInterval(() => {
          i++;
          if (currentKey !== animationKeyRef.current) { clearInterval(interval); return; }
          setVisibleBars(i);
          if (i >= userRows.length) {
            clearInterval(interval);
            setAnimationPhase('complete');
          }
        }, 25);
      }, 100);
      return () => {
        clearTimeout(timer);
        if (interval) clearInterval(interval);
      };
    }
  }, [userRows]);

  const sectionStyle = (delay) => ({
    opacity: animationPhase === 'initial' ? 0 : 1,
    transform: animationPhase === 'initial' ? 'translateY(20px)' : 'translateY(0)',
    transition: `opacity 0.5s ease ${delay}ms, transform 0.5s ease ${delay}ms`,
  });

  const handleReset = () => {
    const t = new Date();
    setFromDate(getLocalDateStr(new Date(t.getFullYear(), t.getMonth(), 1)));
    setToDate(getLocalDateStr(new Date(t.getFullYear(), t.getMonth() + 1, 0)));
  };

  const setPreset = (preset) => {
    const n = new Date();
    if (preset === 'thisMonth') {
      setFromDate(getLocalDateStr(new Date(n.getFullYear(), n.getMonth(), 1)));
      setToDate(getLocalDateStr(new Date(n.getFullYear(), n.getMonth() + 1, 0)));
    } else if (preset === 'lastMonth') {
      setFromDate(getLocalDateStr(new Date(n.getFullYear(), n.getMonth() - 1, 1)));
      setToDate(getLocalDateStr(new Date(n.getFullYear(), n.getMonth(), 0)));
    } else if (preset === 'last3Months') {
      setFromDate(getLocalDateStr(new Date(n.getFullYear(), n.getMonth() - 2, 1)));
      setToDate(getLocalDateStr(new Date(n.getFullYear(), n.getMonth() + 1, 0)));
    } else if (preset === 'year') {
      setFromDate(getLocalDateStr(new Date(n.getFullYear(), 0, 1)));
      setToDate(getLocalDateStr(new Date(n.getFullYear(), 11, 31)));
    }
  };

  // ── Helper: calcula los datos de proyección para un grupo de usuarios (un equipo) ──
  const computeTeamData = useCallback((teamUsers, goalIdsSet) => {
    const goalIds = goalIdsSet || usersWithGoalIds;
    const emptyPotential = { months: [], totalActual: 0, totalPotential: 0, coveragePct: 0, crecimientoPct: 0, monthCounts: { actual: 0, potential: 0 } };
    if (!teamUsers || teamUsers.length === 0) {
      return { userRows: [], potentialData: emptyPotential, allTiers: [], maxBarAmount: 1 };
    }

    const teamUserIds = new Set(teamUsers.map(u => String(u.id)));

    // Aggregate sales + potential by user from events
    const salesByUser = {};
    const eventsByUser = {};
    const potentialByUser = {};
    const potentialEventsByUser = {};
    const seenReservations = new Set();
    
    if (events && projectionMode !== 'habitaciones') {
      for (const ev of events) {
        const reservationKey = ev.groupId || ev.id;
        if (reservationKey) {
          if (seenReservations.has(reservationKey)) continue;
          seenReservations.add(reservationKey);
        }

        const financialMeta = getEventSeriesFinancialMeta(ev, events);
        const primaryEvent = financialMeta.primaryEvent || ev;
        const d = String(financialMeta.startDate || primaryEvent?.eventDateStart || primaryEvent?.date || ev?.eventDateStart || ev?.date || '').trim();
        if (!d || d < fromDate || d > toDate) continue;

        const userId = String(primaryEvent?.userId || ev?.userId || '').trim();
        // Solo contar eventos de usuarios con meta habilitada
        if (!goalIds.has(userId) || !teamUserIds.has(userId)) continue;
        if (userFilter.size > 0 && !userFilter.has(userId)) continue;

        const quote = primaryEvent?.quote || ev?.quote;
        const amount = Math.max(0, getQuoteTotalGtq(quote));
        if (amount <= 0) continue;

        const status = String(primaryEvent?.status || ev?.status || '').trim();

        if (statusFilter.has(status)) {
          salesByUser[userId] = (salesByUser[userId] || 0) + amount;
          eventsByUser[userId] = (eventsByUser[userId] || 0) + 1;
        }
        if (POTENTIAL_STATUSES.includes(status)) {
          potentialByUser[userId] = (potentialByUser[userId] || 0) + amount;
          potentialEventsByUser[userId] = (potentialEventsByUser[userId] || 0) + 1;
        }
      }
    }

    // Room sales & potential for team
    const roomSalesByUser = {};
    const roomCountByUser = {};
    const roomPotentialByUser = {};
    const roomPotentialCountByUser = {};

    if (projectionMode !== 'eventos' && habitacionesList) {
      for (const hab of habitacionesList) {
        const uId = String(hab.id_vendedor || '').trim();
        if (!uId || !teamUserIds.has(uId) || !goalIds.has(uId)) continue;
        if (userFilter.size > 0 && !userFilter.has(uId)) continue;
        const m = Number(hab.monto_total || 0);
        const habEst = String(hab.estado || '').trim();
        if (isHabitacionInStatusFilter(habEst, statusFilter)) {
          roomSalesByUser[uId] = (roomSalesByUser[uId] || 0) + m;
          roomCountByUser[uId] = (roomCountByUser[uId] || 0) + 1;
        }
        const rawEst = habEst.toLowerCase();
        if (rawEst.includes('pre') || (rawEst.includes('reserva') && !rawEst.includes('confirm'))) {
          roomPotentialByUser[uId] = (roomPotentialByUser[uId] || 0) + m;
          roomPotentialCountByUser[uId] = (roomPotentialCountByUser[uId] || 0) + 1;
        }
      }
    }

    // Build user rows
    const rows = [];
    for (const user of teamUsers) {
      const userId = String(user.id).trim();
      if (!userId) continue;

      let currentSales = 0;
      let eventCount = 0;
      let userPotential = 0;
      let userPotentialCount = 0;

      if (projectionMode === 'eventos') {
        currentSales = salesByUser[userId] || 0;
        eventCount = eventsByUser[userId] || 0;
        userPotential = potentialByUser[userId] || 0;
        userPotentialCount = potentialEventsByUser[userId] || 0;
      } else if (projectionMode === 'habitaciones') {
        currentSales = roomSalesByUser[userId] || 0;
        eventCount = roomCountByUser[userId] || 0;
        userPotential = roomPotentialByUser[userId] || 0;
        userPotentialCount = roomPotentialCountByUser[userId] || 0;
      } else { // 'consolidado'
        currentSales = (salesByUser[userId] || 0) + (roomSalesByUser[userId] || 0);
        eventCount = (eventsByUser[userId] || 0) + (roomCountByUser[userId] || 0);
        userPotential = (potentialByUser[userId] || 0) + (roomPotentialByUser[userId] || 0);
        userPotentialCount = (potentialEventsByUser[userId] || 0) + (roomPotentialCountByUser[userId] || 0);
      }

      let tiers = [];
      if (projectionMode === 'habitaciones' && habitacionesMetasMap.has(userId) && habitacionesMetasMap.get(userId) > 0) {
        const habTarget = habitacionesMetasMap.get(userId);
        tiers = [{ name: 'Meta Habitaciones', amount: habTarget, percentage: 100 }];
      } else {
        tiers = Array.isArray(user.goalTiers) ? [...user.goalTiers].filter(t => t.amount > 0).sort((a, b) => a.amount - b.amount) : [];
      }
      const hasTiers = tiers.length > 0;

      let reachedTier = null;
      let nextTier = null;
      let currentTierIdx = -1;
      if (hasTiers) {
        for (let i = 0; i < tiers.length; i++) {
          if (currentSales >= tiers[i].amount) {
            reachedTier = tiers[i];
            currentTierIdx = i;
          }
        }
        nextTier = tiers[currentTierIdx + 1] || null;
      }
      const neededForNext = nextTier ? Math.max(0, nextTier.amount - currentSales) : 0;
      const dailyAvg = periodInfo.elapsedDays > 0 ? currentSales / periodInfo.elapsedDays : 0;
      const projectedTotal = dailyAvg * periodInfo.totalDays;
      const projectedCommission = reachedTier ? (projectedTotal * reachedTier.percentage) / 100 : 0;
      const potentialCommissionNext = nextTier ? (projectedTotal * nextTier.percentage) / 100 : 0;
      const dailyNeeded = periodInfo.remainingDays > 0 ? neededForNext / periodInfo.remainingDays : 0;
      const canReachNext = projectedTotal >= (nextTier?.amount || Infinity);
      const pctToNext = nextTier && currentSales > 0
        ? Math.min(100, Math.max(0, ((currentSales - (reachedTier?.amount || 0)) / (nextTier.amount - (reachedTier?.amount || 0))) * 100))
        : 0;

      rows.push({
        userId, name: user.fullName || user.name || userId,
        currentSales, eventCount,
        eventAvg: eventCount > 0 ? currentSales / eventCount : 0,
        dailyAvg, projectedTotal, projectedCommission,
        hasTiers, tiers, reachedTier, nextTier,
        neededForNext, dailyNeeded, canReachNext, pctToNext,
        gapStatus: neededForNext === 0 ? 'complete' : (dailyNeeded <= dailyAvg ? 'on_track' : 'needs_boost'),
        potentialCommissionNext,
        potential: userPotential,
        potentialEventCount: userPotentialCount,
      });
    }
    rows.sort((a, b) => {
      if (a.hasTiers && !b.hasTiers) return -1;
      if (!a.hasTiers && b.hasTiers) return 1;
      return b.currentSales - a.currentSales;
    });

    // Tiers únicos del equipo
    const tierMap = new Map();
    for (const r of rows) {
      for (const t of (r.tiers || [])) {
        if (t && t.amount > 0) {
          const key = `${t.name || 'Tier'}_${t.amount}`;
          if (!tierMap.has(key)) {
            tierMap.set(key, { name: t.name || 'Tier', amount: Number(t.amount) || 0 });
          }
        }
      }
    }
    const allTiers = Array.from(tierMap.values()).sort((a, b) => a.amount - b.amount);

    // Max bar amount del equipo
    const maxSalesTeam = rows.length > 0 ? Math.max(...rows.map(r => Math.max(
      r.currentSales,
      r.neededForNext > 0 ? r.currentSales + r.neededForNext : 0,
      r.potential
    ))) : 0;
    const maxTier = allTiers.length > 0 ? Math.max(...allTiers.map(t => t.amount)) : 0;
    const maxBarAmount = Math.max(maxSalesTeam, maxTier) * 1.1 || 1;

    // Potencial por mes del equipo
    const monthActual = {};
    const monthPotential = {};
    const monthCounts = { actual: 0, potential: 0 };
    for (const m of (monthList || [])) {
      monthActual[m.key] = 0;
      monthPotential[m.key] = 0;
    }

    if (events && projectionMode !== 'habitaciones') {
      const seenForMonths = new Set();
      for (const ev of events) {
        const reservationKey = ev.groupId || ev.id;
        if (reservationKey) {
          if (seenForMonths.has(reservationKey)) continue;
          seenForMonths.add(reservationKey);
        }

        const financialMeta = getEventSeriesFinancialMeta(ev, events);
        const primaryEvent = financialMeta.primaryEvent || ev;
        const d = String(financialMeta.startDate || primaryEvent?.eventDateStart || primaryEvent?.date || ev?.eventDateStart || ev?.date || '').trim();
        if (!d || d < fromDate || d > toDate) continue;

        const userId = String(primaryEvent?.userId || ev?.userId || '').trim();
        if (!teamUserIds.has(userId)) continue;
        if (userFilter.size > 0 && !userFilter.has(userId)) continue;

        const quote = primaryEvent?.quote || ev?.quote;
        const amount = Math.max(0, getQuoteTotalGtq(quote));
        if (amount <= 0) continue;

        const status = String(primaryEvent?.status || ev?.status || '').trim();
        const monthKey = d.substring(0, 7);
        if (monthActual[monthKey] === undefined) continue;
        
        if (statusFilter.has(status)) {
          monthActual[monthKey] += amount;
          monthCounts.actual += 1;
        } else if (POTENTIAL_STATUSES.includes(status)) {
          monthPotential[monthKey] += amount;
          monthCounts.potential += 1;
        }
      }
    }

    if (projectionMode !== 'eventos' && habitacionesList) {
      for (const hab of habitacionesList) {
        const userId = String(hab.id_vendedor || '').trim();
        if (!teamUserIds.has(userId)) continue;
        if (userFilter.size > 0 && !userFilter.has(userId)) continue;

        const d = String(hab.fecha_check_in || hab.fecha_checkin || hab.fecha_inicio || hab.fecha_reserva || '').trim().slice(0, 10);
        if (!d || d < fromDate || d > toDate) continue;

        const monthKey = d.substring(0, 7);
        if (monthActual[monthKey] === undefined) continue;

        const amount = Number(hab.monto_total || 0);
        if (amount <= 0) continue;

        const habEst = String(hab.estado || '').trim();
        if (isHabitacionInStatusFilter(habEst, statusFilter)) {
          monthActual[monthKey] += amount;
          monthCounts.actual += 1;
        }
        const rawEst = habEst.toLowerCase();
        if (rawEst.includes('pre') || (rawEst.includes('reserva') && !rawEst.includes('confirm'))) {
          monthPotential[monthKey] += amount;
          monthCounts.potential += 1;
        }
      }
    }

    const months = (monthList || []).map(m => {
      const actual = monthActual[m.key] || 0;
      const potential = monthPotential[m.key] || 0;
      return { ...m, actual, potential, total: actual + potential, ratio: actual + potential > 0 ? (actual / (actual + potential)) * 100 : 0 };
    });
    const totalActual = months.reduce((s, m) => s + m.actual, 0);
    const totalPotential = months.reduce((s, m) => s + m.potential, 0);
    const grandTotal = totalActual + totalPotential;
    const coveragePct = grandTotal > 0 ? (totalPotential / grandTotal) * 100 : 0;
    const crecimientoPct = totalActual > 0 ? (totalPotential / totalActual) * 100 : 0;
    const potentialData = { months, totalActual, totalPotential, coveragePct, crecimientoPct, monthCounts };

    return { userRows: rows, potentialData, allTiers, maxBarAmount };
  }, [events, monthList, fromDate, toDate, userFilter, statusFilter, periodInfo, usersWithGoalIds, projectionMode, habitacionesList, habitacionesMetasMap]);

  // ── Agrupa usuarios por equipo y calcula proyección por equipo ──
  const teamProjections = useMemo(() => {
    if (!users || users.length === 0) return [];

    // Agrupa usuarios por teamId (solo vendedores con meta habilitada)
    const groupsMap = new Map();
    for (const u of users) {
      const role = String(u.role || '').toLowerCase();
      // Solo incluir usuarios con meta habilitada
      if ((role !== 'vendedor' && role !== 'admin') || u.salesTargetEnabled !== true) continue;
      const tid = u.teamId != null ? String(u.teamId) : '__no_team__';
      if (!groupsMap.has(tid)) groupsMap.set(tid, []);
      groupsMap.get(tid).push(u);
    }

    // Construye la lista de equipos a mostrar
    const teamList = [];
    // Primero los equipos conocidos (en el orden del fetch)
    for (const eq of equipos) {
      const tid = String(eq.id);
      const members = groupsMap.get(tid) || [];
      if (members.length === 0) continue;
      const theme = TEAM_THEMES[teamList.length % TEAM_THEMES.length];
      teamList.push({
        id: tid,
        name: eq.nombre,
        descripcion: eq.descripcion,
        members,
        theme,
        ...computeTeamData(members)
      });
      groupsMap.delete(tid);
    }
    // Luego usuarios sin equipo
    if (groupsMap.has('__no_team__')) {
      const members = groupsMap.get('__no_team__');
      const theme = TEAM_THEMES[teamList.length % TEAM_THEMES.length];
      teamList.push({
        id: '__no_team__',
        name: 'Sin equipo asignado',
        descripcion: 'Vendedores sin equipo configurado',
        members,
        theme,
        ...computeTeamData(members)
      });
      groupsMap.delete('__no_team__');
    }
    // Cualquier teamId restante que no esté en la lista de equipos
    for (const [tid, members] of groupsMap.entries()) {
      const theme = TEAM_THEMES[teamList.length % TEAM_THEMES.length];
      teamList.push({
        id: tid,
        name: `Equipo #${tid}`,
        descripcion: '',
        members,
        theme,
        ...computeTeamData(members)
      });
    }
    // Devolver todos los equipos con usuarios con meta habilitada
    return teamList;
  }, [users, equipos, computeTeamData]);

  // ── Totales derivados directamente de los equipos para garantizar consistencia ──
  // Usamos la suma de teamSales (que sale de salesByUser) y teamPotential,
  // exactamente los mismos números que se muestran en el header de cada equipo.
  const totalsFromTeams = useMemo(() => {
    let totalActual = 0;
    let totalPotential = 0;
    let totalActualCount = 0;
    let totalPotentialCount = 0;
    for (const team of teamProjections) {
      // Sumar teamSales (que viene de salesByUser - los mismos datos que muestran los equipos)
      const teamSales = (team.userRows || []).reduce((s, r) => s + (r.currentSales || 0), 0);
      const teamPotential = (team.userRows || []).reduce((s, r) => s + (r.potential || 0), 0);
      totalActual += teamSales;
      totalPotential += teamPotential;
      // Contar eventos confirmados
      for (const row of (team.userRows || [])) {
        if (row.currentSales > 0) totalActualCount += row.eventCount || 0;
        if (row.potential > 0) totalPotentialCount += row.potentialEventCount || 0;
      }
    }
    return { totalActual, totalPotential, totalActualCount, totalPotentialCount };
  }, [teamProjections]);

  // Reemplazar potentialData con los totales derivados de los equipos
  const effectivePotentialData = useMemo(() => {
    if (teamProjections.length === 0) return potentialData;
    // Reconstruir la estructura de potentialData pero con los totales de los equipos
    const totalActual = totalsFromTeams.totalActual;
    const totalPotential = totalsFromTeams.totalPotential;
    const grandTotal = totalActual + totalPotential;
    // Reconstruir months sumando los datos de cada equipo
    const monthMap = new Map();
    for (const team of teamProjections) {
      for (const m of (team.potentialData?.months || [])) {
        if (!monthMap.has(m.key)) {
          monthMap.set(m.key, { ...m, actual: 0, potential: 0, total: 0, ratio: 0 });
        }
        const acc = monthMap.get(m.key);
        acc.actual += m.actual || 0;
        acc.potential += m.potential || 0;
        acc.total = acc.actual + acc.potential;
        acc.ratio = acc.total > 0 ? (acc.actual / acc.total) * 100 : 0;
      }
    }
    const months = Array.from(monthMap.values()).sort((a, b) => a.key.localeCompare(b.key));
    return {
      months,
      totalActual,
      totalPotential,
      coveragePct: grandTotal > 0 ? (totalPotential / grandTotal) * 100 : 0,
      crecimientoPct: totalActual > 0 ? (totalPotential / totalActual) * 100 : 0,
      monthCounts: {
        actual: totalsFromTeams.totalActualCount,
        potential: totalsFromTeams.totalPotentialCount,
      },
    };
  }, [potentialData, totalsFromTeams, teamProjections]);

  const handleExportPDF = async () => {
    setPdfLoading(true);
    try {
      const { default: html2canvas } = await import('html2canvas');
      const { default: jsPDF } = await import('jspdf');
      const el = reportRef.current;
      if (!el) { setPdfLoading(false); return; }
      const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff', logging: false, useCORS: true });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = (canvas.height * pdfW) / canvas.width;
      let heightLeft = pdfH;
      let position = 0;
      const pageH = pdf.internal.pageSize.getHeight();
      pdf.addImage(imgData, 'PNG', 0, position, pdfW, pdfH);
      heightLeft -= pageH;
      while (heightLeft > 0) {
        position -= pageH;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, pdfW, pdfH);
        heightLeft -= pageH;
      }
      pdf.save(`proyeccion_metas_${fromDate}_a_${toDate}.pdf`);
    } catch (err) {
      console.error('Error al exportar PDF:', err);
    } finally {
      setPdfLoading(false);
    }
  };

  const handleExportExcel = () => {
    const now = new Date();
    const dateStr = now.toLocaleDateString('es-GT', { day: '2-digit', month: 'long', year: 'numeric' });
    const timeStr = now.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' });
    const fmtMon = (n) => new Intl.NumberFormat('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n || 0);

    const rowsWithTiers = userRows.filter(r => r.hasTiers);
    const rowsHtml = rowsWithTiers.map((r, i) => {
      const gc = r.gapStatus === 'complete' ? '#10b981' : r.gapStatus === 'on_track' ? '#3b82f6' : '#f59e0b';
      const gl = r.gapStatus === 'complete' ? 'Completado' : r.gapStatus === 'on_track' ? 'En camino' : 'Requiere impulso';
      return `<tr${i % 2 === 1 ? ' style="background:#f8fafc"' : ''}>
        <td style="padding:6px 10px;border:1px solid #d1d5db;font-size:11px;font-weight:700;color:#0f172a">${r.name}</td>
        <td style="padding:6px 10px;border:1px solid #d1d5db;font-size:11px;font-weight:700;text-align:right;color:#059669">Q ${fmtMon(r.currentSales)}</td>
        <td style="padding:6px 10px;border:1px solid #d1d5db;font-size:11px;font-weight:600;text-align:center;color:#0f172a">${r.eventCount}</td>
        <td style="padding:6px 10px;border:1px solid #d1d5db;font-size:11px;text-align:right;color:#475569">${r.eventAvg > 0 ? 'Q ' + fmtMon(r.eventAvg) : '-'}</td>
        <td style="padding:6px 10px;border:1px solid #d1d5db;font-size:10px;color:#92400e;font-weight:600">${r.reachedTier?.name || 'Ninguno'}</td>
        <td style="padding:6px 10px;border:1px solid #d1d5db;font-size:10px;color:#0f172a;font-weight:600">${r.nextTier ? r.nextTier.name + ' (Q ' + fmtMon(r.nextTier.amount) + ')' : '-'}</td>
        <td style="padding:6px 10px;border:1px solid #d1d5db;font-size:11px;font-weight:700;text-align:right;color:#f59e0b">${r.neededForNext > 0 ? 'Q ' + fmtMon(r.neededForNext) : '-'}</td>
        <td style="padding:6px 10px;border:1px solid #d1d5db;font-size:11px;font-weight:600;text-align:right;color:#f59e0b">${r.dailyNeeded > 0 ? 'Q ' + fmtMon(r.dailyNeeded) : '-'}</td>
        <td style="padding:6px 10px;border:1px solid #d1d5db;font-size:11px;font-weight:600;text-align:right;color:#3b82f6">${r.dailyAvg > 0 ? 'Q ' + fmtMon(r.dailyAvg) : '-'}</td>
        <td style="padding:6px 10px;border:1px solid #d1d5db;font-size:11px;font-weight:700;text-align:right;color:#2563eb">Q ${fmtMon(r.projectedTotal)}</td>
        <td style="padding:6px 10px;border:1px solid #d1d5db;font-size:10px;font-weight:700;text-align:center;color:${gc}">${gl}</td>
      </tr>`;
    }).join('');

    const html = `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><meta name="ProgId" content="Excel.Sheet">
<style>table{border-collapse:collapse;font-family:'Segoe UI',Arial,sans-serif;width:100%}
th{background:#0f172a;color:#fff;padding:8px 10px;border:1px solid #0f172a;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;text-align:left}
th.right{text-align:right}</style></head><body>
<table>
  <tr><td colspan="11" style="padding:14px 10px 4px;font-size:9px;color:#64748b;font-weight:700;border:none">EMS RESERVAS - JARDINES DEL LAGO</td></tr>
  <tr><td colspan="11" style="padding:0 10px 2px;font-size:16px;font-weight:900;color:#0f172a;border:none;letter-spacing:-0.02em">Proyección de Metas</td></tr>
  <tr><td colspan="11" style="padding:0 10px 14px;font-size:11px;color:#475569;border:none">Período: ${fromDate} â†’ ${toDate} - Generado: ${dateStr} - ${timeStr}</td></tr>
  <tr>
    <th>Vendedor</th><th class="right">Ventas</th><th>Evs</th><th class="right">Prom./Ev</th><th>Tier</th><th>Siguiente</th>
    <th class="right">Necesita</th><th class="right">Diario Nec.</th><th class="right">Prom. Diario</th><th class="right">Proyectado</th><th>Estado</th>
  </tr>
  ${rowsHtml || '<tr><td colspan="11" style="padding:20px;text-align:center;border:1px solid #d1d5db;color:#94a3b8;font-size:12px">Sin datos.</td></tr>'}
  <tr>
    <td style="padding:8px 10px;border:1px solid #d1d5db;font-size:11px;font-weight:800;color:#0f172a;background:#f1f5f9;text-align:right">TOTAL - ${rowsWithTiers.length} vendedor(es)</td>
    <td style="padding:8px 10px;border:1px solid #d1d5db;font-size:12px;font-weight:900;text-align:right;color:#059669;background:#f1f5f9">Q ${fmtMon(totalCurrentSales)}</td>
    <td colspan="4" style="padding:8px 10px;border:1px solid #d1d5db;background:#f1f5f9"></td>
    <td style="padding:8px 10px;border:1px solid #d1d5db;font-size:12px;font-weight:900;text-align:right;color:#f59e0b;background:#f1f5f9">Q ${fmtMon(totalGapNeeded)}</td>
    <td colspan="2" style="padding:8px 10px;border:1px solid #d1d5db;background:#f1f5f9"></td>
    <td style="padding:8px 10px;border:1px solid #d1d5db;font-size:12px;font-weight:900;text-align:right;color:#2563eb;background:#f1f5f9">Q ${fmtMon(totalProjected)}</td>
    <td style="padding:8px 10px;border:1px solid #d1d5db;background:#f1f5f9"></td>
  </tr>
  <tr><td colspan="11" style="padding:12px 10px 4px;font-size:8px;color:#94a3b8;border:none;text-align:center">Jardines del Lago - EMS Reservas - Reporte generado el ${dateStr}</td></tr>
</table></body></html>`;

    const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `Proyeccion_Metas_${fromDate}_a_${toDate}.xls`;
    link.click();
  };

  const getGapColor = (status) => {
    if (status === 'complete') return '#10b981';
    if (status === 'on_track') return '#3b82f6';
    return '#f59e0b';
  };

  const getGapLabel = (status) => {
    if (status === 'complete') return '✓ Meta alcanzada';
    if (status === 'on_track') return 'En camino';
    return 'Requiere impulso';
  };

  return (
    <div className="reports-page-container" ref={reportRef}>
      <style>{`@keyframes tooltipFadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }`}</style>
      {/* Header */}
      <div className="reports-page-header">
        <div className="reports-brand-header">
          <div className="reports-brand-badge">
            <img src="/Oficial_JDL_acua.png" alt="" className="reports-brand-logo" />
          </div>
          <div>
            <div className="reports-eyebrow">EMS Reservas | Jardines del Lago</div>
            <div className="reports-title">Proyección de Metas</div>
            <div className="reports-subtitle">¿Cuánto necesita vender cada vendedor para alcanzar el siguiente nivel?</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <ReportInfo reportKey="proyeccion" />
          <button className="reports-btn-back btn-exit" type="button" onClick={onClose} title="Volver a la selección de reportes">
            <IconChevronLeft size={16} />
            <span>Volver a Reportes</span>
          </button>
        </div>
      </div>

      <div className="reports-page-body">
        {/* ── 5 Tarjetas KPI Ejecutivas ── */}
        <section className="reports-hero-panel" style={{ gap: '16px' }}>
          <div className="reports-mobile-kpi-2x2" style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '14px',
            width: '100%',
          }}>
            {/* Card 1: Ventas Actuales */}
            <div style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '16px',
              padding: '18px 20px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.04), 0 6px 16px -4px rgba(0,0,0,0.03)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Ventas Actuales
                </span>
                <div style={{ width: '32px', height: '32px', borderRadius: '10px', background: '#ecfdf5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <IconTrendingUp size={16} color="#059669" />
                </div>
              </div>
              <div style={{ fontSize: '24px', fontWeight: 900, color: '#0f172a', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
                {formatMoney(totalCurrentSales)}
              </div>
              <div style={{ fontSize: '11px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span>{userRows.length} vendedores evaluados</span>
              </div>
            </div>

            {/* Card 2: Proyectado Total */}
            <div style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '16px',
              padding: '18px 20px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.04), 0 6px 16px -4px rgba(0,0,0,0.03)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Venta Proyectada
                </span>
                <div style={{ width: '32px', height: '32px', borderRadius: '10px', background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <IconTarget size={16} color="#2563eb" />
                </div>
              </div>
              <div style={{ fontSize: '24px', fontWeight: 900, color: '#2563eb', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
                {formatMoney(totalProjected)}
              </div>
              <div style={{ fontSize: '11px', color: '#64748b' }}>
                Ritmo estimado fin de periodo
              </div>
            </div>

            {/* Card 3: Brecha Siguiente Nivel */}
            <div style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '16px',
              padding: '18px 20px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.04), 0 6px 16px -4px rgba(0,0,0,0.03)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Brecha Siguiente Nivel
                </span>
                <div style={{ width: '32px', height: '32px', borderRadius: '10px', background: '#fef3c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <IconAward size={16} color="#d97706" />
                </div>
              </div>
              <div style={{ fontSize: '24px', fontWeight: 900, color: '#d97706', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
                {formatMoney(totalGapNeeded)}
              </div>
              <div style={{ fontSize: '11px', color: '#64748b' }}>
                Faltante global para subir tier
              </div>
            </div>

            {/* Card 4: Días del Periodo */}
            <div style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '16px',
              padding: '18px 20px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.04), 0 6px 16px -4px rgba(0,0,0,0.03)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Días de Periodo
                </span>
                <div style={{ width: '32px', height: '32px', borderRadius: '10px', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <IconCalendar size={16} color="#475569" />
                </div>
              </div>
              <div style={{ fontSize: '24px', fontWeight: 900, color: '#0f172a', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
                Día {periodInfo.elapsedDays} <span style={{ fontSize: '15px', color: '#94a3b8', fontWeight: 600 }}>/ {periodInfo.totalDays}</span>
              </div>
              <div style={{ fontSize: '11px', color: '#f59e0b', fontWeight: 700 }}>
                {periodInfo.remainingDays} días restantes
              </div>
            </div>

            {/* Card 5: Estado de Metas */}
            <div style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '16px',
              padding: '18px 20px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.04), 0 6px 16px -4px rgba(0,0,0,0.03)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Cumplimiento Metas
                </span>
                <div style={{ width: '32px', height: '32px', borderRadius: '10px', background: '#ede9fe', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <IconCheckCircle size={16} color="#7c3aed" />
                </div>
              </div>
              <div style={{ fontSize: '22px', fontWeight: 900, color: '#0f172a', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
                {usersComplete} logradas
              </div>
              <div style={{ fontSize: '11px', color: '#64748b' }}>
                {usersOnTrack} en camino · {usersNeedBoost} requieren impulso
              </div>
            </div>
          </div>

          {/* Toolbar de 2 filas con diseño ejecutivo y soporte responsivo móvil */}
          <MobileCollapsibleFilters
            title="Filtros"
            summary={`${fromDate || '—'} → ${toDate || '—'} · ${projectionMode}`}
            activeCount={userFilter.size + statusFilter.size + (projectionMode !== 'consolidado' ? 1 : 0)}
          >
          <div className="reports-toolbar reports-toolbar--proyeccion">
            {/* Fila 1: Presets rápidos (izquierda) + Conmutador de Modo Segmentado y Fechas inline (derecha) */}
            <div className="proyeccion-row-1">
              {/* Presets */}
              <div className="proyeccion-presets-group">
                <button
                  type="button"
                  className="preset-btn proyeccion-preset-btn"
                  onClick={() => setPreset('thisMonth')}
                >
                  Este Mes
                </button>
                <button
                  type="button"
                  className="preset-btn proyeccion-preset-btn"
                  onClick={() => setPreset('lastMonth')}
                >
                  Mes Anterior
                </button>
                <button
                  type="button"
                  className="preset-btn proyeccion-preset-btn"
                  onClick={() => setPreset('last3Months')}
                >
                  Últimos 3M
                </button>
                <button
                  type="button"
                  className="preset-btn proyeccion-preset-btn"
                  onClick={() => setPreset('year')}
                >
                  Año
                </button>
              </div>

              {/* Conmutador Segmentado de Proyección + Fechas */}
              <div className="proyeccion-modes-dates-wrap">
                <div className="proyeccion-segmented-container">
                  <button
                    type="button"
                    className={`proyeccion-segmented-btn proyeccion-segmented-btn--consolidado ${projectionMode === 'consolidado' ? 'active' : ''}`}
                    onClick={() => setProjectionMode('consolidado')}
                    title="Ver proyección consolidada (Eventos + Habitaciones)"
                  >
                    <IconLayers size={14} color={projectionMode === 'consolidado' ? '#ffffff' : '#2563eb'} />
                    <span>Consolidado</span>
                  </button>
                  <button
                    type="button"
                    className={`proyeccion-segmented-btn proyeccion-segmented-btn--eventos ${projectionMode === 'eventos' ? 'active' : ''}`}
                    onClick={() => setProjectionMode('eventos')}
                    title="Ver proyección únicamente de Eventos"
                  >
                    <IconEventSparkles size={14} color={projectionMode === 'eventos' ? '#ffffff' : '#7c3aed'} />
                    <span><span className="proyeccion-desktop-prefix">Solo </span>Eventos</span>
                  </button>
                  <button
                    type="button"
                    className={`proyeccion-segmented-btn proyeccion-segmented-btn--habitaciones ${projectionMode === 'habitaciones' ? 'active' : ''}`}
                    onClick={() => setProjectionMode('habitaciones')}
                    title="Ver proyección únicamente de Habitaciones"
                  >
                    <IconBed size={14} color={projectionMode === 'habitaciones' ? '#ffffff' : '#059669'} />
                    <span><span className="proyeccion-desktop-prefix">Solo </span>Habitaciones</span>
                  </button>
                </div>

                <div className="proyeccion-desktop-divider" />

                <div className="proyeccion-dates-row">
                  <div className="proyeccion-date-field">
                    <span className="proyeccion-field-label">Desde</span>
                    <input
                      type="date"
                      value={fromDate}
                      onChange={e => setFromDate(e.target.value)}
                      className="proyeccion-date-input"
                    />
                  </div>
                  <div className="proyeccion-date-field">
                    <span className="proyeccion-field-label">Hasta</span>
                    <input
                      type="date"
                      value={toDate}
                      onChange={e => setToDate(e.target.value)}
                      className="proyeccion-date-input"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Fila 2: Filtros Vendedor + Estado (izquierda) y Botones de Exportar (derecha) */}
            <div className="proyeccion-row-2">
              <div className="proyeccion-filters-group">
                {/* Filtro por vendedor */}
                <div className="proyeccion-filter-item">
                  <span className="proyeccion-field-label">VENDEDOR:</span>
                  <MultiSelect
                    selected={userFilter}
                    onChange={setUserFilter}
                    options={sellerUsers.map(u => ({ value: String(u.id), label: u.fullName || u.name || String(u.id) }))}
                    placeholder="Vendedor"
                    emptyLabel="Todos"
                    searchable
                    hideLabel
                    minWidth={200}
                    width={220}
                    className="proyeccion-multiselect"
                    triggerStyle={{ height: '38px', minHeight: '38px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                  />
                </div>

                {/* Filtro por estado */}
                <div className="proyeccion-filter-item">
                  <span className="proyeccion-field-label">ESTADO:</span>
                  <MultiSelect
                    selected={statusFilter}
                    onChange={setStatusFilter}
                    options={ALL_STATUSES.map(s => ({ value: s, label: s, color: STATUS_COLORS[s]?.border || '#64748b' }))}
                    placeholder="Estado"
                    emptyLabel="Todos los estados"
                    hideLabel
                    minWidth={220}
                    width={240}
                    className="proyeccion-multiselect"
                    triggerStyle={{ height: '38px', minHeight: '38px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                  />
                </div>
              </div>

              {/* Botones de Exportar alineados a la derecha */}
              <div className="proyeccion-export-group">
                <button
                  type="button"
                  className="proyeccion-btn-pdf"
                  onClick={handleExportPDF}
                  disabled={pdfLoading}
                  style={{ opacity: pdfLoading ? 0.7 : 1 }}
                >
                  <IconDownload size={14} color="#ffffff" />
                  <span>{pdfLoading ? 'Generando...' : 'Exportar PDF'}</span>
                </button>
                <button
                  type="button"
                  className="proyeccion-btn-csv"
                  onClick={handleExportExcel}
                >
                  <IconDownload size={14} color="#ffffff" />
                  <span>Exportar CSV</span>
                </button>
              </div>
            </div>
          </div>
          </MobileCollapsibleFilters>
        </section>

        {/* --- Charts por equipo --- */}
        {teamProjections.length === 0 ? (
          <section className="reports-hero-panel" style={{ padding: 60, textAlign: "center" }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
              <IconUsers size={40} color="#94a3b8" />
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#64748b" }}>
              No hay equipos con vendedores configurados en este período
            </div>
          </section>
        ) : (
          teamProjections.map((tp, i) => (
            <TeamChartSection key={tp.id} tp={tp} index={i} />
          ))
        )}

        {/* ── Bar Chart: Potencial de cierre (venta confirmada vs pendiente) ── */}
        <section className="reports-hero-panel" style={{ gap: '12px', ...sectionStyle(300) }}>
          <div className="reports-section-intro">
            <div>
              <span className="reports-eyebrow">Oportunidad de cierre</span>
              <h3 className="reports-section-title">Venta confirmada vs Potencial a cerrar (por mes)</h3>
              <p className="reports-section-text">
                Cuánto dinero está confirmado y cuánto hay en pendiente (Pre reserva · 1er Cotización · Seguimiento · Lista de Espera).
                Si cierras todo el potencial, este es el crecimiento sobre la venta actual.
              </p>
            </div>
            {/* Legend */}
            <div style={{ display: 'flex', gap: '14px', fontSize: '10px', fontWeight: 700, color: '#64748b', alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="reports-swipe-hint">Desliza ↔</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: '#10b981', display: 'inline-block' }} /> Venta confirmada
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: '#8b5cf6', display: 'inline-block' }} /> Potencial a cerrar
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#7c3aed' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: '#ede9fe', border: '1px solid #8b5cf6', display: 'inline-block' }} /> % Cobertura
              </span>
            </div>
          </div>

          {/* KPI strip */}
          <div style={{
            display: 'flex', gap: '12px', padding: '14px 20px',
            background: 'linear-gradient(135deg, #f5f3ff, #ede9fe)',
            borderRadius: '12px', flexWrap: 'wrap', alignItems: 'center',
            border: '1px solid #c4b5fd',
          }}>
            <div style={{ display: 'flex', gap: '24px', alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
              <div>
                <div style={{ fontSize: '9px', fontWeight: 700, color: '#6b21a8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Venta confirmada
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#10b981' }}>
                  {formatMoney(effectivePotentialData.totalActual)}
                </div>
                <div style={{ fontSize: '9px', color: '#64748b' }}>
                  {effectivePotentialData.monthCounts.actual} evento(s) Confirmado(s)
                </div>
              </div>
              <div>
                <div style={{ fontSize: '9px', fontWeight: 700, color: '#6b21a8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Potencial a cerrar
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#8b5cf6' }}>
                  {formatMoney(effectivePotentialData.totalPotential)}
                </div>
                <div style={{ fontSize: '9px', color: '#64748b' }}>
                  {effectivePotentialData.monthCounts.potential} evento(s) en pendiente
                </div>
              </div>
              <div>
                <div style={{ fontSize: '9px', fontWeight: 700, color: '#6b21a8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Cobertura (pendiente)
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#7c3aed' }}>
                  {effectivePotentialData.coveragePct.toFixed(1)}%
                </div>
                <div style={{ fontSize: '9px', color: '#64748b' }}>
                  del total del rango
                </div>
              </div>
              <div>
                <div style={{ fontSize: '9px', fontWeight: 700, color: '#6b21a8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Crecimiento si cierras todo
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#db2777' }}>
                  {effectivePotentialData.crecimientoPct > 0 ? `+${effectivePotentialData.crecimientoPct.toFixed(0)}%` : '—'}
                </div>
                <div style={{ fontSize: '9px', color: '#64748b' }}>
                  sobre venta actual
                </div>
              </div>
            </div>
          </div>

          {/* ── Chart container ── */}
          {(() => {
            const maxMonthTotal = effectivePotentialData.months.reduce((m, x) => Math.max(m, x.total), 0);
            const chartMax = maxMonthTotal > 0 ? maxMonthTotal * 1.1 : 1;
            return (
              <div className="reports-chart-scroll-wrap" style={{
                background: '#ffffff', borderRadius: '14px', padding: '24px 20px 20px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.06), 0 4px 12px rgba(0,0,0,0.04)',
                border: '1px solid #f1f5f9',
                overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%', maxWidth: '100%',
              }}>
                <div style={{ display: 'flex', alignItems: 'stretch', gap: '8px', minHeight: '320px', minWidth: '480px' }}>
                  {/* Y-axis (en Q) */}
                  <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: '80px', flexShrink: 0, paddingBottom: '28px' }}>
                    {[100, 80, 60, 40, 20, 0].map(pct => (
                      <span key={pct} style={{ fontSize: '9px', fontWeight: 700, color: '#94a3b8', textAlign: 'right', lineHeight: '12px' }}>
                        {formatMoney(chartMax * pct / 100)}
                      </span>
                    ))}
                  </div>

                  {/* Bars area: 2 barras por mes (Confirmado verde + Potencial púrpura) */}
                  <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end', gap: '14px', position: 'relative', minHeight: '280px' }}>
                    {/* Grid lines */}
                    {[20, 40, 60, 80].map(pct => (
                      <div key={pct} style={{
                        position: 'absolute', left: 0, right: 0, bottom: `${pct}%`,
                        height: '1px', background: '#f1f5f9', pointerEvents: 'none',
                        borderTop: '1px dashed #e2e8f0',
                      }} />
                    ))}

                    {effectivePotentialData.months.length === 0 ? (
                      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: 700, color: '#94a3b8' }}>
                        Sin meses en el rango
                      </div>
                    ) : effectivePotentialData.months.every(m => m.total === 0) ? (
                      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '8px', color: '#94a3b8' }}>
                        <span style={{ fontSize: '32px' }}>📭</span>
                        <span style={{ fontSize: '13px', fontWeight: 700 }}>No hay eventos con venta asociada en este período</span>
                      </div>
                    ) : (
                      effectivePotentialData.months.map((m) => {
                        const actualPct = chartMax > 0 ? (m.actual / chartMax) * 100 : 0;
                        const potentialPct = chartMax > 0 ? (m.potential / chartMax) * 100 : 0;
                        const isCurrentMonth = m.key === currentMonthKey;
                        return (
                          <div key={m.key} style={{
                            flex: '1 1 0', minWidth: '40px', maxWidth: '80px', height: '100%',
                            display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
                            position: 'relative', gap: '3px',
                          }}>
                            {/* Barra de potencial (atrás, púrpura) */}
                            <div style={{
                              flex: 1, height: `${Math.max(potentialPct > 0 ? 2 : 0, potentialPct)}%`,
                              background: m.potential > 0
                                ? 'linear-gradient(180deg, #a78bfa, #8b5cf6)'
                                : 'transparent',
                              borderRadius: '4px 4px 0 0',
                              transition: 'height 0.4s ease',
                              minHeight: m.potential > 0 ? '2px' : 0,
                            }} title={`Potencial: ${formatMoney(m.potential)}`} />
                            {/* Barra de venta actual (frente, verde) */}
                            <div style={{
                              flex: 1, height: `${Math.max(actualPct > 0 ? 2 : 0, actualPct)}%`,
                              background: m.actual > 0
                                ? 'linear-gradient(180deg, #34d399, #10b981)'
                                : 'transparent',
                              borderRadius: '4px 4px 0 0',
                              transition: 'height 0.4s ease',
                              minHeight: m.actual > 0 ? '2px' : 0,
                            }} title={`Confirmado: ${formatMoney(m.actual)}`} />
                            {/* Etiqueta del mes */}
                            <div style={{
                              position: 'absolute', bottom: '-18px', left: 0, right: 0,
                              fontSize: isCurrentMonth ? '10px' : '9px',
                              fontWeight: isCurrentMonth ? 900 : 600,
                              color: isCurrentMonth ? '#7c3aed' : '#94a3b8',
                              textAlign: 'center', lineHeight: 1.1, whiteSpace: 'nowrap',
                            }}>
                              {m.monthShort}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* X-axis labels */}
                <div style={{ display: 'flex', marginTop: '28px', fontSize: '9px', fontWeight: 700, color: '#94a3b8', paddingLeft: '88px' }}>
                  {effectivePotentialData.months.length > 0 && (
                    <span>{effectivePotentialData.months[0].monthName} {effectivePotentialData.months[0].year}</span>
                  )}
                  {effectivePotentialData.months.length > 6 && (
                    <span style={{ marginLeft: 'auto' }}>
                      {effectivePotentialData.months[effectivePotentialData.months.length - 1].monthName} {effectivePotentialData.months[effectivePotentialData.months.length - 1].year}
                    </span>
                  )}
                </div>
              </div>
            );
          })()}

          {/* ── Tabla resumen por mes ── */}
          <div className="reports-table-wrap" style={{ maxHeight: '340px', overflowY: 'auto', overflowX: 'auto' }}>
            <table className="reports-table" style={{ minWidth: '600px' }}>
              <thead>
                <tr>
                  <th>Mes</th>
                  <th style={{ textAlign: 'right' }}>Venta confirmada</th>
                  <th style={{ textAlign: 'right' }}>Potencial a cerrar</th>
                  <th style={{ textAlign: 'right' }}>Total posible</th>
                  <th style={{ textAlign: 'center' }}>% Cobertura</th>
                </tr>
              </thead>
              <tbody>
                {effectivePotentialData.months.length === 0 ? (
                  <tr><td colSpan="5" style={{ textAlign: 'center', padding: '16px', color: '#94a3b8' }}>Sin datos</td></tr>
                ) : effectivePotentialData.months.map(m => {
                  const isCurrentMonth = m.key === currentMonthKey;
                  return (
                    <tr key={m.key} style={{ background: isCurrentMonth ? '#f5f3ff' : 'transparent' }}>
                      <td style={{ fontWeight: 700 }}>{m.monthName} {m.year}</td>
                      <td style={{ textAlign: 'right', color: '#10b981', fontWeight: 800 }}>{formatMoney(m.actual)}</td>
                      <td style={{ textAlign: 'right', color: '#8b5cf6', fontWeight: 800 }}>{formatMoney(m.potential)}</td>
                      <td style={{ textAlign: 'right', color: '#0f172a', fontWeight: 900 }}>{formatMoney(m.total)}</td>
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                          <div style={{
                            width: '60px', height: '6px', borderRadius: '999px',
                            background: '#f1f5f9', overflow: 'hidden',
                          }}>
                            <div style={{
                              width: `${Math.min(100, m.ratio)}%`, height: '100%',
                              background: 'linear-gradient(90deg, #10b981, #34d399)',
                              borderRadius: '999px',
                            }} />
                          </div>
                          <span style={{ fontSize: '11px', fontWeight: 800, color: '#7c3aed' }}>
                            {m.total > 0 ? `${m.ratio.toFixed(0)}% conf.` : '—'}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {/* Fila total */}
                {effectivePotentialData.months.length > 0 && (
                  <tr style={{ background: '#f5f3ff', fontWeight: 900 }}>
                    <td style={{ fontWeight: 900, color: '#6b21a8' }}>TOTAL</td>
                    <td style={{ textAlign: 'right', color: '#10b981' }}>{formatMoney(effectivePotentialData.totalActual)}</td>
                    <td style={{ textAlign: 'right', color: '#8b5cf6' }}>{formatMoney(effectivePotentialData.totalPotential)}</td>
                    <td style={{ textAlign: 'right', color: '#0f172a' }}>{formatMoney(effectivePotentialData.totalActual + effectivePotentialData.totalPotential)}</td>
                    <td style={{ textAlign: 'center', color: '#7c3aed' }}>
                      {effectivePotentialData.totalActual + effectivePotentialData.totalPotential > 0
                        ? `${((effectivePotentialData.totalActual / (effectivePotentialData.totalActual + effectivePotentialData.totalPotential)) * 100).toFixed(0)}% conf.`
                        : '—'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* ── Detail table ── */}
        <section className="reports-hero-panel" style={{ gap: '8px', ...sectionStyle(350) }}>
          <div className="reports-section-intro">
            <div>
              <span className="reports-eyebrow">Tabla de proyección</span>
              <h3 className="reports-section-title">Desglose por vendedor</h3>
            </div>
          </div>

          <div className="reports-table-wrap reports-desktop-table-wrap" style={{ maxHeight: '600px', overflowY: 'auto', overflowX: 'auto' }}>
            <table className="reports-table" style={{ minWidth: '1100px' }}>
              <thead>
                <tr>
                  <th>Vendedor</th>
                  <th>Ventas actuales</th>
                  <th>Eventos</th>
                  <th>Prom. x evento</th>
                  <th>Tier actual</th>
                  <th>Siguiente meta</th>
                  <th>Necesita vender</th>
                  <th>Diario necesario</th>
                  <th>Prom. diario</th>
                  <th>Proyectado</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {userRows.filter(r => r.hasTiers).length === 0 ? (
                  <tr>
                    <td colSpan={11} style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                      No hay vendedores con niveles de meta configurados.
                    </td>
                  </tr>
                ) : (
                  userRows.filter(r => r.hasTiers).map(r => {
                    const gapColor = getGapColor(r.gapStatus);
                    const gapLabel = getGapLabel(r.gapStatus);
                    const hasGap = r.neededForNext > 0;

                    return (
                      <tr key={r.userId} style={{
                        background: r.gapStatus === 'complete' ? '#f0fdf4' :
                                     r.gapStatus === 'needs_boost' ? '#fffbeb' : 'transparent',
                      }}>
                        <td style={{ fontWeight: 700 }}>{r.name}</td>
                        <td style={{ fontWeight: 700, color: '#059669' }}>{formatMoney(r.currentSales)}</td>
                        <td style={{ fontWeight: 600 }}>{r.eventCount}</td>
                        <td style={{ fontWeight: 600, color: '#64748b' }}>{r.eventAvg > 0 ? formatMoney(r.eventAvg) : '—'}</td>
                        <td>
                          {r.reachedTier ? (
                            <span style={{
                              display: 'inline-block', padding: '2px 8px', borderRadius: '999px',
                              fontSize: '10px', fontWeight: 700,
                              background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d',
                            }}>
                              {r.reachedTier.name}
                            </span>
                          ) : (
                            <span style={{ color: '#94a3b8', fontStyle: 'italic', fontSize: '10px' }}>Sin meta</span>
                          )}
                        </td>
                        <td>
                          {r.nextTier ? (
                            <span style={{ fontWeight: 700, color: '#0f172a' }}>
                              {r.nextTier.name} <span style={{ fontWeight: 600, color: '#64748b' }}>(Q {r.nextTier.amount.toLocaleString()})</span>
                            </span>
                          ) : r.reachedTier ? (
                            <span style={{ color: '#10b981', fontWeight: 700, fontSize: '11px' }}>Meta máxima alcanzada</span>
                          ) : (
                            <span style={{ color: '#94a3b8', fontStyle: 'italic', fontSize: '10px' }}>—</span>
                          )}
                        </td>
                        <td>
                          {hasGap ? (
                            <span style={{ fontWeight: 700, color: '#f59e0b' }}>{formatMoney(r.neededForNext)}</span>
                          ) : (
                            <span style={{ color: '#10b981', fontWeight: 700, fontSize: '11px' }}>Completado</span>
                          )}
                        </td>
                        <td style={{ fontWeight: 700, color: '#f59e0b' }}>
                          {r.dailyNeeded > 0 ? formatMoney(r.dailyNeeded) : '—'}
                        </td>
                        <td style={{ fontWeight: 700, color: '#3b82f6' }}>
                          {r.dailyAvg > 0 ? formatMoney(r.dailyAvg) : '—'}
                        </td>
                        <td style={{ fontWeight: 700, color: '#2563eb' }}>{formatMoney(r.projectedTotal)}</td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', alignItems: 'center' }}>
                            {/* Progress bar */}
                            <div style={{
                              width: '60px', height: '6px', borderRadius: '999px',
                              background: '#e2e8f0', overflow: 'hidden',
                            }}>
                              <div style={{
                                width: `${Math.round(Math.min(100, r.pctToNext))}%`, height: '100%',
                                borderRadius: '999px',
                                background: r.gapStatus === 'complete' ? '#10b981' : r.gapStatus === 'on_track' ? '#3b82f6' : '#f59e0b',
                                transition: 'width 0.5s ease',
                              }} />
                            </div>
                            <span style={{
                              fontSize: '9px', fontWeight: 700, color: gapColor,
                              whiteSpace: 'nowrap',
                            }}>
                              {gapLabel}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {userRows.filter(r => r.hasTiers).length > 0 && (
                <tfoot>
                  <tr style={{ background: '#f8fafc', borderTop: '2px solid #e2e8f0' }}>
                    <td style={{ fontWeight: 800 }}>Total</td>
                    <td style={{ fontWeight: 800, color: '#059669' }}>{formatMoney(totalCurrentSales)}</td>
                    <td></td>
                    <td></td>
                    <td></td>
                    <td></td>
                    <td style={{ fontWeight: 800, color: '#f59e0b' }}>{formatMoney(totalGapNeeded)}</td>
                    <td></td>
                    <td></td>
                    <td style={{ fontWeight: 800, color: '#2563eb' }}>{formatMoney(totalProjected)}</td>
                    <td></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {/* Vista Tarjetas Ejecutivas en Móvil */}
          <div className="reports-mobile-cards reports-mobile-cards--flush">
            {userRows.filter(r => r.hasTiers).length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px', color: '#94a3b8', fontSize: '13px' }}>
                No hay vendedores con niveles de meta configurados.
              </div>
            ) : (
              userRows.filter(r => r.hasTiers).map((r) => {
                const gapColor = getGapColor(r.gapStatus);
                const gapLabel = getGapLabel(r.gapStatus);
                const hasGap = r.neededForNext > 0;
                return (
                  <div key={`mob-${r.userId}`} className="reports-mobile-card">
                    <div className="reports-mobile-card__top">
                      <div className="reports-mobile-card__badges">
                        <span className={`reports-mobile-card__pill ${r.reachedTier ? 'is-amber' : ''}`}>
                          {r.reachedTier ? r.reachedTier.name : 'Sin meta'}
                        </span>
                        <span className="reports-mobile-card__pill" style={{ color: gapColor, borderColor: gapColor }}>
                          {gapLabel}
                        </span>
                      </div>
                      <span className="reports-mobile-card__amount">{formatMoney(r.currentSales)}</span>
                    </div>

                    <div className="reports-mobile-card__title">{r.name}</div>

                    <div className="reports-mobile-card__meta-grid">
                      <div className="reports-mobile-card__meta-item">
                        <span className="reports-mobile-card__meta-label">Proyectado</span>
                        <span className="reports-mobile-card__meta-val" style={{ color: '#2563eb' }}>{formatMoney(r.projectedTotal)}</span>
                      </div>
                      <div className="reports-mobile-card__meta-item">
                        <span className="reports-mobile-card__meta-label">Siguiente Meta</span>
                        <span className="reports-mobile-card__meta-val">
                          {r.nextTier ? `${r.nextTier.name} (Q ${r.nextTier.amount.toLocaleString()})` : 'Máxima alcanzada'}
                        </span>
                      </div>
                      <div className="reports-mobile-card__meta-item">
                        <span className="reports-mobile-card__meta-label">Necesita Vender</span>
                        <span className="reports-mobile-card__meta-val" style={{ color: hasGap ? '#d97706' : '#059669' }}>
                          {hasGap ? formatMoney(r.neededForNext) : 'Completado'}
                        </span>
                      </div>
                      <div className="reports-mobile-card__meta-item">
                        <span className="reports-mobile-card__meta-label">Diario Necesario</span>
                        <span className="reports-mobile-card__meta-val">{r.dailyNeeded > 0 ? formatMoney(r.dailyNeeded) : '—'}</span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Users without tiers section */}
          {userRows.filter(r => !r.hasTiers).length > 0 && (
            <details style={{ marginTop: '12px', cursor: 'pointer' }}>
              <summary style={{
                fontSize: '12px', fontWeight: 700, color: '#64748b',
                padding: '8px 12px', background: '#f8fafc', borderRadius: '8px',
              }}>
                Vendedores sin metas configuradas ({userRows.filter(r => !r.hasTiers).length})
              </summary>
              <div style={{ padding: '8px 12px' }}>
                <table className="reports-table" style={{ minWidth: '600px' }}>
                  <thead>
                    <tr>
                      <th>Vendedor</th>
                      <th>Ventas</th>
                      <th>Eventos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {userRows.filter(r => !r.hasTiers).map(r => (
                      <tr key={r.userId} style={{ color: '#94a3b8' }}>
                        <td style={{ fontWeight: 600 }}>{r.name}</td>
                        <td>{r.currentSales > 0 ? formatMoney(r.currentSales) : '—'}</td>
                        <td>{r.eventCount || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </section>
      </div>
    </div>
  );
}


// ── Componente: Chart de proyección para un equipo ──
function TeamChartSection({ tp, index = 0 }) {
  const { userRows, allTiers, maxBarAmount, theme, name, members } = tp;
  const [hoveredBar, setHoveredBar] = useState(null);
  const [hoveredBarPos, setHoveredBarPos] = useState(null);
  const [animationPhase, setAnimationPhase] = useState('complete');
  const [visibleBars, setVisibleBars] = useState(9999);
  const animationKeyRef = useRef(0);
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (userRows.length > 0) {
      if (isFirstRender.current) {
        isFirstRender.current = false;
        setAnimationPhase('complete');
        setVisibleBars(userRows.length);
        return;
      }
      animationKeyRef.current += 1;
      const currentKey = animationKeyRef.current;
      setAnimationPhase('initial');
      setVisibleBars(0);
      let interval;
      const timer = setTimeout(() => {
        if (currentKey !== animationKeyRef.current) return;
        setAnimationPhase('animating');
        let i = 0;
        interval = setInterval(() => {
          i++;
          if (currentKey !== animationKeyRef.current) { clearInterval(interval); return; }
          setVisibleBars(i);
          if (i >= userRows.length) {
            clearInterval(interval);
            setAnimationPhase('complete');
          }
        }, 25);
      }, 100);
      return () => {
        clearTimeout(timer);
        if (interval) clearInterval(interval);
      };
    }
  }, [userRows]);

  const sectionStyle = (delay) => ({
    opacity: animationPhase === 'initial' ? 0 : 1,
    transform: animationPhase === 'initial' ? 'translateY(20px)' : 'translateY(0)',
    transition: `opacity 0.5s ease ${delay}ms, transform 0.5s ease ${delay}ms`,
  });

  const hoveredRow = (hoveredBar !== null && userRows[hoveredBar]) ? userRows[hoveredBar] : null;
  const teamSales = userRows.reduce((s, r) => s + r.currentSales, 0);
  const teamPotential = userRows.reduce((s, r) => s + r.potential, 0);
  const teamGap = userRows.reduce((s, r) => s + r.neededForNext, 0);
  const teamComplete = userRows.filter(r => r.hasTiers && r.gapStatus === 'complete').length;
  const teamOnTrack = userRows.filter(r => r.hasTiers && r.gapStatus === 'on_track').length;
  const teamNeedBoost = userRows.filter(r => r.hasTiers && r.gapStatus === 'needs_boost').length;
  const teamWithTiers = userRows.filter(r => r.hasTiers).length;

  return (
    <section
      className="reports-hero-panel"
      style={{ gap: '12px', borderTop: `4px solid ${theme.color}`, ...sectionStyle(200) }}
    >
      <div style={{
        background: `linear-gradient(135deg, ${theme.bg}, #ffffff)`,
        borderRadius: '12px', padding: '14px 20px',
        display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap',
      }}>
        <div style={{
          width: '44px', height: '44px', background: theme.color, borderRadius: '12px',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: `0 4px 10px ${theme.color}40`,
        }}>
          {typeof theme.icon === 'string' ? <TeamIcon name={theme.icon} size={22} color="#ffffff" /> : theme.icon}
        </div>
        <div style={{ flex: 1, minWidth: '200px' }}>
          <div style={{ fontSize: '9px', fontWeight: 800, color: theme.textColor, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Equipo
          </div>
          <h3 className="reports-section-title" style={{ margin: 0, color: theme.textColor }}>
            {name}
          </h3>
          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
            {members.length} miembro{members.length !== 1 ? 's' : ''} · {teamWithTiers} con metas configuradas · {allTiers.length} niveles de meta
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ textAlign: 'center', minWidth: '90px' }}>
            <div style={{ fontSize: '9px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Ventas</div>
            <div style={{ fontSize: '15px', fontWeight: 900, color: '#10b981' }}>{formatMoney(teamSales)}</div>
          </div>
          <div style={{ textAlign: 'center', minWidth: '90px' }}>
            <div style={{ fontSize: '9px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Pendiente</div>
            <div style={{ fontSize: '15px', fontWeight: 900, color: '#8b5cf6' }}>{formatMoney(teamPotential)}</div>
          </div>
          <div style={{ textAlign: 'center', minWidth: '90px' }}>
            <div style={{ fontSize: '9px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }} title="Monto que falta para alcanzar la siguiente meta del equipo">Faltante sgte. meta</div>
            <div style={{ fontSize: '15px', fontWeight: 900, color: '#f59e0b' }}>{formatMoney(teamGap)}</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          {teamComplete > 0 && <span style={{ fontSize: '9px', fontWeight: 700, padding: '3px 8px', borderRadius: '999px', background: '#d1fae5', color: '#065f46' }}>✓ {teamComplete} alcanzada{teamComplete !== 1 ? 's' : ''}</span>}
          {teamOnTrack > 0 && <span style={{ fontSize: '9px', fontWeight: 700, padding: '3px 8px', borderRadius: '999px', background: '#dbeafe', color: '#1e40af' }}>{teamOnTrack} en camino</span>}
          {teamNeedBoost > 0 && <span style={{ fontSize: '9px', fontWeight: 700, padding: '3px 8px', borderRadius: '999px', background: '#fef3c7', color: '#92400e' }}>{teamNeedBoost} por impulsar</span>}
        </div>
      </div>

      <div className="reports-chart-scroll-wrap" style={{
        background: '#ffffff', borderRadius: '14px', padding: '24px 20px 20px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.06), 0 4px 12px rgba(0,0,0,0.04)',
        border: '1px solid #f1f5f9',
        overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%', maxWidth: '100%',
      }}>
        <div style={{ display: 'flex', alignItems: 'stretch', gap: '8px', minHeight: '320px', minWidth: '480px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: '80px', flexShrink: 0, paddingBottom: '28px' }}>
            {[100, 80, 60, 40, 20, 0].map(pct => (
              <span key={pct} style={{ fontSize: '9px', fontWeight: 700, color: '#94a3b8', textAlign: 'right', lineHeight: '12px' }}>
                {formatMoney(maxBarAmount * pct / 100)}
              </span>
            ))}
          </div>
          <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end', gap: '8px', position: 'relative', minHeight: '280px' }}>
            {[20, 40, 60, 80].map(pct => (
              <div key={pct} style={{
                position: 'absolute', left: 0, right: 0, bottom: `${pct}%`,
                height: '1px', background: '#f1f5f9', pointerEvents: 'none',
                borderTop: '1px dashed #e2e8f0',
              }} />
            ))}
            {allTiers.map((tier, tIdx) => {
              const tierPct = maxBarAmount > 0 ? (tier.amount / maxBarAmount) * 100 : 0;
              if (tierPct <= 0 || tierPct >= 100) return null;
              return (
                <div key={`tier_${tier.name}_${tier.amount}`} style={{
                  position: 'absolute', left: 0, right: 0, bottom: `${tierPct}%`,
                  height: '1.5px',
                  background: tIdx === allTiers.length - 1 ? theme.color : theme.color + '99',
                  borderTop: tIdx === allTiers.length - 1 ? `1.5px solid ${theme.color}` : `1.5px dashed ${theme.color}`,
                  pointerEvents: 'none', zIndex: 1,
                  boxShadow: `0 0 4px ${theme.color}40`,
                }}>
                  <span style={{
                    position: 'absolute', right: '6px', top: '-10px',
                    fontSize: '8px', fontWeight: 800, color: theme.textColor,
                    background: '#fff', padding: '2px 7px', borderRadius: '6px',
                    border: `1px solid ${theme.color}`, whiteSpace: 'nowrap',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                  }}>
                    {tier.name} · {formatMoney(tier.amount)}
                  </span>
                </div>
              );
            })}
            {userRows.filter(r => r.hasTiers).length === 0 ? (
              <div style={{
                position: 'absolute', inset: 0, display: 'flex',
                alignItems: 'center', justifyContent: 'center',
                fontSize: '13px', fontWeight: 700, color: '#94a3b8',
                flexDirection: 'column', gap: '8px',
              }}>
                <span style={{ fontSize: '32px' }}>📭</span>
                <span>Este equipo no tiene vendedores con metas configuradas</span>
              </div>
            ) : (
              userRows.filter(r => r.hasTiers).map((r, i) => {
                const isHovered = hoveredBar === i;
                const salesPct = maxBarAmount > 0 ? (r.currentSales / maxBarAmount) * 100 : 0;
                const gapPct = maxBarAmount > 0 && r.neededForNext > 0 ? (r.neededForNext / maxBarAmount) * 100 : 0;
                const potentialPct = maxBarAmount > 0 ? (r.potential / maxBarAmount) * 100 : 0;
                const hasSales = r.currentSales > 0;
                const hasPotential = r.potential > 0;
                const isComplete = r.gapStatus === 'complete';
                return (
                  <div
                    key={r.userId}
                    style={{
                      flex: '1 1 0', minWidth: '90px', maxWidth: '150px', height: '100%',
                      display: 'flex', flexDirection: 'column', justifyContent: 'flex-end',
                      alignItems: 'center', position: 'relative', cursor: 'pointer', gap: '1px',
                    }}
                    onMouseEnter={(e) => {
                      setHoveredBar(i);
                      const rect = e.currentTarget.getBoundingClientRect();
                      setHoveredBarPos({ x: rect.left + rect.width / 2, y: rect.top });
                    }}
                    onMouseLeave={() => { setHoveredBar(null); setHoveredBarPos(null); }}
                  >
                    <div style={{
                      position: 'absolute', bottom: 0, left: 0, right: 0, height: '100%',
                      display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: '3px',
                    }}>
                      {r.neededForNext > 0 && (
                        <div title={`Gap: ${formatMoney(r.neededForNext)}`} style={{
                          position: 'relative', flex: 1, maxWidth: '22%',
                          height: `${Math.max(gapPct, 2)}%`,
                          background: isHovered ? 'linear-gradient(180deg, #d97706, #f59e0b)' : 'linear-gradient(180deg, #fbbf24, #fcd34d)',
                          borderRadius: '3px 3px 0 0', border: '1px dashed #d97706',
                          opacity: i < visibleBars ? 0.55 : 0,
                          transition: 'opacity 0.35s ease, height 0.35s ease',
                          boxShadow: isHovered ? '0 0 6px rgba(245,158,11,0.4)' : 'none', minHeight: '3px',
                        }}>
                          <div style={{
                            position: 'absolute', top: '-14px', left: '50%', transform: 'translateX(-50%)',
                            fontSize: '7px', fontWeight: 900, color: '#92400e',
                            background: '#fff', padding: '1px 3px', borderRadius: '3px', border: '1px solid #fcd34d',
                            whiteSpace: 'nowrap',
                          }}>
                            {formatMoney(r.neededForNext)}
                          </div>
                        </div>
                      )}
                      <div title={`Ventas: ${formatMoney(r.currentSales)}`} style={{
                        position: 'relative', flex: 1, maxWidth: '30%',
                        height: `${Math.max(hasSales ? Math.max(4, salesPct) : 2, 0)}%`,
                        background: isHovered ? 'linear-gradient(180deg, #059669, #10b981)' : 'linear-gradient(180deg, #10b981, #34d399)',
                        borderRadius: '3px 3px 0 0',
                        opacity: i < visibleBars ? 1 : (animationPhase === 'initial' ? 0 : 1),
                        transition: 'opacity 0.35s ease, height 0.35s ease',
                        boxShadow: isHovered && hasSales ? '0 0 8px rgba(16,185,129,0.4)' : 'none',
                        minHeight: hasSales ? '4px' : '2px',
                        outline: isComplete ? '1.5px solid #059669' : 'none',
                        outlineOffset: isComplete ? '-1px' : 0,
                      }}>
                        {isComplete ? (
                          <div style={{ position: 'absolute', top: '-10px', left: '50%', transform: 'translateX(-50%)', display: 'flex' }}>
                            <IconCheckCircle size={12} color="#059669" />
                          </div>
                        ) : hasSales && (
                          <div style={{
                            position: 'absolute', top: '-14px', left: '50%', transform: 'translateX(-50%)',
                            fontSize: '7px', fontWeight: 900, color: '#047857',
                            background: '#fff', padding: '1px 3px', borderRadius: '3px', border: '1px solid #6ee7b7',
                            whiteSpace: 'nowrap',
                          }}>
                            {formatMoney(r.currentSales)}
                          </div>
                        )}
                      </div>
                      {hasPotential && (
                        <div title={`Pendiente: ${formatMoney(r.potential)}`} style={{
                          position: 'relative', flex: 1, maxWidth: '30%',
                          height: `${Math.max(Math.max(4, potentialPct), 2)}%`,
                          background: isHovered ? 'linear-gradient(180deg, #7c3aed, #8b5cf6)' : 'linear-gradient(180deg, #a78bfa, #c4b5fd)',
                          borderRadius: '3px 3px 0 0',
                          opacity: i < visibleBars ? 0.85 : 0,
                          transition: 'opacity 0.35s ease, height 0.35s ease',
                          boxShadow: isHovered ? '0 0 8px rgba(139,92,246,0.4)' : 'none',
                          minHeight: '4px', border: '1px solid #8b5cf6',
                        }}>
                          <div style={{
                            position: 'absolute', top: '-14px', left: '50%', transform: 'translateX(-50%)',
                            fontSize: '7px', fontWeight: 900, color: '#7c3aed',
                            background: '#fff', padding: '1px 3px', borderRadius: '3px', border: '1px solid #c4b5fd',
                            whiteSpace: 'nowrap',
                          }}>
                            {formatMoney(r.potential)}
                          </div>
                        </div>
                      )}
                    </div>
                    {r.nextTier && (
                      <div style={{
                        position: 'absolute', top: '2px', left: '50%', transform: 'translateX(-50%)',
                        fontSize: '8px', fontWeight: 900, color: '#f59e0b',
                        textShadow: '0 1px 2px rgba(0,0,0,0.15)', whiteSpace: 'nowrap',
                      }}>
                        {r.nextTier.name}
                      </div>
                    )}
                    <div style={{
                      fontSize: '9px', fontWeight: 700,
                      color: isHovered ? '#0f172a' : '#64748b',
                      position: 'absolute', bottom: '-20px', left: 0, right: 0,
                      textAlign: 'center', lineHeight: 1.1,
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                      {r.name.split(' ').slice(0, 2).join(' ')}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
        <div style={{ display: 'flex', marginTop: '28px', fontSize: '9px', fontWeight: 700, color: '#94a3b8', paddingLeft: '88px' }}>
          <span>Equipo {name} · {userRows.filter(r => r.hasTiers).length} vendedores</span>
        </div>
      </div>

      {hoveredRow && hoveredBarPos && (
        <div style={{
          position: 'fixed',
          left: `${Math.min(hoveredBarPos.x, window.innerWidth - 300)}px`,
          top: `${Math.max(10, hoveredBarPos.y - 10)}px`,
          transform: 'translate(-50%, -100%)',
          zIndex: 99999, pointerEvents: 'none',
        }}>
          <div style={{
            background: '#0f172a', color: '#fff', padding: '12px 16px',
            borderRadius: '12px', fontSize: '11px', fontWeight: 600,
            boxShadow: '0 12px 32px rgba(0,0,0,0.35)', minWidth: '260px', maxWidth: '340px',
            animation: 'tooltipFadeIn 0.15s ease-out both',
          }}>
            <div style={{ fontSize: '14px', fontWeight: 900, marginBottom: '6px' }}>
              {hoveredRow.name}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 10px', fontSize: '10px' }}>
              <span style={{ color: '#94a3b8' }}>Ventas</span>
              <span style={{ fontWeight: 800, color: '#10b981' }}>{formatMoney(hoveredRow.currentSales)}</span>
              {hoveredRow.potential > 0 && (
                <>
                  <span style={{ color: '#94a3b8' }}>Pendiente</span>
                  <span style={{ fontWeight: 800, color: '#a78bfa' }}>{formatMoney(hoveredRow.potential)}</span>
                  <span style={{ color: '#94a3b8' }}>Si cierra todo</span>
                  <span style={{ fontWeight: 800, color: '#c4b5fd' }}>{formatMoney(hoveredRow.currentSales + hoveredRow.potential)}</span>
                </>
              )}
              {hoveredRow.reachedTier && (
                <>
                  <span style={{ color: '#94a3b8' }}>Tier</span>
                  <span style={{ fontWeight: 700, color: '#f59e0b' }}>{hoveredRow.reachedTier.name} ({hoveredRow.reachedTier.percentage}%)</span>
                </>
              )}
              {hoveredRow.nextTier ? (
                <>
                  <span style={{ color: '#94a3b8' }}>Siguiente</span>
                  <span style={{ fontWeight: 700, color: '#60a5fa' }}>{hoveredRow.nextTier.name} (Q {hoveredRow.nextTier.amount.toLocaleString()})</span>
                  <span style={{ color: '#94a3b8' }}>Falta meta</span>
                  <span style={{ fontWeight: 800, color: '#f59e0b' }}>{formatMoney(hoveredRow.neededForNext)}</span>
                  <span style={{ color: '#94a3b8' }}>Prom./día</span>
                  <span style={{ fontWeight: 700, color: '#cbd5e1' }}>{formatMoney(hoveredRow.dailyAvg)}</span>
                  <span style={{ color: '#94a3b8' }}>Proyectado</span>
                  <span style={{ fontWeight: 800, color: '#60a5fa' }}>{formatMoney(hoveredRow.projectedTotal)}</span>
                </>
              ) : (
                <span style={{ gridColumn: '1 / -1', color: '#94a3b8', fontStyle: 'italic' }}>Meta máxima alcanzada</span>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
