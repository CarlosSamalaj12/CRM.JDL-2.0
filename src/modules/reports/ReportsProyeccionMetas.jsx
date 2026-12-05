import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import { formatMoney } from '../../utils/numberToWords';
import { getEquipos } from '../../services/api.js';
import { getHabitacionesApi, getMetasHabitacionesApi } from '../../services/habitacionesService';
import ReportInfo from './components/ReportInfo';
import MultiSelect from './components/MultiSelect';
import MobileCollapsibleFilters from './components/MobileCollapsibleFilters';
import { getEventSeriesFinancialMeta, getQuoteTotalGtq } from './components/eventSeriesUtils';
import { isHabitacionInStatusFilter, getLocalDateStr, getMonthName, ALL_STATUSES, POTENTIAL_STATUSES, STATUS_COLORS, TEAM_THEMES } from './proyeccionMetas/proyeccionMetasUtils';
import TeamChartSection from './proyeccionMetas/TeamChartSection';
import { IconAward, IconBed, IconCalendar, IconCheckCircle, IconDownload, IconEventSparkles, IconLayers, IconTarget, IconTrendingUp, IconUsers } from './proyeccionMetas/ProyeccionMetasIcons';
import ProyeccionMetasSections from './proyeccionMetas/ProyeccionMetasSections';

// ── Minimalist Vector Icons ──



// Colores/íconos vectoriales para los equipos (rotan si hay más de los definidos)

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
  const [statusFilter, setStatusFilter] = useState(new Set(['Confirmado']));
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

      // Venta confirmada (respeta statusFilter; vacío = todos los estados)
      if (statusFilter.size === 0 || statusFilter.has(status)) {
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

        if (statusFilter.size === 0 || statusFilter.has(status)) {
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

        if (statusFilter.size === 0 || statusFilter.has(status)) {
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
        
        if (statusFilter.size === 0 || statusFilter.has(status)) {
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
          <button className="reports-btn-back" type="button" onClick={onClose} title="Volver a la selección de reportes">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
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
        <ProyeccionMetasSections currentMonthKey={currentMonthKey} effectivePotentialData={effectivePotentialData} getGapColor={getGapColor} getGapLabel={getGapLabel} sectionStyle={sectionStyle} totalCurrentSales={totalCurrentSales} totalGapNeeded={totalGapNeeded} totalProjected={totalProjected} userRows={userRows} />
      </div>
    </div>
  );
}


// ── Componente: Chart de proyección para un equipo ──
