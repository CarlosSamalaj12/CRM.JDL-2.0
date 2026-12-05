import { useState, useMemo, useEffect, useCallback } from 'react';
import { useOutletContext, useNavigate, useSearchParams } from 'react-router-dom';
import ReportInfo from './components/ReportInfo';
import MultiSelect from './components/MultiSelect';
import MobileCollapsibleFilters from './components/MobileCollapsibleFilters';
import api from '../../services/api';
import { Handshake, Search, Link2, BarChart3, TrendingUp, CheckCircle, Clock, Users, Rocket, AlertTriangle, Eye, Repeat, Filter, ListFilter, History, Calendar, FileText, Loader2 } from 'lucide-react';
import { ESTADOS, ESTADO_SET, STALE_DAYS, HOURS_MS, DAYS_MS, getLocalDateStr, parseDateSafe, getAssignmentDate, getResponseMs, formatDuration, bucketOf, daysSince, median, startOfWeek, startOfMonth, bucketKey, bucketLabel, KPI_META } from './eventosAsignados/eventosAsignadosUtils';
import { EmptyHint, EstadoPill, FunnelChart, HeatmapChart, KpiCard, PaxBucketsChart, StaleList, Th, TimeSeriesChart, TopList, VendorBars } from './eventosAsignados/EventosAsignadosCharts';
import { exportEventosAsignadosPdf } from './eventosAsignados/eventosAsignadosExport';

// ─── Constantes de estado (alineadas con PosiblesVentasModule) ────────────

export default function ReportsEventosAsignados({ onClose }) {
  const { users } = useOutletContext();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // ── Carga inicial desde query params (deep link) ───────────────────────
  const today = new Date();
  const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const lastOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);

  const [fromDate, setFromDate] = useState(searchParams.get('from') || getLocalDateStr(firstOfMonth));
  const [toDate,   setToDate]   = useState(searchParams.get('to')   || getLocalDateStr(lastOfMonth));
  const [vendorSel, setVendorSel] = useState(() => {
    const v = searchParams.get('vendor');
    return v ? new Set(v.split(',').filter(Boolean)) : new Set();
  });
  const [estadoSel, setEstadoSel] = useState(() => {
    const e = searchParams.get('estado');
    return e ? new Set(e.split(',').filter(Boolean).filter(x => ESTADO_SET.has(x))) : new Set();
  });
  const [staleDays, setStaleDays] = useState(() => {
    const n = parseInt(searchParams.get('stale'), 10);
    return Number.isFinite(n) && n > 0 ? n : STALE_DAYS;
  });
  const [granularity, setGranularity] = useState(() => {
    const g = searchParams.get('gran');
    return ['day', 'week', 'month'].includes(g) ? g : 'week';
  });

  // ── Data fetching ──────────────────────────────────────────────────────
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get('/api/posibles-ventas');
      setLeads(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('[ReportsEventosAsignados] load error:', err);
      setError(err.message || 'No se pudo cargar la información.');
      setLeads([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadLeads(); }, [loadLeads]);

  // ── Persistir filtros en query params (deep link) ──────────────────────
  useEffect(() => {
    try {
      const next = new URLSearchParams();
      if (fromDate) next.set('from', fromDate);
      if (toDate)   next.set('to', toDate);
      if (vendorSel.size) next.set('vendor', [...vendorSel].join(','));
      if (estadoSel.size) next.set('estado', [...estadoSel].join(','));
      if (staleDays !== STALE_DAYS) next.set('stale', String(staleDays));
      if (granularity !== 'week') next.set('gran', granularity);
      if (next.toString() !== searchParams.toString()) {
        setSearchParams(next, { replace: true });
      }
    } catch {
      // Ignorar bloqueos de extensiones de navegador que interceptan history.replaceState
    }
  }, [fromDate, toDate, vendorSel, estadoSel, staleDays, granularity, searchParams, setSearchParams]);

  // ── Opciones de filtros ───────────────────────────────────────────────
  const vendors = useMemo(() => {
    return (users || [])
      .filter(u => {
        const r = String(u.role || u.rol || '').toLowerCase();
        return r === 'vendedor';
      })
      .map(u => ({ value: String(u.id), label: u.fullName || u.name || u.id }))
      .sort((a, b) => a.label.localeCompare(b.label, 'es'));
  }, [users]);

  const estadoOptions = ESTADOS.map(e => ({ value: e.key, label: e.label, color: e.color }));

  // ── Filtrado por rango de fechas + vendedor + estado ───────────────────
  const filtered = useMemo(() => {
    const from = fromDate || '0000-00-00';
    const to = toDate || '9999-99-99';
    return leads.filter(l => {
      const { date } = getAssignmentDate(l);
      if (!date) return false;
      const ds = getLocalDateStr(date);
      if (ds < from || ds > to) return false;
      if (vendorSel.size > 0) {
        const vid = String(l.vendedorId || '');
        if (!vendorSel.has(vid)) return false;
      }
      if (estadoSel.size > 0) {
        if (!estadoSel.has(l.estado)) return false;
      }
      return true;
    });
  }, [leads, fromDate, toDate, vendorSel, estadoSel]);

  // ── Detección de clientes recurrentes (teléfono o correo) ─────────────
  const recurrentSet = useMemo(() => {
    const counts = new Map();
    for (const l of leads) {
      const k1 = String(l.telefono || '').trim().toLowerCase();
      const k2 = String(l.correo || '').trim().toLowerCase();
      if (k1) counts.set(`t:${k1}`, (counts.get(`t:${k1}`) || 0) + 1);
      if (k2) counts.set(`e:${k2}`, (counts.get(`e:${k2}`) || 0) + 1);
    }
    const set = new Set();
    for (const l of leads) {
      const k1 = String(l.telefono || '').trim().toLowerCase();
      const k2 = String(l.correo || '').trim().toLowerCase();
      if ((k1 && (counts.get(`t:${k1}`) || 0) > 1) || (k2 && (counts.get(`e:${k2}`) || 0) > 1)) {
        set.add(String(l.id));
      }
    }
    return set;
  }, [leads]);

  // ── KPIs ──────────────────────────────────────────────────────────────
  const kpis = useMemo(() => {
    const total = filtered.length;
    const conVendedor = filtered.filter(l => l.vendedorId).length;
    const sinVendedor = total - conVendedor;
    const responseMs = filtered.map(l => getResponseMs(l)).filter(x => x !== null);
    const huérfanos = responseMs.length === 0 ? 0
      : filtered.filter(l => {
          const r = getResponseMs(l);
          // Huérfano = nunca tuvo seguimiento y lleva más de 24h asignado
          if (r !== null) return false;
          const { date } = getAssignmentDate(l);
          if (!date) return false;
          return (Date.now() - date.getTime()) > 24 * HOURS_MS;
        }).length;
    const cerrados = filtered.filter(l => l.estado === 'ganada' || l.estado === 'perdida');
    const ganadas = filtered.filter(l => l.estado === 'ganada').length;
    const tasaCierre = cerrados.length > 0 ? (ganadas / cerrados.length) : 0;
    const velocidadCierre = (() => {
      const ms = [];
      for (const l of cerrados) {
        const fin = parseDateSafe(l.actualizadoEn || l.ultimoSeguimientoEn || l.creadoEn);
        const { date: ini } = getAssignmentDate(l);
        if (fin && ini) ms.push(fin.getTime() - ini.getTime());
      }
      return median(ms);
    })();
    const paxTotal = filtered.reduce((s, l) => s + (Number(l.pax) || 0), 0);
    const paxAvg = total > 0 ? paxTotal / total : 0;
    const diasHastaEvento = (() => {
      const ms = [];
      for (const l of filtered) {
        const ev = parseDateSafe(l.fechaEvento);
        const { date: ini } = getAssignmentDate(l);
        if (ev && ini) {
          const d = (ev.getTime() - ini.getTime()) / DAYS_MS;
          if (d >= 0 && d < 365) ms.push(d);
        }
      }
      return median(ms);
    })();
    const staleCount = filtered.filter(l => {
      if (l.estado !== 'pendiente' && l.estado !== 'en_proceso') return false;
      const last = parseDateSafe(l.ultimoSeguimientoEn);
      const ref = last || (() => {
        const { date } = getAssignmentDate(l);
        return date;
      })();
      if (!ref) return false;
      return daysSince(ref) >= staleDays;
    }).length;
    const recurrentes = filtered.filter(l => recurrentSet.has(String(l.id))).length;

    return {
      total,
      conVendedor,
      sinVendedor,
      pctAsignados: total > 0 ? conVendedor / total : 0,
      pctHuérfanos: total > 0 ? huérfanos / total : 0,
      promedioRespuestaMs: responseMs.length ? responseMs.reduce((a, b) => a + b, 0) / responseMs.length : null,
      medianaRespuestaMs: median(responseMs),
      p75RespuestaMs: (() => {
        if (!responseMs.length) return null;
        const s = [...responseMs].sort((a, b) => a - b);
        return s[Math.floor(s.length * 0.75)];
      })(),
      p90RespuestaMs: (() => {
        if (!responseMs.length) return null;
        const s = [...responseMs].sort((a, b) => a - b);
        return s[Math.floor(s.length * 0.90)];
      })(),
      tasaCierre,
      velocidadCierreMs: velocidadCierre,
      paxTotal,
      paxAvg,
      diasHastaEvento,
      staleCount,
      recurrentes,
    };
  }, [filtered, recurrentSet, staleDays]);

  // ── Distribución por estado × vendedor (gráfico 1) ────────────────────
  const byVendorEstado = useMemo(() => {
    const map = new Map();
    let sinAsignar = { name: 'Sin asignar', total: 0, byEstado: {} };
    for (const l of filtered) {
      const vid = String(l.vendedorId || '');
      let entry;
      if (vid) {
        if (!map.has(vid)) {
          const u = (users || []).find(x => String(x.id) === vid);
          map.set(vid, {
            vendorId: vid,
            name: u ? (u.fullName || u.name) : vid,
            total: 0,
            byEstado: {},
          });
        }
        entry = map.get(vid);
      } else {
        entry = sinAsignar;
      }
      entry.total += 1;
      entry.byEstado[l.estado] = (entry.byEstado[l.estado] || 0) + 1;
    }
    const rows = [...map.values()].sort((a, b) => b.total - a.total);
    if (sinAsignar.total > 0) rows.push(sinAsignar);
    return rows;
  }, [filtered, users]);

  // ── Serie temporal (gráfico 2) ─────────────────────────────────────────
  const timeSeries = useMemo(() => {
    if (!filtered.length) return { buckets: [], granularity };
    const counts = new Map();
    const resp = new Map();
    for (const l of filtered) {
      const { date } = getAssignmentDate(l);
      if (!date) continue;
      const key = bucketKey(date, granularity);
      counts.set(key, (counts.get(key) || 0) + 1);
      const r = getResponseMs(l);
      if (r !== null) {
        if (!resp.has(key)) resp.set(key, []);
        resp.get(key).push(r);
      }
    }
    // Generar buckets contiguos en el rango
    const start = new Date(fromDate + 'T00:00:00');
    const end = new Date(toDate + 'T00:00:00');
    const out = [];
    const cur = granularity === 'month' ? startOfMonth(start) : (granularity === 'week' ? startOfWeek(start) : new Date(start));
    while (cur <= end) {
      const key = bucketKey(cur, granularity);
      out.push({
        key,
        label: bucketLabel(key, granularity),
        count: counts.get(key) || 0,
        avgRespMs: resp.has(key) ? resp.get(key).reduce((a, b) => a + b, 0) / resp.get(key).length : null,
      });
      if (granularity === 'day')   cur.setDate(cur.getDate() + 1);
      if (granularity === 'week')  cur.setDate(cur.getDate() + 7);
      if (granularity === 'month') cur.setMonth(cur.getMonth() + 1);
    }
    return { buckets: out, granularity };
  }, [filtered, fromDate, toDate, granularity]);

  // ── Embudo de conversión (gráfico 3) ──────────────────────────────────
  const funnel = useMemo(() => {
    const asignados = filtered.length;
    const conSeguimiento = filtered.filter(l => l.primerSeguimientoEn).length;
    const enProceso = filtered.filter(l => l.estado === 'en_proceso' || l.estado === 'ganada').length;
    const ganadas = filtered.filter(l => l.estado === 'ganada').length;
    return [
      { key: 'asignados',     label: 'Asignados',         count: asignados,        color: '#0d9488' },
      { key: 'seguimiento',   label: '1er seguimiento',   count: conSeguimiento,   color: '#3b82f6' },
      { key: 'en_proceso',    label: 'En proceso',        count: enProceso,        color: '#f59e0b' },
      { key: 'ganada',        label: 'Ganada',            count: ganadas,          color: '#10b981' },
    ];
  }, [filtered]);

  // ── Heatmap día×hora (gráfico 4) ─────────────────────────────────────
  const heatmap = useMemo(() => {
    const matrix = Array.from({ length: 7 }, () => Array(24).fill(0));
    let max = 0;
    for (const l of filtered) {
      const { date } = getAssignmentDate(l);
      if (!date) continue;
      const dow = (date.getDay() + 6) % 7; // lunes=0
      const hr = date.getHours();
      matrix[dow][hr] += 1;
      if (matrix[dow][hr] > max) max = matrix[dow][hr];
    }
    return { matrix, max };
  }, [filtered]);

  // ── Top-N (Salones / Servicios / Vendedores) ─────────────────────────
  const topN = useMemo(() => {
    const countBy = (arr) => {
      const m = new Map();
      for (const a of arr || []) {
        const k = String(a || '').trim();
        if (!k) continue;
        m.set(k, (m.get(k) || 0) + 1);
      }
      return [...m.entries()]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count);
    };
    return {
      salones: countBy(filtered.flatMap(l => l.salones || [])),
      servicios: countBy(filtered.flatMap(l => l.servicios || [])),
      vendedores: byVendorEstado.filter(r => r.vendorId).slice(0, 5),
    };
  }, [filtered, byVendorEstado]);

  // ── Stale leads (lista accionable) ────────────────────────────────────
  const staleLeads = useMemo(() => {
    return filtered
      .filter(l => {
        if (l.estado !== 'pendiente' && l.estado !== 'en_proceso') return false;
        const last = parseDateSafe(l.ultimoSeguimientoEn);
        const ref = last || (() => {
          const { date } = getAssignmentDate(l);
          return date;
        })();
        if (!ref) return false;
        return daysSince(ref) >= staleDays;
      })
      .sort((a, b) => {
        const { date: aDate } = getAssignmentDate(a);
        const { date: bDate } = getAssignmentDate(b);
        return (aDate?.getTime() || 0) - (bDate?.getTime() || 0);
      })
      .slice(0, 12);
  }, [filtered, staleDays]);

  // ── Tabla detallada (search + sort) ──────────────────────────────────
  const [tableSearch, setTableSearch] = useState('');
  const [tableSort, setTableSort] = useState({ key: 'asignadoEn', dir: 'desc' });
  const [tableStatus, setTableStatus] = useState(new Set()); // filtro por estado local para la tabla (al click en chart)

  const tableFiltered = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    let rows = filtered;
    if (tableStatus.size > 0) {
      rows = rows.filter(r => tableStatus.has(r.estado));
    }
    if (q) {
      rows = rows.filter(r => {
        const hay = [
          r.nombreCliente, r.vendedorNombre, r.creadoPorNombre,
          (r.salones || []).join(' '), (r.servicios || []).join(' '),
          r.notas, r.telefono, r.correo, r.estado,
        ].filter(Boolean).join(' ').toLowerCase();
        return hay.includes(q);
      });
    }
    const sorted = [...rows];
    const k = tableSort.key;
    const dir = tableSort.dir === 'asc' ? 1 : -1;
    sorted.sort((a, b) => {
      let av, bv;
      switch (k) {
        case 'asignadoEn': {
          const { date: aD } = getAssignmentDate(a);
          const { date: bD } = getAssignmentDate(b);
          av = aD?.getTime() || 0; bv = bD?.getTime() || 0; break;
        }
        case 'cliente': av = (a.nombreCliente || '').toLowerCase(); bv = (b.nombreCliente || '').toLowerCase(); break;
        case 'vendedor': av = (a.vendedorNombre || '').toLowerCase(); bv = (b.vendedorNombre || '').toLowerCase(); break;
        case 'estado': av = a.estado || ''; bv = b.estado || ''; break;
        case 'respuesta': av = getResponseMs(a) ?? Infinity; bv = getResponseMs(b) ?? Infinity; break;
        case 'pax': av = a.pax || 0; bv = b.pax || 0; break;
        case 'diasEvento': {
          const ev = parseDateSafe(a.fechaEvento);
          const { date: ini } = getAssignmentDate(a);
          av = (ev && ini) ? (ev.getTime() - ini.getTime()) / DAYS_MS : Infinity;
          const ev2 = parseDateSafe(b.fechaEvento);
          const { date: ini2 } = getAssignmentDate(b);
          bv = (ev2 && ini2) ? (ev2.getTime() - ini2.getTime()) / DAYS_MS : Infinity;
          break;
        }
        default: av = 0; bv = 0;
      }
      if (av < bv) return -1 * dir;
      if (av > bv) return 1 * dir;
      return 0;
    });
    return sorted;
  }, [filtered, tableSearch, tableSort, tableStatus]);

  // ── Storytelling ──────────────────────────────────────────────────────
  const story = useMemo(() => {
    const fromTxt = fromDate;
    const toTxt = toDate;
    const totalTxt = kpis.total;
    const vendorCount = byVendorEstado.filter(r => r.vendorId).length;
    const promTxt = kpis.promedioRespuestaMs !== null ? formatDuration(kpis.promedioRespuestaMs) : '—';
    const p24 = (() => {
      if (!kpis.total) return 0;
      const n = filtered.filter(l => {
        const r = getResponseMs(l);
        return r !== null && r <= 24 * HOURS_MS;
      }).length;
      return Math.round((n / kpis.total) * 100);
    })();
    return `Del ${fromTxt} al ${toTxt} se asignaron ${totalTxt} eventos a ${vendorCount} vendedores. El tiempo de respuesta promedio fue de ${promTxt}, con un ${p24}% que recibió respuesta en menos de 24h.`;
  }, [kpis, fromDate, toDate, byVendorEstado, filtered]);

  // ── Helpers UI ────────────────────────────────────────────────────────
  const formatDate = (v) => {
    const d = parseDateSafe(v);
    if (!d) return '—';
    return `${getLocalDateStr(d)} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
  };
  const onSort = (key) => {
    setTableSort(s => s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' });
  };
  const sortIcon = (key) => {
    if (tableSort.key !== key) return '↕';
    return tableSort.dir === 'asc' ? '↑' : '↓';
  };

  // ── Reset filtros ─────────────────────────────────────────────────────
  const handleReset = () => {
    const t = new Date();
    setFromDate(getLocalDateStr(new Date(t.getFullYear(), t.getMonth(), 1)));
    setToDate(getLocalDateStr(new Date(t.getFullYear(), t.getMonth() + 1, 0)));
    setVendorSel(new Set());
    setEstadoSel(new Set());
    setStaleDays(STALE_DAYS);
    setGranularity('week');
    setTableStatus(new Set());
  };

  // ── Export PDF (formato profesional con jsPDF nativo) ──────────────────
  const [pdfLoading, setPdfLoading] = useState(false);

  const handleExportPDF = () => exportEventosAsignadosPdf({ estadoSel, filtered, formatDate, fromDate, hexToRgb, kpis, setPdfLoading, staleDays, tableFiltered, toDate, vendorSel });

  const copyLink = () => {
    const url = window.location.href;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      });
    }
  };
  const [copied, setCopied] = useState(false);

  // Helper: convierte un color hex (#rrggbb) a [r, g, b]
  function hexToRgb(hex) {
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
    if (!m) return [0, 0, 0];
    return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
  }

  // ── Hover state para gráficos ─────────────────────────────────────────
  const [hoveredTime, setHoveredTime] = useState(null);
  const [hoveredHeat, setHoveredHeat] = useState(null);

  // ── Render ────────────────────────────────────────────────────────────
  const sectionStyle = { opacity: 1, transform: 'translateY(0)', transition: 'opacity 0.4s ease' };

  if (loading) {
    return (
      <div className="reports-page-container">
        <div className="reports-page-header">
          <div className="reports-brand-header">
            <div className="reports-brand-badge"><img src="/Oficial_JDL_acua.png" alt="" className="reports-brand-logo" /></div>
            <div>
              <div className="reports-eyebrow">EMS Reservas | Jardines del Lago</div>
              <div className="reports-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Handshake size={20} strokeWidth={2.2} style={{ color: '#0d9488' }} />
                Eventos Asignados
              </div>
              <div className="reports-subtitle">Fechas de asignación · Tiempo de respuesta · Distribución por vendedor</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <ReportInfo reportKey="eventosAsignados" />
            <button className="reports-btn-back" type="button" onClick={onClose} title="Volver a la selección de reportes">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" /></svg>
              <span>Volver a Reportes</span>
            </button>
          </div>
        </div>
        <div className="reports-page-body" style={{ display: 'flex', justifyContent: 'center', padding: '60px' }}>
          <span style={{ color: '#94a3b8', fontWeight: 700 }}>Cargando posibles ventas…</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="reports-page-container">
        <div className="reports-page-header">
          <div className="reports-brand-header">
            <div className="reports-brand-badge"><img src="/Oficial_JDL_acua.png" alt="" className="reports-brand-logo" /></div>
            <div>
              <div className="reports-eyebrow">EMS Reservas | Jardines del Lago</div>
              <div className="reports-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Handshake size={20} strokeWidth={2.2} style={{ color: '#0d9488' }} />
                Eventos Asignados
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button className="reports-btn-back" type="button" onClick={onClose} title="Volver a la selección de reportes">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" /></svg>
              <span>Volver a Reportes</span>
            </button>
          </div>
        </div>
        <div className="reports-page-body">
          <section className="reports-hero-panel" style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 56, height: 56, borderRadius: '50%', background: '#fef2f2', color: '#ef4444', marginBottom: '12px' }}>
              <AlertTriangle size={26} strokeWidth={2.2} />
            </div>
            <div style={{ fontWeight: 800, fontSize: '15px', color: '#64748b' }}>No se pudo cargar la información</div>
            <div style={{ fontSize: '12px', marginTop: '4px' }}>{error}</div>
            <button type="button" className="btnPrimary" onClick={loadLeads} style={{ marginTop: '16px' }}>Reintentar</button>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="reports-page-container">
      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="reports-page-header">
        <div className="reports-brand-header">
          <div className="reports-brand-badge">
            <img src="/Oficial_JDL_acua.png" alt="" className="reports-brand-logo" />
          </div>
          <div>
            <div className="reports-eyebrow">EMS Reservas | Jardines del Lago</div>
            <div className="reports-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Handshake size={20} strokeWidth={2.2} style={{ color: '#0d9488' }} />
              Eventos Asignados
            </div>
            <div className="reports-subtitle">Fechas de asignación · Tiempo de respuesta · Distribución por vendedor y estado</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button
            type="button"
            className="reports-tool-btn"
            onClick={copyLink}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '0 12px',
              height: '36px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              border: copied ? '1px solid #10b981' : '1px solid #cbd5e1',
              background: copied ? '#10b981' : '#ffffff',
              color: copied ? '#ffffff' : '#334155'
            }}
            title="Copiar enlace con los filtros actuales"
          >
            {copied
              ? <><CheckCircle size={14} strokeWidth={2.4} style={{ marginRight: '4px', verticalAlign: '-2px' }} />Copiado</>
              : <><Link2 size={14} strokeWidth={2.4} style={{ marginRight: '4px', verticalAlign: '-2px' }} />Copiar link</>
            }
          </button>
          <ReportInfo reportKey="eventosAsignados" />
          <button className="reports-btn-back" type="button" onClick={onClose} title="Volver a la selección de reportes">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" /></svg>
            <span>Volver a Reportes</span>
          </button>
        </div>
      </div>

      <div className="reports-page-body">
        {/* ── Hero + Toolbar ─────────────────────────────────────────── */}
        <section className="reports-hero-panel" style={sectionStyle}>
          <div className="reports-section-intro">
            <div>
              <span className="reports-eyebrow">Flujo comercial de asignaciones</span>
              <h3 className="reports-section-title">Fechas de asignación y tiempo de respuesta</h3>
              <p className="reports-section-text">
                Análisis de los eventos del flujo comercial, agrupados por vendedor y estado. La fecha de asignación
                se considera <code>asignado_en</code> cuando existe; para posibles ventas anteriores al 2026-08-28 se usa
                <code> creado_en</code> como proxy.
              </p>
            </div>
          </div>

          <MobileCollapsibleFilters
            title="Filtros"
            summary={`${fromDate || '—'} → ${toDate || '—'}`}
            activeCount={vendorSel.size + estadoSel.size}
          >
          <div className="reports-toolbar" style={{ gap: '16px', padding: '16px 20px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <label className="field" style={{ flex: '0 0 148px', marginBottom: 0 }}>
              <span>Desde</span>
              <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} />
            </label>
            <label className="field" style={{ flex: '0 0 148px', marginBottom: 0 }}>
              <span>Hasta</span>
              <input type="date" value={toDate} onChange={e => setToDate(e.target.value)} />
            </label>
            <div style={{ flex: '0 0 260px' }}>
              <MultiSelect
                selected={vendorSel}
                onChange={setVendorSel}
                options={vendors}
                placeholder="Vendedor"
                emptyLabel="Todos los vendedores"
                searchable
              />
            </div>
            <div style={{ flex: '0 0 220px' }}>
              <MultiSelect
                selected={estadoSel}
                onChange={setEstadoSel}
                options={estadoOptions}
                placeholder="Estado"
                emptyLabel="Todos los estados"
              />
            </div>
            <label className="field" style={{ flex: '0 0 110px', marginBottom: 0 }}>
              <span>Sin seguimiento (días)</span>
              <input
                type="number" min={1} max={60}
                value={staleDays}
                onChange={e => setStaleDays(Math.max(1, parseInt(e.target.value, 10) || STALE_DAYS))}
              />
            </label>
            <button type="button" className="btnPrimary" onClick={handleReset} style={{ height: '36px' }}>
              Mes Actual
            </button>

            <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px', alignItems: 'center' }}>
              <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}>
                <ListFilter size={13} strokeWidth={2.3} />
                <strong style={{ color: '#0f172a' }}>{kpis.total}</strong> en rango
              </span>
              <button
                type="button"
                className="reports-btn-pdf"
                onClick={handleExportPDF}
                disabled={pdfLoading}
              >
                {pdfLoading
                  ? <Loader2 size={14} strokeWidth={2.4} className="reports-ea-spin" />
                  : <FileText size={14} strokeWidth={2.4} />
                }
                <span>{pdfLoading ? 'Generando PDF…' : 'Exportar PDF'}</span>
              </button>
            </div>
          </div>
          </MobileCollapsibleFilters>
        </section>

        {/* ── KPI strip ─────────────────────────────────────────────── */}
        <div className="reports-mobile-kpi-2x2" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px' }}>
          <KpiCard icon={BarChart3}    label="Total asignados"   value={kpis.total}                                                          sub={`${kpis.conVendedor} con vendedor · ${kpis.sinVendedor} sin asignar`}     color="#0d9488" desc={KPI_META.total.desc}       calc={KPI_META.total.calc} />
          <KpiCard icon={CheckCircle}  label="Tasa de cierre"    value={kpis.cerrados ? `${Math.round(kpis.tasaCierre * 100)}%` : '—'}        sub={`${kpis.ganadas || 0} ganadas de ${kpis.cerrados || 0} cerradas`}          color="#10b981" desc={KPI_META.tasaCierre.desc}  calc={KPI_META.tasaCierre.calc} />
          <KpiCard icon={Clock}        label="Respuesta prom."   value={kpis.promedioRespuestaMs !== null ? formatDuration(kpis.promedioRespuestaMs) : '—'} sub={kpis.medianaRespuestaMs !== null ? `mediana ${formatDuration(kpis.medianaRespuestaMs)}` : 'sin datos'} color="#3b82f6" desc={KPI_META.respuestaProm.desc} calc={KPI_META.respuestaProm.calc} />
          <KpiCard icon={TrendingUp}   label="90% respondido en" value={kpis.p90RespuestaMs !== null ? formatDuration(kpis.p90RespuestaMs) : '—'} sub={kpis.p75RespuestaMs !== null ? `p75: ${formatDuration(kpis.p75RespuestaMs)}` : 'percentil 90'} color="#f59e0b" desc={KPI_META.p90.desc} calc={KPI_META.p90.calc} />
          <KpiCard icon={Users}        label="PAX"               value={kpis.paxTotal.toLocaleString('en-US')}                              sub={`promedio ${Math.round(kpis.paxAvg)}`}                                    color="#8b5cf6" desc={KPI_META.pax.desc} calc={KPI_META.pax.calc} />
          <KpiCard icon={Calendar}     label="Días hasta evento" value={kpis.diasHastaEvento !== null ? `${Math.round(kpis.diasHastaEvento)} d` : '—'} sub="mediana"                                            color="#0ea5e9" desc={KPI_META.diasHastaEvento.desc} calc={KPI_META.diasHastaEvento.calc} />
          <KpiCard icon={Rocket}       label="Velocidad de cierre" value={kpis.velocidadCierreMs !== null ? `${(kpis.velocidadCierreMs / DAYS_MS).toFixed(1)} d` : '—'} sub="asignado → ganada/perdida" color="#ec4899" desc={KPI_META.velocidadCierre.desc} calc={KPI_META.velocidadCierre.calc} />
          <KpiCard icon={AlertTriangle} label={'Posibles ventas\nsin seguimiento'} value={kpis.staleCount}                                  sub={`≥ ${staleDays} días sin seguimiento`}                                    color="#f97316" desc={KPI_META.stale.desc} calc={KPI_META.stale.calc} />
          <KpiCard icon={Eye}          label="Huérfanos"         value={`${Math.round(kpis.pctHuérfanos * 100)}%`}                           sub="sin 1er seguimiento >24h"                                                color="#ef4444" desc={KPI_META.huerfanos.desc} calc={KPI_META.huerfanos.calc} />
          <KpiCard icon={Repeat}       label="Recurrentes"       value={kpis.recurrentes}                                                    sub="cliente con >1 posible venta"                                            color="#14b8a6" desc={KPI_META.recurrentes.desc} calc={KPI_META.recurrentes.calc} />
        </div>

        {/* ── Storytelling ──────────────────────────────────────────── */}
        <div className="reports-storytelling-card" style={sectionStyle}>
          <p className="reports-story-text" style={{ margin: 0, lineHeight: 1.7 }}>{story}</p>
        </div>

        {/* ── Gráfico 1: Distribución por estado × vendedor ──────────── */}
        <section className="reports-hero-panel" style={sectionStyle}>
          <div className="reports-section-intro">
            <div>
              <span className="reports-eyebrow">Distribución por vendedor</span>
              <h3 className="reports-section-title">Eventos por estado × Vendedor</h3>
              <p className="reports-section-text">
                Una fila por vendedor. Click en un segmento para filtrar la tabla detallada por ese estado.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '14px', fontSize: '10px', fontWeight: 700, color: '#64748b', alignItems: 'center', flexWrap: 'wrap' }}>
              {ESTADOS.map(s => (
                <span key={s.key} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ width: 10, height: 10, borderRadius: 3, background: s.color, display: 'inline-block' }} />
                  {s.label}
                </span>
              ))}
            </div>
          </div>

          {byVendorEstado.length === 0 ? (
            <EmptyHint text="Sin datos en el rango seleccionado" />
          ) : (
            <VendorBars
              rows={byVendorEstado}
              onSegmentClick={(estado) => {
                setTableStatus(prev => {
                  const next = new Set(prev);
                  if (next.has(estado)) next.delete(estado);
                  else next.add(estado);
                  return next;
                });
              }}
              activeEstados={tableStatus}
            />
          )}
        </section>

        {/* ── Gráfico 2: Serie temporal ──────────────────────────────── */}
        <section className="reports-hero-panel" style={sectionStyle}>
          <div className="reports-section-intro">
            <div>
              <span className="reports-eyebrow">Serie temporal</span>
              <h3 className="reports-section-title">Asignaciones en el tiempo</h3>
              <p className="reports-section-text">
                Barras: cantidad de eventos asignados por bucket. Línea punteada: tiempo de respuesta promedio del bucket.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
              {[
                { k: 'day',   l: 'Día' },
                { k: 'week',  l: 'Semana' },
                { k: 'month', l: 'Mes' },
              ].map(g => (
                <button key={g.k} type="button" onClick={() => setGranularity(g.k)} style={{
                  fontSize: '10.5px', fontWeight: 800, padding: '5px 10px',
                  borderRadius: '999px', cursor: 'pointer', transition: 'all 0.15s',
                  border: `1.5px solid ${granularity === g.k ? '#0d9488' : '#e2e8f0'}`,
                  background: granularity === g.k ? '#0d9488' : '#ffffff',
                  color: granularity === g.k ? '#ffffff' : '#475569',
                }}>{g.l}</button>
              ))}
              {timeSeries.buckets.length > 0 && <span className="reports-swipe-hint">Desliza ↔</span>}
            </div>
          </div>

          {timeSeries.buckets.length === 0 ? (
            <EmptyHint text="Sin datos en el rango" />
          ) : (
            <TimeSeriesChart
              buckets={timeSeries.buckets}
              hovered={hoveredTime}
              setHovered={setHoveredTime}
            />
          )}
        </section>

        {/* ── Gráfico 3: Embudo ─────────────────────────────────────── */}
        <section className="reports-hero-panel" style={sectionStyle}>
          <div className="reports-section-intro">
            <div>
              <span className="reports-eyebrow">Embudo de conversión</span>
              <h3 className="reports-section-title">Asignado → Ganada</h3>
              <p className="reports-section-text">Visualiza cuántas asignaciones progresaron por cada etapa del flujo comercial.</p>
            </div>
          </div>
          <FunnelChart stages={funnel} />
        </section>

        {/* ── Gráfico 4: Mapa de calor día×hora ────────────────────── */}
        <section className="reports-hero-panel" style={sectionStyle}>
          <div className="reports-section-intro">
            <div>
              <span className="reports-eyebrow">Patrón de carga</span>
              <h3 className="reports-section-title">Mapa de calor: día × hora de asignación</h3>
              <p className="reports-section-text">Detecta los momentos de mayor actividad de asignaciones. Pasa el mouse sobre cada celda para ver el detalle.</p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '10px', color: '#94a3b8', fontWeight: 700 }}>
              <span>Máximo: <strong style={{ color: '#0f172a' }}>{heatmap.max}</strong></span>
              <span className="reports-swipe-hint">Desliza ↔</span>
            </div>
          </div>
          <HeatmapChart matrix={heatmap.matrix} max={heatmap.max} hovered={hoveredHeat} setHovered={setHoveredHeat} />
        </section>

        {/* ── Top-N (Salones / Servicios / Vendedores) ────────────────── */}
        <section className="reports-hero-panel" style={sectionStyle}>
          <div className="reports-section-intro">
            <div>
              <span className="reports-eyebrow">Los 5 más frecuentes</span>
              <h3 className="reports-section-title">Salones, servicios y vendedores más frecuentes</h3>
              <p className="reports-section-text">Distribución de la demanda del flujo comercial en el rango seleccionado.</p>
            </div>
          </div>
          <div className="reports-mobile-stack" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
            <TopList title="Salones"    items={topN.salones}    total={filtered.length} Icon={Filter} />
            <TopList title="Servicios"  items={topN.servicios}  total={filtered.length} Icon={ListFilter} />
            <TopList
              title="Vendedores"
              items={topN.vendedores.map(v => ({ name: v.name, count: v.total }))}
              total={filtered.length}
              Icon={Users}
            />
          </div>
        </section>

        {/* ── PAX buckets ────────────────────────────────────────────── */}
        <section className="reports-hero-panel" style={sectionStyle}>
          <div className="reports-section-intro">
            <div>
              <span className="reports-eyebrow">Distribución PAX</span>
              <h3 className="reports-section-title">Tamaño de los eventos asignados</h3>
              <p className="reports-section-text">Cantidad de eventos en cada bucket de PAX.</p>
            </div>
          </div>
          <PaxBucketsChart leads={filtered} />
        </section>

        {/* ── Leads sin seguimiento ──────────────────────────────── */}
        {staleLeads.length > 0 && (
          <section className="reports-hero-panel" style={sectionStyle}>
            <div className="reports-section-intro">
              <div>
                <span className="reports-eyebrow">Acción requerida</span>
                <h3 className="reports-section-title">Posibles ventas sin seguimiento · ≥ {staleDays} días</h3>
                <p className="reports-section-text">Posibles ventas activas con seguimiento vencido. Click en una fila para abrir el detalle.</p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '10px', color: '#94a3b8', fontWeight: 700 }}>
                <span>Mostrando <strong style={{ color: '#0f172a' }}>{staleLeads.length}</strong> de <strong>{kpis.staleCount}</strong></span>
                <span className="reports-swipe-hint">Desliza ↔</span>
              </div>
            </div>
            <StaleList leads={staleLeads} onClick={(id) => navigate(`/posibles-ventas?focus=${id}`)} />
          </section>
        )}

        {/* ── Tabla detallada ───────────────────────────────────────── */}
        <section className="reports-hero-panel" style={sectionStyle}>
          <div className="reports-section-intro">
            <div>
              <span className="reports-eyebrow">Detalle</span>
              <h3 className="reports-section-title">Tabla detallada de asignaciones</h3>
              <p className="reports-section-text">Click en una fila para abrir la posible venta en el módulo operativo.</p>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              {tableStatus.size > 0 && (
                <button type="button" onClick={() => setTableStatus(new Set())} style={{
                  fontSize: '10.5px', fontWeight: 800, padding: '5px 10px',
                  borderRadius: '999px', cursor: 'pointer',
                  border: '1.5px solid #ef4444', background: '#fef2f2', color: '#b91c1c',
                }}>
                  Quitar filtro estado ({tableStatus.size})
                </button>
              )}
              <div
                className="reports-section-search"
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px',
                  padding: '6px 12px',
                  border: '1.5px solid #e2e8f0', borderRadius: '20px',
                  background: '#ffffff',
                  boxShadow: '0 1px 3px #00000008',
                  minWidth: '280px', transition: 'border-color 0.15s, box-shadow 0.15s',
                }}
                onFocus={(e) => { e.currentTarget.style.borderColor = '#0d9488'; e.currentTarget.style.boxShadow = '0 0 0 2px #0d948830'; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = '#e2e8f0'; e.currentTarget.style.boxShadow = '0 1px 3px #00000008'; }}
              >
                <Search size={14} strokeWidth={2.3} style={{ color: '#94a3b8', flexShrink: 0 }} />
                <input
                  type="text"
                  placeholder="Buscar cliente, vendedor, salón, servicio, nota…"
                  value={tableSearch}
                  onChange={e => setTableSearch(e.target.value)}
                  style={{
                    flex: 1, minWidth: 0, border: 'none', outline: 'none',
                    background: 'transparent', color: '#0f172a', fontSize: '12px', padding: 0,
                  }}
                />
                {tableSearch && (
                  <button type="button" onClick={() => setTableSearch('')} aria-label="Limpiar búsqueda" style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    width: 18, height: 18, padding: 0, border: 'none', borderRadius: '50%',
                    background: '#e2e8f0', color: '#64748b', cursor: 'pointer',
                  }}>×</button>
                )}
              </div>
            </div>
          </div>

          <div className="reports-table-wrap reports-desktop-table-wrap" style={{ maxHeight: '520px', overflow: 'auto' }}>
            <table className="reports-table" style={{ minWidth: '1100px' }}>
              <thead>
                <tr>
                  <Th label="Fecha Asignación" sortKey="asignadoEn" sortIcon={sortIcon} onSort={onSort} />
                  <Th label="Cliente" sortKey="cliente" sortIcon={sortIcon} onSort={onSort} />
                  <Th label="Vendedor" sortKey="vendedor" sortIcon={sortIcon} onSort={onSort} />
                  <Th label="Estado" sortKey="estado" sortIcon={sortIcon} onSort={onSort} />
                  <Th label="Tiempo de primera respuesta" sortKey="respuesta" sortIcon={sortIcon} onSort={onSort} />
                  <Th label="PAX" sortKey="pax" sortIcon={sortIcon} onSort={onSort} />
                  <Th label="Días → Evento" sortKey="diasEvento" sortIcon={sortIcon} onSort={onSort} />
                  <th>Último seguimiento</th>
                  <th>Recurrente</th>
                </tr>
              </thead>
              <tbody>
                {tableFiltered.length === 0 ? (
                  <tr><td colSpan={9} style={{ textAlign: 'center', color: '#94a3b8', padding: '24px' }}>
                    {filtered.length === 0 ? 'Sin datos en el rango' : 'Sin coincidencias para la búsqueda'}
                  </td></tr>
                ) : tableFiltered.slice(0, 200).map(l => {
                  const { date: asignado, isFallback } = getAssignmentDate(l);
                  const resp = getResponseMs(l);
                  const bucket = bucketOf(resp);
                  const diasEv = (() => {
                    const ev = parseDateSafe(l.fechaEvento);
                    if (!ev || !asignado) return null;
                    return Math.round((ev.getTime() - asignado.getTime()) / DAYS_MS);
                  })();
                  const isRec = recurrentSet.has(String(l.id));
                  return (
                    <tr key={l.id} onClick={() => navigate(`/posibles-ventas?focus=${l.id}`)} style={{ cursor: 'pointer' }}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{ fontSize: '11.5px' }}>{asignado ? formatDate(asignado) : '—'}</span>
                          {isFallback && (
                            <span title="Prospecto histórico: usando creado_en como fecha de asignación" style={{ display: 'inline-flex', color: '#94a3b8' }}>
                              <History size={12} strokeWidth={2.3} />
                            </span>
                          )}
                        </div>
                      </td>
                      <td><strong>{l.nombreCliente || '—'}</strong></td>
                      <td>
                        <div style={{ fontSize: '11.5px', fontWeight: 600 }}>{l.vendedorNombre || <span style={{ color: '#d97706' }}>Sin asignar</span>}</div>
                        {l.tomadoPorOtro && l.atendidoPorNombre && (
                          <div style={{
                            fontSize: '10px', color: '#0369a1', fontWeight: 700,
                            marginTop: '2px', background: '#e0f2fe', padding: '1px 5px',
                            borderRadius: '4px', border: '1px solid #bae6fd', width: 'fit-content'
                          }}>
                            Reserva atendida por: {l.atendidoPorNombre}
                          </div>
                        )}
                        <div style={{ fontSize: '9.5px', color: '#94a3b8', marginTop: '1px' }}>{l.creadoPorNombre ? `por ${l.creadoPorNombre}` : ''}</div>
                      </td>
                      <td><EstadoPill estado={l.estado} /></td>
                      <td>
                        <span style={{
                          fontSize: '10.5px', fontWeight: 800,
                          padding: '3px 8px', borderRadius: '999px',
                          background: `${bucket.color}18`,
                          border: `1px solid ${bucket.color}40`,
                          color: bucket.color,
                        }}>{bucket.label}</span>
                      </td>
                      <td style={{ fontSize: '11.5px', fontWeight: 600 }}>{l.pax || '—'}</td>
                      <td style={{ fontSize: '11.5px', color: diasEv !== null && diasEv < 7 ? '#ef4444' : '#0f172a', fontWeight: diasEv !== null && diasEv < 7 ? 800 : 500 }}>
                        {diasEv !== null ? `${diasEv} d` : '—'}
                      </td>
                      <td style={{ fontSize: '10.5px', color: '#475569' }}>{l.ultimoSeguimientoEn ? formatDate(l.ultimoSeguimientoEn) : '—'}</td>
                      <td>{isRec ? <span style={{ fontSize: '10.5px', fontWeight: 800, padding: '2px 6px', borderRadius: '999px', background: '#14b8a618', border: '1px solid #14b8a640', color: '#0f766e' }}>Recurrente</span> : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Vista Tarjetas Ejecutivas en Móvil */}
          <div className="reports-mobile-cards reports-mobile-cards--flush">
            {tableFiltered.length === 0 ? (
              <div style={{
                textAlign: 'center', color: '#64748b', padding: '18px 14px', fontSize: '12.5px', fontWeight: 700,
                background: '#f8fafc', border: '1.5px dashed #cbd5e1', borderRadius: '12px',
              }}>
                {filtered.length === 0 ? 'Sin datos en el rango' : 'Sin coincidencias para la búsqueda'}
              </div>
            ) : tableFiltered.slice(0, 100).map((l) => {
              const { date: asignado } = getAssignmentDate(l);
              const resp = getResponseMs(l);
              const bucket = bucketOf(resp);
              const ev = parseDateSafe(l.fechaEvento);
              const diasEv = ev && asignado ? Math.round((ev.getTime() - asignado.getTime()) / DAYS_MS) : null;
              const isRec = recurrentSet.has(String(l.id));
              return (
                <div
                  key={`mob-${l.id}`}
                  className="reports-mobile-card"
                  onClick={() => navigate(`/posibles-ventas?focus=${l.id}`)}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="reports-mobile-card__top">
                    <div className="reports-mobile-card__badges">
                      <EstadoPill estado={l.estado} />
                      <span style={{
                        fontSize: '10px', fontWeight: 800, padding: '2px 7px', borderRadius: '999px',
                        background: `${bucket.color}18`, border: `1px solid ${bucket.color}40`, color: bucket.color,
                      }}>
                        {bucket.label}
                      </span>
                      {isRec && <span className="reports-mobile-card__pill is-emerald">Recurrente</span>}
                    </div>
                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', flexShrink: 0 }}>
                      {l.pax ? `${l.pax} PAX` : '—'}
                    </span>
                  </div>

                  <div>
                    <div className="reports-mobile-card__title">{l.nombreCliente || '—'}</div>
                    <div className="reports-mobile-card__sub">
                      Vendedor: {l.vendedorNombre || 'Sin asignar'}
                    </div>
                  </div>

                  <div className="reports-mobile-card__meta-grid">
                    <div className="reports-mobile-card__meta-item">
                      <span className="reports-mobile-card__meta-label">Asignado</span>
                      <span className="reports-mobile-card__meta-val">{asignado ? formatDate(asignado) : '—'}</span>
                    </div>
                    <div className="reports-mobile-card__meta-item">
                      <span className="reports-mobile-card__meta-label">Días → Evento</span>
                      <span className="reports-mobile-card__meta-val" style={{ color: diasEv !== null && diasEv < 7 ? '#ef4444' : '#334155' }}>
                        {diasEv !== null ? `${diasEv} d` : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {tableFiltered.length > 200 && (
            <div style={{ fontSize: '10.5px', color: '#94a3b8', fontWeight: 700, textAlign: 'center', padding: '8px' }}>
              Mostrando las primeras 200 filas. Usá los filtros o exportá a CSV para ver todas.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

// ─── Componentes auxiliares (locales al archivo) ────────────────────────

