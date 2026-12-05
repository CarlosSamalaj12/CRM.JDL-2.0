import { useState, useMemo, useCallback, useEffect } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { loadState } from '../../services/stateService';
import { getHabitacionesApi } from '../../services/habitacionesService';
import ReportInfo from './components/ReportInfo';
import MobileCollapsibleFilters from './components/MobileCollapsibleFilters';
import { getEventSeriesFinancialMeta, getQuoteTotalGtq } from './components/eventSeriesUtils';
import {
  USER_ROLES,
  STATUS,
  isGoalStatus,
  SAT_RATING_LEVELS,
  formatMoneyGT
} from './dashboard/dashboardUtils';
import {
  IconBuilding,
  IconKanban,
  IconDownload,
  IconTrash
} from './dashboard/dashboardHelpers';
import DashboardGoalsBentoGrid from './dashboard/DashboardGoalsBentoGrid';
import DashboardAnalyticsAndTeam from './dashboard/DashboardAnalyticsAndTeam';

export default function ReportsDashboard({ onClose }) {
  const navigate = useNavigate();
  const { events, users } = useOutletContext();
  const [monthKey, setMonthKey] = useState(() => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}`; });
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [role, setRole] = useState(USER_ROLES.SELLER);
  const [scope, setScope] = useState('all');
  const [selectedSellerId, setSelectedSellerId] = useState('');

  // ── Satisfaction data ──
  const [checklists, setChecklists] = useState({});
  const [satLoading, setSatLoading] = useState(true);



  // ── Global Monthly Goals (from Settings → Metas Globales) ──
  const [globalMonthlyGoals, setGlobalMonthlyGoals] = useState([]);
  const [globalGoalsLoading, setGlobalGoalsLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const state = await loadState({ cacheBust: true });
        setChecklists((state.eventChecklists && typeof state.eventChecklists === 'object') ? state.eventChecklists : {});
        setGlobalMonthlyGoals(Array.isArray(state.globalMonthlyGoals) ? state.globalMonthlyGoals : []);
      } catch (err) { console.error(err); }
      finally { setSatLoading(false); setGlobalGoalsLoading(false); }
    })();
  }, []);

  const getMonthName = (m) => ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'][m-1] || '';
  const getRoleLabel = (r) => r === USER_ROLES.SELLER ? 'Vendedor' : 'Recepcionista';

  // Formato corto dd-mm-yy para el label del rango
  const fmtShort = (iso) => {
    if (!iso) return '';
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return iso;
    return `${m[3]}-${m[2]}-${m[1].slice(2)}`;
  };

  const getDateRange = useCallback(() => {
    if (!fromDate || !toDate) {
      const [y,m] = monthKey.split('-');
      const s = new Date(parseInt(y), parseInt(m)-1, 1);
      const e = new Date(parseInt(y), parseInt(m), 0);
      const fromIso = s.toISOString().split('T')[0];
      const toIso = e.toISOString().split('T')[0];
      return { from: fromIso, to: toIso, label: `${fmtShort(fromIso)} → ${fmtShort(toIso)}` };
    }
    return { from: fromDate, to: toDate, label: `${fmtShort(fromDate)} → ${fmtShort(toDate)}` };
  }, [monthKey, fromDate, toDate]);

  // ── Ventas de Habitaciones para consolidar en la Meta Global ──
  const [habitacionesTotal, setHabitacionesTotal] = useState(0);

  useEffect(() => {
    let isCancelled = false;
    (async () => {
      try {
        const { from, to } = getDateRange();
        const res = await getHabitacionesApi({ desde: from, hasta: to, estado: 'Confirmada' });
        if (!isCancelled) {
          const sum = (res?.reservas || []).reduce((acc, r) => {
            const checkIn = String(r.fecha_check_in || '').trim().slice(0, 10);
            if (!checkIn || (from && checkIn < from) || (to && checkIn > to)) return acc;
            return acc + Number(r.monto_total || 0);
          }, 0);
          setHabitacionesTotal(sum);
        }
      } catch (err) {
        console.warn('No se pudieron cargar habitaciones para consolidado:', err);
      }
    })();
    return () => { isCancelled = true; };
  }, [getDateRange]);

  const filteredUsers = useMemo(() => (users||[]).filter(u => {
    const isActive = u.active !== false;
    const targetRole = role === USER_ROLES.SELLER ? 'vendedor' : 'recepcionista';
    return String(u.role||'').toLowerCase() === targetRole && isActive;
  }), [users, role]);

  const dashboardRows = useMemo(() => {
    if (!events) return [];
    const { from, to } = getDateRange();
    const rows = []; const seenGroups = new Set();
    for (const ev of events) {
      const d = String(ev.date || '');
      if (!d || d < from || d > to) continue;
      const key = ev.groupId || ev.id;
      if (seenGroups.has(key)) continue;
      seenGroups.add(key);

      // Mismo cálculo que ReportsVentas: usar el primaryEvent (slot del salón principal)
      // para que la cotización refleje la reserva completa.
      const financialMeta = getEventSeriesFinancialMeta(ev, events);
      const primaryEvent = financialMeta.primaryEvent || ev;
      const quote = primaryEvent?.quote || ev?.quote || {};
      const typeSrc = (quote?.eventType || primaryEvent?.name || ev?.name || '').toLowerCase();
      const total = Math.max(0, getQuoteTotalGtq(quote));

      rows.push({
        userId: String(primaryEvent?.userId || ev?.userId || ''),
        status: primaryEvent?.status || ev?.status || '',
        eventDate: financialMeta.startDate || primaryEvent?.date || ev?.date || '',
        salon: financialMeta.mainSalon || primaryEvent?.salon || ev?.salon || '',
        total,
        type: typeSrc.includes('corporativo') ? 'corp' : typeSrc.includes('social') ? 'social' : 'otro',
        monthKey: (financialMeta.startDate || primaryEvent?.date || ev?.date || '').substring(0, 7)
      });
    }
    return rows;
  }, [events, getDateRange]);

  const filteredRows = useMemo(() => dashboardRows.filter(r => { if (scope === 'seller' && selectedSellerId && r.userId !== selectedSellerId) return false; return true; }), [dashboardRows, scope, selectedSellerId]);

  const statusMeta = () => [
    { k: STATUS.CONFIRMADO, l: 'Confirmado', s: 'Conf.', c: '#10c972' },
    { k: 'Pre reserva', l: 'Pre-reserva', s: 'Pre-rsv', c: '#d07db8' },
    { k: 'Seguimiento', l: 'Negociacion', s: 'Neg.', c: '#ff6b3a' },
    { k: 'Perdido', l: 'Perdido', s: 'Perd.', c: '#7c5cff' },
    { k: 'Cancelado', l: 'Cancelado', s: 'Canc.', c: '#e42a48' },
    { k: 'Reserva sin Cotizacion', l: 'Reserva sin cotizacion', s: 'RSC', c: '#0ea5e9' }
  ];

  const statusSummary = useMemo(() => {
    const meta = statusMeta(); const cnt = {}; meta.forEach(m => cnt[m.k] = 0);
    filteredRows.forEach(r => { if (cnt[r.status] !== undefined) cnt[r.status]++; });
    const total = Object.values(cnt).reduce((a,b) => a+b, 0);
    const confirmed = cnt[STATUS.CONFIRMADO]||0;
    return { total, confirmed, pct: total ? (confirmed/total)*100 : 0, seg: meta.map(m => ({...m, count: cnt[m.k]||0, pct: total ? ((cnt[m.k]||0)/total)*100 : 0})) };
  }, [filteredRows]);

  const usersWithGoal = useMemo(() => new Set(
    (users || [])
      .filter(u => {
        const role = String(u.role || '').toLowerCase();
        return (role === 'vendedor' || role === 'admin') && u.salesTargetEnabled;
      })
      .map(u => u.id)
  ), [users]);
  const rowsWithGoal = useMemo(() => filteredRows.filter(r => usersWithGoal.has(r.userId)), [filteredRows, usersWithGoal]);
  const globalAchieved = useMemo(() => rowsWithGoal.filter(r => isGoalStatus(r.status)).reduce((a,r) => a+r.total, 0), [rowsWithGoal]);

  // ── Settings Global Monthly Goal (from Settings → Metas Globales) ──
  // Se auto-detecta del rango: si el rango es 1 mes, usa la meta de ese mes.
  // Si es multi-mes, suma las metas de todos los meses incluidos.
  // Si no hay rango custom, usa el monthKey directamente.
  const settingsGlobalGoal = useMemo(() => {
    if (globalGoalsLoading || !globalMonthlyGoals.length) return null;
    const { from, to } = getDateRange();
    // Listar todos los meses (YYYY-MM) que cubre el rango [from, to]
    const months = [];
    const start = new Date(from + 'T00:00:00');
    const end = new Date(to + 'T00:00:00');
    const cur = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cur <= end) {
      months.push(`${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}`);
      cur.setMonth(cur.getMonth() + 1);
    }
    // Sumar las metas de los meses incluidos (solo los activos)
    const goalsInRange = months
      .map(m => globalMonthlyGoals.find(g => g.month === m))
      .filter(Boolean)
      .filter(g => g.active !== false);
    const totalAmount = goalsInRange.reduce((a, g) => a + (g.amount || 0), 0);
    if (totalAmount <= 0) return null;
    return { amount: totalAmount, monthsCount: months.length, months };
  }, [globalMonthlyGoals, getDateRange, globalGoalsLoading]);
  const settingsGoalAmount = settingsGlobalGoal?.amount || 0;
  const totalConsolidado = globalAchieved + habitacionesTotal;
  const settingsGoalProgress = settingsGoalAmount > 0 ? (totalConsolidado / settingsGoalAmount) * 100 : 0;

  // ── PAX del mes + % Ocupación de eventos ──
  // Misma lógica que "PAX por día" pero sumando todo el rango.
  // - totalMonthPax: PAX de eventos Confirmados en el rango (con dedup por slot compartido)
  // - plannedMonthPax: PAX de TODOS los eventos del rango (cualquier status)
  // - occupancyPct: % de PAX que se confirmó sobre lo planificado
  const paxMetrics = useMemo(() => {
    if (!events) return { totalMonthPax: 0, plannedMonthPax: 0, occupancyPct: 0 };
    const { from, to } = getDateRange();
    const inRange = events.filter(ev => {
      const d = String(ev.date || '');
      return d && d >= from && d <= to;
    });
    const seenSharedPlanned = new Set();
    const seenSharedConfirmed = new Set();
    let totalMonthPax = 0;     // sólo Confirmados
    let plannedMonthPax = 0;   // todos los estatus
    for (const ev of inRange) {
      const status = String(ev.status || '').trim();
      const groupKey = ev.groupId || ev.id;
      const isPrincipal = ev.paxCompartido === 2 || ev.paxCompartido === 'principal' || ev.paxTipo === 'principal' || ev.pax_compartido === 2;
      const isShared = !isPrincipal && (ev.paxCompartido === 1 || ev.paxCompartido === true || ev.paxShared === true || ev.pax_compartido === 1);
      const isMainSlot = isPrincipal
        ? ((ev.mainSalon && ev.salon && String(ev.salon).trim() === String(ev.mainSalon).trim()) || ev.isPrincipal === true || !String(ev.id || '').includes('_s'))
        : true;
      const pax = Math.max(0, Number(ev.slotPax ?? ev.pax ?? 0));
      const dedupeKey = (isShared || isPrincipal) ? `${ev.date || ''}_${groupKey}` : null;

      // Planificado: cualquier status
      if (isPrincipal) {
        if (isMainSlot && !seenSharedPlanned.has(dedupeKey)) {
          seenSharedPlanned.add(dedupeKey);
          plannedMonthPax += pax;
        }
      } else if (!isShared || !seenSharedPlanned.has(dedupeKey)) {
        if (isShared) seenSharedPlanned.add(dedupeKey);
        plannedMonthPax += pax;
      }

      // Confirmado: dedupe slots compartidos o salón principal
      if (status === STATUS.CONFIRMADO) {
        if (isPrincipal) {
          if (isMainSlot && !seenSharedConfirmed.has(dedupeKey)) {
            seenSharedConfirmed.add(dedupeKey);
            totalMonthPax += pax;
          }
        } else if (!isShared || !seenSharedConfirmed.has(dedupeKey)) {
          if (isShared) seenSharedConfirmed.add(dedupeKey);
          totalMonthPax += pax;
        }
      }
    }
    const occupancyPct = plannedMonthPax > 0 ? (totalMonthPax / plannedMonthPax) * 100 : 0;
    return { totalMonthPax, plannedMonthPax, occupancyPct };
  }, [events, getDateRange]);

  const salonData = useMemo(() => {
    if (!events) return null;
    const { from, to } = getDateRange();
    const c = {};
    // Cuenta por SLOT (no por evento único): un evento de 3 días = 3.
    // Igual que el query SQL: GROUP BY Salon sin deduplicar por groupId.
    events.forEach(ev => {
      const d = String(ev.date || '');
      if (!d || d < from || d > to) return;
      if (String(ev.status || '').trim() !== STATUS.CONFIRMADO) return;
      const s = String(ev.salon || '').trim() || '(sin salón)';
      c[s] = (c[s] || 0) + 1;
    });
    const grandTotal = Object.values(c).reduce((a,b) => a+b, 0);
    if (!grandTotal) return null;
    const sorted = Object.entries(c)
      .sort((a,b) => b[1]-a[1])
      .map(([l,n],i) => ({
        rank: i + 1,
        label: l,
        count: n,
        pct: (n / grandTotal) * 100,
      }));
    return { rows: sorted, grandTotal };
  }, [events, getDateRange]);

  const sellerMetrics = useMemo(() => {
    if (!events) return [];
    const statusList = statusMeta(); // [ {k, l, c}, ... ]
    const { from, to } = getDateRange();
    // Cuenta por SLOT (alineado con SQL y con salonData): 1 evento multi-día = N.
    // Filtra por fecha aquí directamente para no depender de filteredRows (deduplicado).
    const dateFiltered = events.filter(ev => {
      const d = String(ev.date || '');
      return d && d >= from && d <= to;
    });
    const scopeUsers = filteredUsers.filter(u => !scope || scope==='all' || u.id === selectedSellerId);
    return scopeUsers.map(s => {
      const userEvents = dateFiltered.filter(r => String(r.userId) === String(s.id));
      // El dinero NO se infla por multi-slot: solo se cuenta 1 vez por groupId
      // usando el primaryEvent (mismo cálculo que dashboardRows).
      const seenGroupsForMoney = new Set();
      const byStatus = {}; // [statusKey]: { count, amount }
      userEvents.forEach(ev => {
        const groupKey = ev.groupId || ev.id;
        const status = String(ev.status || '').trim() || '(sin status)';
        if (!byStatus[status]) byStatus[status] = { count: 0, amount: 0 };
        // Count: por slot (alineado con SQL)
        byStatus[status].count += 1;
        // Amount: solo el primer slot del grupo aporta el total
        if (!seenGroupsForMoney.has(groupKey)) {
          seenGroupsForMoney.add(groupKey);
          const financialMeta = getEventSeriesFinancialMeta(ev, events);
          const primaryEvent = financialMeta.primaryEvent || ev;
          const quote = primaryEvent?.quote || ev?.quote || {};
          const total = Math.max(0, getQuoteTotalGtq(quote));
          byStatus[status].amount += total;
        }
      });
      // Desglose por estado: { statusKey, label, shortLabel, color, count, amount }
      const breakdown = statusList.map(m => ({
        statusKey: m.k,
        label: m.l,
        shortLabel: m.s,
        color: m.c,
        count: byStatus[m.k]?.count || 0,
        amount: byStatus[m.k]?.amount || 0,
      })).filter(b => b.count > 0);
      return {
        id: s.id,
        name: s.fullName||s.name||getRoleLabel(role),
        total: userEvents.length,
        confirmed: byStatus[STATUS.CONFIRMADO]?.count || 0,
        amount: byStatus[STATUS.CONFIRMADO]?.amount || 0,
        breakdown,
      };
    }).sort((a,b) => b.amount - a.amount);
  }, [events, getDateRange, filteredUsers, scope, selectedSellerId, role]);
  const maxAmt = Math.max(1, ...sellerMetrics.map(s => s.amount));

  const eventTypeData = useMemo(() => {
    const labels = { corp: 'Corporativo', social: 'Social', otro: 'Otro' };
    const colors = { corp: '#2563eb', social: '#10c972', otro: '#f59e0b' };
    const totals = { corp: { count: 0, amount: 0 }, social: { count: 0, amount: 0 }, otro: { count: 0, amount: 0 } };
    // Mismo criterio que el "Total Venta" global: solo eventos Confirmados
    // de usuarios que tienen meta habilitada (salesTargetEnabled).
    rowsWithGoal.filter(r => r.status === STATUS.CONFIRMADO).forEach((row) => {
      const key = totals[row.type] ? row.type : 'otro';
      totals[key].count += 1;
      totals[key].amount += Number(row.total || 0);
    });
    const max = Math.max(1, ...Object.values(totals).map((item) => item.amount));
    return Object.entries(totals).map(([key, item]) => ({
      key, label: labels[key], color: colors[key], count: item.count, amount: item.amount, pct: (item.amount / max) * 100
    }));
  }, [rowsWithGoal]);

  // ── Satisfaction metrics ──
  const satisfactionData = useMemo(() => {
    if (satLoading || !events) return null;
    const { from, to } = getDateRange();
    const results = [];
    for (const [evtId, chk] of Object.entries(checklists)) {
      const ev = Array.isArray(events) ? events.find(e => String(e.id) === evtId) : null;
      if (!ev) continue;
      const date = ev.date || ev.eventDate || '';
      if (date < from || date > to) continue;
      const items = Array.isArray(chk?.evaluacion?.items)
        ? chk.evaluacion.items
        : (Array.isArray(chk?.items) ? chk.items.filter(i => i.sectionType === 'evaluacion') : []);
      const ratedItems = items.filter(i => i.rating !== null && i.rating !== undefined);
      if (ratedItems.length === 0) continue;
      const totalScore = ratedItems.reduce((sum, i) => sum + (SAT_RATING_LEVELS.find(r => r.value === i.rating)?.score || 0), 0);
      const avg = totalScore / ratedItems.length;
      const dist = { malo: 0, regular: 0, bueno: 0, excelente: 0 };
      ratedItems.forEach(i => { if (dist[i.rating] !== undefined) dist[i.rating]++; });
      results.push({ eventId: evtId, avg, total: ratedItems.length, distribution: dist, items: ratedItems.map(i => ({ rating: i.rating, score: SAT_RATING_LEVELS.find(r => r.value === i.rating)?.score || 0 })) });
    }
    return results;
  }, [checklists, events, getDateRange, satLoading]);

  const satMetrics = useMemo(() => {
    if (!satisfactionData || satisfactionData.length === 0) return null;
    const totalRatings = satisfactionData.reduce((sum, ev) => sum + ev.total, 0);
    const allScores = satisfactionData.flatMap(ev => ev.items.map(i => i.score));
    const globalAvg = totalRatings > 0 ? allScores.reduce((a, b) => a + b, 0) / allScores.length : 0;
    const totalDist = { malo: 0, regular: 0, bueno: 0, excelente: 0 };
    satisfactionData.forEach(ev => { Object.entries(ev.distribution).forEach(([k, v]) => { totalDist[k] += v; }); });
    return { totalEvents: satisfactionData.length, totalRatings, globalAvg, totalDist };
  }, [satisfactionData]);

  const handleReset = () => {
    const n = new Date();
    setMonthKey(`${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`);
    setFromDate('');
    setToDate('');
    setRole(USER_ROLES.SELLER);
    setScope('all');
    setSelectedSellerId('');
  };

  const visSeg = statusSummary.seg.filter(s => s.count > 0);
  const dateRange = getDateRange();
  const gapAmount = Math.max(0, settingsGoalAmount - totalConsolidado);
  const gapPct = settingsGoalAmount > 0 ? (gapAmount / settingsGoalAmount) * 100 : 0;

  // ── Motivational Ribbon & Projections ──
  const [yr, mo] = monthKey.split('-').map(Number);
  const daysInMo = new Date(yr, mo, 0).getDate();
  const now = new Date();
  const isCurrent = yr === now.getFullYear() && mo === now.getMonth() + 1;
  const isPast = yr < now.getFullYear() || (yr === now.getFullYear() && mo < now.getMonth() + 1);
  const day = isPast ? daysInMo : (isCurrent ? Math.min(now.getDate(), daysInMo) : 0);
  const daysLeft = Math.max(0, daysInMo - day);
  const daysEl = day;
  const needDaily = daysLeft > 0 ? gapAmount / daysLeft : 0;
  const currDaily = daysEl > 0 ? totalConsolidado / daysEl : 0;
  const projected = currDaily * daysInMo;
  const projPct = settingsGoalAmount > 0 ? (projected / settingsGoalAmount) * 100 : 0;
  const onPace = currDaily >= needDaily;

  let mot = {
    title: 'Buen ritmo, van por buen camino ¡aceleren!',
    sub: `Progreso: ${settingsGoalProgress.toFixed(1)}% · Brecha restante: ${formatMoneyGT(gapAmount)}`,
    badge: projPct >= 100 ? `+${(projPct - 100).toFixed(0)}% vs Proyección` : `${projPct.toFixed(0)}% de Meta`,
    color: '#ea580c',
    bg: '#fff7ed',
    border: '#fed7aa',
  };
  if (settingsGoalProgress >= 100) {
    mot = {
      title: '¡META SUPERADA! Increíble trabajo en equipo',
      sub: `Superada por ${formatMoneyGT(totalConsolidado - settingsGoalAmount)} · Ritmo sobresaliente`,
      badge: `+${(settingsGoalProgress - 100).toFixed(0)}% de Meta`,
      color: '#16a34a',
      bg: '#f0fdf4',
      border: '#bbf7d0',
    };
  } else if (settingsGoalProgress >= 80) {
    mot = {
      title: '¡Cierre estelar! A un paso de cumplir el 100%',
      sub: `Progreso: ${settingsGoalProgress.toFixed(1)}% · Brecha restante: ${formatMoneyGT(gapAmount)}`,
      badge: projPct >= 100 ? `+${(projPct - 100).toFixed(0)}% vs Proyección` : `${projPct.toFixed(0)}% de Meta`,
      color: '#16a34a',
      bg: '#f0fdf4',
      border: '#bbf7d0',
    };
  } else if (settingsGoalProgress < 40) {
    mot = {
      title: '¡Enciendan motores! Todavía hay tiempo para acelerar',
      sub: `Progreso: ${settingsGoalProgress.toFixed(1)}% · Brecha restante: ${formatMoneyGT(gapAmount)}`,
      badge: `${projPct.toFixed(0)}% de Meta`,
      color: '#2563eb',
      bg: '#eff6ff',
      border: '#bfdbfe',
    };
  }

  const updateTime = useMemo(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }, []);

  const topSellers = useMemo(() => sellerMetrics.filter(s => s.amount > 0), [sellerMetrics]);
  const zeroSellers = useMemo(() => sellerMetrics.filter(s => s.amount === 0), [sellerMetrics]);

  // ── PAX por día (solo Confirmado) ──
  const paxDayChartData = useMemo(() => {
    if (!events) return null;
    const { from, to } = getDateRange();
    const start = new Date(from + 'T00:00:00');
    const end = new Date(to + 'T00:00:00');
    const dayList = [];
    const cur = new Date(start);
    while (cur <= end) {
      dayList.push(new Date(cur));
      cur.setDate(cur.getDate() + 1);
    }
    if (!dayList.length) return null;

    const dayPax = {};
    const dayEvents = {};
    const seenSharedGroup = new Set();
    for (const ev of events) {
      const d = String(ev.date || '');
      if (!d || d < from || d > to) continue;
      if (String(ev.status || '').trim() !== STATUS.CONFIRMADO) continue;
      const isPrincipal = ev.paxCompartido === 2 || ev.paxCompartido === 'principal' || ev.paxTipo === 'principal' || ev.pax_compartido === 2;
      const isShared = !isPrincipal && (ev.paxCompartido === 1 || ev.paxCompartido === true || ev.paxShared === true || ev.pax_compartido === 1);
      const isMainSlot = isPrincipal
        ? ((ev.mainSalon && ev.salon && String(ev.salon).trim() === String(ev.mainSalon).trim()) || ev.isPrincipal === true || !String(ev.id || '').includes('_s'))
        : true;
      const groupKey = ev.groupId || ev.id;
      const dayGroupKey = `${d}_${groupKey}`;
      const pax = Math.max(0, Number(ev.slotPax ?? ev.pax ?? 0));

      if (isPrincipal) {
        if (isMainSlot && !seenSharedGroup.has(dayGroupKey)) {
          seenSharedGroup.add(dayGroupKey);
          dayEvents[d] = (dayEvents[d] || 0) + 1;
          dayPax[d] = (dayPax[d] || 0) + pax;
        }
      } else if (isShared) {
        if (!seenSharedGroup.has(dayGroupKey)) {
          seenSharedGroup.add(dayGroupKey);
          dayEvents[d] = (dayEvents[d] || 0) + 1;
          dayPax[d] = (dayPax[d] || 0) + pax;
        }
      } else {
        dayEvents[d] = (dayEvents[d] || 0) + 1;
        dayPax[d] = (dayPax[d] || 0) + pax;
      }
    }
    const totalPax = Object.values(dayPax).reduce((a, b) => a + b, 0);
    const maxDayPax = Math.max(0, ...Object.values(dayPax));
    const yAxisMax = maxDayPax > 0 ? Math.ceil(maxDayPax * 1.2) : 100;
    return { dayList, dayPax, dayEvents, totalPax, maxDayPax, yAxisMax };
  }, [events, getDateRange]);

  return (
    <div className="reports-page-container" style={{ background: '#f8fafc', minHeight: '100vh', color: '#0f172a' }}>

      {/* ── HEADER SUPERIOR ── */}
      <div className="reports-page-header" style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '16px 28px', background: '#ffffff', borderBottom: '1px solid #e2e8f0',
        flexWrap: 'wrap', gap: '14px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '42px', height: '42px', borderRadius: '10px',
            background: '#0d7a64', display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#ffffff', boxShadow: '0 2px 6px rgba(13,122,100,0.25)', flexShrink: 0,
          }}>
            <IconBuilding size={22} color="#ffffff" />
          </div>
          <div>
            <div className="reports-mobile-hide" style={{ fontSize: '10.5px', fontWeight: 800, color: '#0d7a64', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              EMS RESERVAS — JARDINES DEL LAGO
            </div>
            <h1 className="reports-title" style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', margin: 0, lineHeight: 1.2 }}>
              Dashboard
            </h1>
          </div>
        </div>

        <div className="rd-no-print" style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <ReportInfo reportKey="dashboard" />
          <button
            type="button"
            className="reports-btn-kanban"
            onClick={() => navigate('/kanban')}
          >
            <IconKanban size={15} />
            <span>Pipeline Kanban</span>
          </button>
          <button
            type="button"
            className="reports-btn-pdf"
            onClick={() => window.print()}
          >
            <IconDownload size={15} />
            <span>Exportar Reporte</span>
          </button>
          <button
            type="button"
            className="reports-btn-back"
            onClick={() => { if (onClose) onClose(); else navigate(-1); }}
            title="Volver a la selección de reportes"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Volver a Reportes</span>
          </button>
        </div>
      </div>

      <div className="reports-page-body" style={{ maxWidth: '1440px', margin: '0 auto', padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '22px' }}>

        {/* ── 1. CONTROL GERENCIAL (FILTROS, colapsable en móvil) ── */}
        <MobileCollapsibleFilters
          title="Filtros"
          summary={`${monthKey} · ${role === USER_ROLES.SELLER ? 'Vendedores' : 'Recepción'}`}
          activeCount={(fromDate ? 1 : 0) + (toDate ? 1 : 0) + (selectedSellerId ? 1 : 0)}
        >
        <section className="rd-card" style={{ padding: '20px 24px' }}>
          <div style={{ marginBottom: '14px' }}>
            <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              CONTROL GERENCIAL
            </span>
            <h3 style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a', margin: '2px 0 4px' }}>
              Metas, comparativos y rendimiento
            </h3>
            <p style={{ fontSize: '12.5px', color: '#64748b', margin: 0 }}>
              Filtra por mes base, rango temporal, rol operativo y vendedor para desglosar el desempeño gerencial.
            </p>
          </div>

          <div className="rd-filters-wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'flex-end' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 150px', minWidth: '140px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>Mes base</span>
              <input
                type="month"
                className="rd-white-input"
                value={monthKey}
                onChange={(e) => {
                  setMonthKey(e.target.value);
                  setFromDate('');
                  setToDate('');
                }}
                style={{
                  backgroundColor: '#ffffff',
                  background: '#ffffff',
                  color: '#0f172a',
                  colorScheme: 'light',
                }}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 140px', minWidth: '130px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>Desde</span>
              <input
                type="date"
                className="rd-white-input"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                style={{
                  backgroundColor: '#ffffff',
                  background: '#ffffff',
                  color: '#0f172a',
                  colorScheme: 'light',
                }}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 140px', minWidth: '130px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>Hasta</span>
              <input
                type="date"
                className="rd-white-input"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                style={{
                  backgroundColor: '#ffffff',
                  background: '#ffffff',
                  color: '#0f172a',
                  colorScheme: 'light',
                }}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 130px', minWidth: '120px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>Rol</span>
              <select
                className="rd-white-input"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                style={{
                  backgroundColor: '#ffffff',
                  background: '#ffffff',
                  color: '#0f172a',
                  colorScheme: 'light',
                }}
              >
                <option value={USER_ROLES.SELLER}>Vendedor</option>
                <option value={USER_ROLES.RECEPTIONIST}>Recepcionista</option>
              </select>
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 180px', minWidth: '160px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>Vista</span>
              <select
                className="rd-white-input"
                value={scope === 'all' ? 'all' : selectedSellerId}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'all') {
                    setScope('all');
                    setSelectedSellerId('');
                  } else {
                    setScope('seller');
                    setSelectedSellerId(val);
                  }
                }}
                style={{
                  backgroundColor: '#ffffff',
                  background: '#ffffff',
                  color: '#0f172a',
                  colorScheme: 'light',
                }}
              >
                <option value="all">Todos los usuarios</option>
                {filteredUsers.map(u => (
                  <option key={u.id} value={u.id}>{u.fullName || u.name}</option>
                ))}
              </select>
            </label>

            <button
              type="button"
              className="reports-btn-clear"
              onClick={handleReset}
              style={{ height: '38px', alignSelf: 'flex-end', whiteSpace: 'nowrap' }}
            >
              <IconTrash size={14} />
              <span>Limpiar filtros</span>
            </button>
          </div>
        </section>
        </MobileCollapsibleFilters>

        {/* ── 2. RENDIMIENTO DEL PERIODO & EFICIENCIA ── */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                RENDIMIENTO DEL PERIODO
              </span>
              <span style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                {dateRange.label}
              </span>
            </div>
            <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 500 }}>
              Actualizado hoy a las {updateTime} hrs
            </span>
          </div>

          {/* Card Eficiencia Comercial */}
          <div className="rd-card" style={{ padding: '22px 24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '3px' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#2563eb', display: 'inline-block' }} />
                  <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#1e293b', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                    EFICIENCIA COMERCIAL (VENDEDORES)
                  </span>
                </div>
                <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 500 }}>
                  Ventana: {dateRange.label}
                </div>
              </div>

              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '10.5px', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '2px' }}>
                  CONFIRMADO
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', justifyContent: 'flex-end' }}>
                  <strong style={{ fontSize: '32px', fontWeight: 900, color: '#0f172a', lineHeight: 1, letterSpacing: '-0.03em' }}>
                    {statusSummary.pct.toFixed(1)}%
                  </strong>
                  <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 500 }}>
                    ({statusSummary.confirmed} confirmados de {statusSummary.total} eventos)
                  </span>
                </div>
              </div>
            </div>

            {/* Continuous segmented progress bar */}
            <div style={{
              height: '12px', borderRadius: '999px', background: '#f1f5f9',
              display: 'flex', gap: '2px', overflow: 'hidden', marginBottom: '14px',
              boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.05)',
            }}>
              {visSeg.map((s, i) => (
                <div
                  key={i}
                  title={`${s.l}: ${s.count} (${s.pct.toFixed(1)}%)`}
                  style={{
                    height: '100%',
                    width: `${Math.max(1, s.pct)}%`,
                    background: s.c,
                    transition: 'width 0.6s cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
              ))}
            </div>

            {/* Color dot legend */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '18px', fontSize: '11px', color: '#64748b' }}>
              {visSeg.map((s, i) => (
                <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: s.c, display: 'inline-block' }} />
                  <span style={{ fontWeight: 500 }}>{s.l}</span>
                  <strong style={{ color: '#0f172a', fontWeight: 700 }}>{s.pct.toFixed(0)}%</strong>
                </span>
              ))}
            </div>
          </div>
        </section>

        <DashboardGoalsBentoGrid
          settingsGoalProgress={settingsGoalProgress}
          totalConsolidado={totalConsolidado}
          settingsGoalAmount={settingsGoalAmount}
          globalAchieved={globalAchieved}
          habitacionesTotal={habitacionesTotal}
          getMonthName={getMonthName}
          monthKey={monthKey}
          mot={mot}
          daysLeft={daysLeft}
          day={day}
          daysInMo={daysInMo}
          onPace={onPace}
          projected={projected}
          projPct={projPct}
          needDaily={needDaily}
          currDaily={currDaily}
          gapPct={gapPct}
          gapAmount={gapAmount}
          paxMetrics={paxMetrics}
          satMetrics={satMetrics}
        />

        <DashboardAnalyticsAndTeam
          paxDayChartData={paxDayChartData}
          getMonthName={getMonthName}
          monthKey={monthKey}
          salonData={salonData}
          eventTypeData={eventTypeData}
          rowsWithGoal={rowsWithGoal}
          sellerMetrics={sellerMetrics}
          topSellers={topSellers}
          maxAmt={maxAmt}
          zeroSellers={zeroSellers}
        />

        {/* ── 6. FORMAL LEGAL FOOTER ── */}
        <footer style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '16px 4px 24px', borderTop: '1px solid #e2e8f0', marginTop: '10px',
          fontSize: '11px', color: '#94a3b8', flexWrap: 'wrap', gap: '8px',
        }}>
          <div>EMS Reservas Suite · Jardines del Lago S.A.</div>
          <div>Control Gerencial Comercial © 2026 — Datos en tiempo real</div>
        </footer>
      </div>
    </div>
  );
}
