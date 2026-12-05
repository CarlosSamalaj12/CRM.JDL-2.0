import { useEffect, useMemo, useState } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import {
  Trophy,
  Building2,
  Calendar,
  Filter
} from 'lucide-react';
import api from '../../services/api';
import { loadState as loadCrmState } from '../../services/stateService';
import { STATUS_META } from '../calendar/constants';
import { getEventSeriesFinancialMeta, getQuoteFinancialAmounts } from './components/eventSeriesUtils';
import ReportInfo from './components/ReportInfo';
import MobileCollapsibleFilters from './components/MobileCollapsibleFilters';
import {
  normalizeText,
  resolveEventCompany,
  resolveEventContact
} from './institucion/institucionUtils';
import InstitucionRankingTab from './institucion/InstitucionRankingTab';
import InstitucionProfileTab from './institucion/InstitucionProfileTab';

// ─── Componente Principal ───
export default function ReportsInstitucion({ onClose }) {
  const navigate = useNavigate();
  const outletContext = useOutletContext();
  const events = useMemo(() => outletContext?.events || [], [outletContext?.events]);
  const users = useMemo(() => outletContext?.users || [], [outletContext?.users]);

  const currentYear = String(new Date().getFullYear());

  // ── Estados de Control & Filtros ──
  const [activeTab, setActiveTab] = useState('ranking'); // 'ranking' | 'institucion'
  const [timePreset, setTimePreset] = useState('year'); // 'year' | 'last12' | 'all' | 'custom'
  const [statusScope, setStatusScope] = useState('confirmed'); // 'confirmed' | 'pipeline' | 'all'
  const [fromDate, setFromDate] = useState(`${currentYear}-01-01`);
  const [toDate, setToDate] = useState(`${currentYear}-12-31`);

  // Búsqueda y ordenamiento en ranking
  const [rankingSearch, setRankingSearch] = useState('');
  const [sortField, setSortField] = useState('total'); // 'total' | 'events' | 'pax' | 'ticket' | 'lastVisit' | 'name'
  const [sortDir, setSortDir] = useState('desc'); // 'asc' | 'desc'

  // Empresa seleccionada para la Ficha Institucional
  const [selectedCompanyToken, setSelectedCompanyToken] = useState('all');

  // Datos externos (Catálogo de empresas y servicios)
  const [companies, setCompanies] = useState([]);
  const [catalogServices, setCatalogServices] = useState([]);
  const [menuRankings, setMenuRankings] = useState(null);
  const [menuLoading, setMenuLoading] = useState(false);

  useEffect(() => {
    let mounted = true;
    loadCrmState()
      .then((response) => {
        if (!mounted) return;
        setCompanies(Array.isArray(response?.companies) ? response.companies : []);
        setCatalogServices(Array.isArray(response?.services) ? response.services : []);
      })
      .catch(() => {
        if (mounted) { setCompanies([]); setCatalogServices([]); }
      });
    return () => { mounted = false; };
  }, []);

  // ── Manejo de Períodos Rápidos ──
  const handlePresetChange = (preset) => {
    setTimePreset(preset);
    const now = new Date();
    if (preset === 'year') {
      setFromDate(`${now.getFullYear()}-01-01`);
      setToDate(`${now.getFullYear()}-12-31`);
    } else if (preset === 'last12') {
      const past = new Date();
      past.setFullYear(now.getFullYear() - 1);
      setFromDate(past.toISOString().slice(0, 10));
      setToDate(now.toISOString().slice(0, 10));
    } else if (preset === 'all') {
      setFromDate('');
      setToDate('');
    }
  };

  // ── Normalización de Filas de Reservas (Canónico: Deduplicación → FinancialMeta) ──
  const allReservationRows = useMemo(() => {
    const seen = new Set();
    const output = [];

    for (const event of events || []) {
      const reservationKey = String(event.groupId || event.id || '');
      if (reservationKey && seen.has(reservationKey)) continue;
      if (reservationKey) seen.add(reservationKey);

      const financialMeta = getEventSeriesFinancialMeta(event, events);
      const primary = financialMeta.primaryEvent || event;
      const quote = primary?.quote || event?.quote || {};

      const startDate = String(financialMeta.startDate || primary?.eventDateStart || primary?.date || event?.date || '').trim();
      const endDate = String(financialMeta.endDate || primary?.eventDateEnd || primary?.endDate || startDate).trim();

      const salones = financialMeta.salones && financialMeta.salones.length ? financialMeta.salones : [financialMeta.mainSalon || primary?.salon || event?.salon || ''];
      const seller = users.find((user) => String(user.id || '') === String(primary?.userId || event?.userId || ''));

      // Resolución de empresa y encargado (libre de contaminación por plantillas clonadas)
      const compInfo = resolveEventCompany(companies, quote, event, primary);
      const contactInfo = resolveEventContact(quote, event, primary, compInfo.matchedCompany);

      const finAmounts = getQuoteFinancialAmounts(quote);
      const total = finAmounts.totalGtq;
      const advancesList = Array.isArray(quote.advances) ? quote.advances : [];
      const rawAdvancesSum = advancesList.reduce((sum, adv) => sum + Math.max(0, Number(adv.amount || 0)), 0);
      const advancesSum = finAmounts.isUsd ? Math.round(rawAdvancesSum * finAmounts.exchangeRate * 100) / 100 : rawAdvancesSum;

      output.push({
        id: primary?.id || event?.id || reservationKey,
        primaryId: primary?.id || event?.id || '',
        reservationKey,
        companyToken: compInfo.companyToken,
        companyId: compInfo.companyId,
        companyName: compInfo.companyName,
        companyRaw: compInfo.matchedCompany || null,
        nit: compInfo.nit,
        contact: contactInfo.contact,
        contactPhone: contactInfo.contactPhone,
        contactEmail: contactInfo.contactEmail,
        status: primary?.status || event?.status || 'Sin estado',
        statusColor: STATUS_META[primary?.status || event?.status]?.color || '#64748b',
        name: primary?.name || event?.name || 'Evento sin nombre',
        eventDate: startDate,
        endDate,
        schedule: `${financialMeta.startTime || primary?.startTime || ''} - ${financialMeta.endTime || primary?.endTime || ''}`.trim(),
        salon: salones.filter(Boolean).join(', ') || 'Sin salón',
        userName: seller?.fullName || seller?.name || 'Sin asignar',
        pax: Number(primary?.pax || event?.pax || quote.people || 0),
        total,
        rawTotal: finAmounts.rawTotal,
        isUsd: finAmounts.isUsd,
        exchangeRate: finAmounts.exchangeRate,
        subtotal: finAmounts.subtotalGtq,
        advances: advancesList,
        advancesSum,
        pendingAmount: Math.max(0, total - advancesSum),
        items: Array.isArray(quote.items) ? quote.items : [],
        lastVisit: endDate || startDate || '',
      });
    }

    return output;
  }, [events, users, companies]);

  // ── Filtrado Global por Fechas y Alcance de Estado ──
  const filteredRows = useMemo(() => {
    return allReservationRows.filter((row) => {
      // Filtro de fecha
      if (fromDate && row.eventDate && row.eventDate < fromDate) return false;
      if (toDate && row.eventDate && row.eventDate > toDate) return false;

      // Filtro de estado
      if (statusScope === 'confirmed') {
        if (row.status !== 'Confirmado' && row.status !== 'Realizado') return false;
      } else if (statusScope === 'pipeline') {
        const pipelineStatuses = ['Confirmado', 'Realizado', 'Pre reserva', '1er Cotizacion', 'Seguimiento', 'Lista de Espera'];
        if (!pipelineStatuses.includes(row.status)) return false;
      }
      return true;
    });
  }, [allReservationRows, fromDate, toDate, statusScope]);

  // ── Agrupación y Cálculo del Ranking de Empresas ──
  const companyRanking = useMemo(() => {
    const map = new Map();

    filteredRows.forEach((row) => {
      // Ignorar eventos sin nombre de empresa si son exclusivamente anónimos
      if (row.companyToken === 'none') return;

      const current = map.get(row.companyToken) || {
        companyToken: row.companyToken,
        companyName: row.companyName,
        nit: row.nit,
        contact: row.contact,
        contactPhone: row.contactPhone,
        contactEmail: row.contactEmail,
        eventsCount: 0,
        confirmedCount: 0,
        totalAmount: 0,
        advancesAmount: 0,
        pendingAmount: 0,
        totalPax: 0,
        lastVisit: '',
        salonsFreq: new Map(),
        events: [],
      };

      current.eventsCount += 1;
      if (row.status === 'Confirmado' || row.status === 'Realizado') {
        current.confirmedCount += 1;
      }
      current.totalAmount += row.total;
      current.advancesAmount += row.advancesSum;
      current.pendingAmount += row.pendingAmount;
      current.totalPax += row.pax;

      if (!current.lastVisit || String(row.lastVisit).localeCompare(current.lastVisit) > 0) {
        current.lastVisit = row.lastVisit;
      }

      if (row.nit && !current.nit) current.nit = row.nit;
      if (row.contact && !current.contact) current.contact = row.contact;
      if (row.contactPhone && !current.contactPhone) current.contactPhone = row.contactPhone;

      row.salon.split(',').map((s) => s.trim()).filter(Boolean).forEach((s) => {
        current.salonsFreq.set(s, (current.salonsFreq.get(s) || 0) + 1);
      });

      current.events.push(row);
      map.set(row.companyToken, current);
    });

    const list = Array.from(map.values()).map((comp) => ({
      ...comp,
      avgTicket: comp.eventsCount > 0 ? comp.totalAmount / comp.eventsCount : 0,
    }));

    // Ordenamiento
    list.sort((a, b) => {
      let valA = a[sortField];
      let valB = b[sortField];

      if (sortField === 'total') { valA = a.totalAmount; valB = b.totalAmount; }
      if (sortField === 'events') { valA = a.eventsCount; valB = b.eventsCount; }
      if (sortField === 'pax') { valA = a.totalPax; valB = b.totalPax; }
      if (sortField === 'ticket') { valA = a.avgTicket; valB = b.avgTicket; }
      if (sortField === 'lastVisit') { valA = a.lastVisit; valB = b.lastVisit; }
      if (sortField === 'name') { valA = a.companyName; valB = b.companyName; }

      if (typeof valA === 'string') {
        return sortDir === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return sortDir === 'asc' ? (valA || 0) - (valB || 0) : (valB || 0) - (valA || 0);
    });

    return list.map((item, index) => ({ ...item, rank: index + 1 }));
  }, [filteredRows, sortField, sortDir]);

  // Ranking filtrado por buscador
  const filteredRanking = useMemo(() => {
    if (!rankingSearch.trim()) return companyRanking;
    const term = normalizeText(rankingSearch);
    return companyRanking.filter((item) => (
      normalizeText(item.companyName).includes(term) ||
      normalizeText(item.contact).includes(term) ||
      normalizeText(item.nit).includes(term) ||
      normalizeText(item.contactEmail).includes(term)
    ));
  }, [companyRanking, rankingSearch]);

  // Podio Top 3
  const podiumTop3 = useMemo(() => companyRanking.slice(0, 3), [companyRanking]);

  // Macro KPIs para el tab de Ranking
  const macroKpis = useMemo(() => {
    const totalCompanies = companyRanking.length;
    const totalPortfolio = companyRanking.reduce((sum, c) => sum + c.totalAmount, 0);
    const totalPaxPortfolio = companyRanking.reduce((sum, c) => sum + c.totalPax, 0);
    const totalEventsPortfolio = companyRanking.reduce((sum, c) => sum + c.eventsCount, 0);
    const leader = companyRanking[0] || null;

    return { totalCompanies, totalPortfolio, totalPaxPortfolio, totalEventsPortfolio, leader };
  }, [companyRanking]);

  // ── Datos para la Ficha Institucional (Empresa Seleccionada) ──
  const selectedCompanyRows = useMemo(() => {
    if (selectedCompanyToken === 'all') return filteredRows;
    return filteredRows.filter((r) => r.companyToken === selectedCompanyToken);
  }, [filteredRows, selectedCompanyToken]);

  const selectedCompanyInfo = useMemo(() => {
    if (selectedCompanyToken === 'all') return null;
    return companyRanking.find((c) => c.companyToken === selectedCompanyToken)
      || allReservationRows.find((r) => r.companyToken === selectedCompanyToken)
      || null;
  }, [companyRanking, allReservationRows, selectedCompanyToken]);

  // Tendencia mensual para la Ficha Institucional
  const monthlyTrendData = useMemo(() => {
    const map = new Map();
    selectedCompanyRows.forEach((r) => {
      const key = r.eventDate ? r.eventDate.slice(0, 7) : 'Sin fecha';
      const current = map.get(key) || { label: key, count: 0, amount: 0 };
      current.count += 1;
      current.amount += r.total;
      map.set(key, current);
    });
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [selectedCompanyRows]);

  // Estados de reservas para Donut Chart
  const statusDistribution = useMemo(() => {
    const map = new Map();
    selectedCompanyRows.forEach((r) => {
      const label = r.status || 'Sin estado';
      const color = STATUS_META[label]?.color || '#64748b';
      const current = map.get(label) || { label, color, count: 0 };
      current.count += 1;
      map.set(label, current);
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [selectedCompanyRows]);

  // Salones preferidos
  const salonRankingData = useMemo(() => {
    const map = new Map();
    selectedCompanyRows.forEach((r) => {
      r.salon.split(',').map((s) => s.trim()).filter(Boolean).forEach((salon) => {
        const current = map.get(salon) || { label: salon, count: 0, color: '#2563eb' };
        current.count += 1;
        map.set(salon, current);
      });
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count).slice(0, 7);
  }, [selectedCompanyRows]);

  // Subcategorías de servicios
  const subcategoryRankingData = useMemo(() => {
    const map = new Map();
    selectedCompanyRows.forEach((r) => {
      r.items.forEach((it) => {
        const service = catalogServices.find((s) => String(s.id) === String(it.serviceId));
        const subcat = service?.subcategory || '';
        if (!subcat) return;
        const current = map.get(subcat) || { label: subcat, count: 0, amount: 0, color: '#10b981' };
        current.count += Number(it.qty || 1);
        current.amount += Number(it.qty || 1) * Number(it.price || 0);
        map.set(subcat, current);
      });
    });
    return Array.from(map.values()).sort((a, b) => b.amount - a.amount).slice(0, 7);
  }, [selectedCompanyRows, catalogServices]);

  // Menú más pedido (llamado API autenticado)
  useEffect(() => {
    if (!selectedCompanyRows.length) { setMenuRankings(null); return; }
    const eventIds = Array.from(new Set(selectedCompanyRows.map((r) => r.id).filter(Boolean)));
    if (!eventIds.length) { setMenuRankings(null); return; }
    let cancelled = false;
    setMenuLoading(true);
    api.get('/api/reportes/menu-items', { ids: eventIds.join(',') })
      .then((data) => {
        if (!cancelled) {
          setMenuRankings(data && typeof data === 'object' ? data : null);
          setMenuLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMenuRankings(null);
          setMenuLoading(false);
        }
      });
    return () => { cancelled = true; };
  }, [selectedCompanyRows]);

  // Encargados con más actividad
  const managersRanking = useMemo(() => {
    const map = new Map();
    selectedCompanyRows.forEach((r) => {
      const contactName = r.contact || 'Sin encargado';
      const current = map.get(contactName) || { label: contactName, count: 0, amount: 0 };
      current.count += 1;
      current.amount += r.total;
      map.set(contactName, current);
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count).slice(0, 6);
  }, [selectedCompanyRows]);

  // Resumen de la Ficha
  const companySummary = useMemo(() => {
    const total = selectedCompanyRows.reduce((acc, r) => acc + r.total, 0);
    const pax = selectedCompanyRows.reduce((acc, r) => acc + r.pax, 0);
    const confirmed = selectedCompanyRows.filter((r) => r.status === 'Confirmado' || r.status === 'Realizado').length;
    const advances = selectedCompanyRows.reduce((acc, r) => acc + r.advancesSum, 0);
    const pending = Math.max(0, total - advances);
    const lastVisit = selectedCompanyRows.map((r) => r.lastVisit).filter(Boolean).sort().pop() || '-';
    return { total, pax, confirmed, advances, pending, lastVisit };
  }, [selectedCompanyRows]);

  // ── Interacciones de Ordenamiento ──
  const toggleSort = (field) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  const openCompanyProfile = (token) => {
    setSelectedCompanyToken(token);
    setActiveTab('institucion');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenReservation = (row) => {
    const targetId = row.primaryId || row.id || row.reservationKey;
    if (!targetId) return;
    onClose?.();
    navigate(`/reserva/${targetId}`);
  };

  const periodLabel = fromDate && toDate ? `${fromDate} al ${toDate}` : fromDate ? `Desde ${fromDate}` : 'Histórico Total';
  const statusLabel = statusScope === 'confirmed' ? 'Confirmados y Realizados' : statusScope === 'pipeline' ? 'Pipeline Activo' : 'Todos los estados';

  return (
    <div className="reports-page-container">
      {/* ── Header Principal ── */}
      <div className="reports-page-header">
        <div className="reports-brand-header">
          <div className="reports-brand-badge">
            <img src="/Oficial_JDL_acua.png" alt="Logo Jardines del Lago" className="reports-brand-logo" />
          </div>
          <div>
            <div className="reports-eyebrow">EMS Reservas | Jardines del Lago</div>
            <div className="reports-title">Reporte por Institución y Ranking Corporativo</div>
            <div className="reports-subtitle">Analítica comercial de clientes corporativos, fidelidad y hábitos de consumo</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <ReportInfo reportKey="institucion" />
          <button className="reports-btn-back" type="button" onClick={() => onClose?.()} title="Volver a la selección de reportes">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Volver a Reportes</span>
          </button>
        </div>
      </div>

      <div className="reports-page-body">
        {/* ── Pestañas de Navegación Superiores ── */}
        <div className="inst-main-tabs-bar">
          <button
            type="button"
            className={`inst-main-tab-btn ${activeTab === 'ranking' ? 'inst-main-tab-btn--active' : ''}`}
            onClick={() => setActiveTab('ranking')}
          >
            <Trophy size={16} strokeWidth={2.2} style={{ color: activeTab === 'ranking' ? '#2563eb' : '#64748b' }} />
            Ranking de Empresas
            <span className="inst-tab-counter-badge">{companyRanking.length}</span>
          </button>
          <button
            type="button"
            className={`inst-main-tab-btn ${activeTab === 'institucion' ? 'inst-main-tab-btn--active' : ''}`}
            onClick={() => setActiveTab('institucion')}
          >
            <Building2 size={16} strokeWidth={2.2} style={{ color: activeTab === 'institucion' ? '#2563eb' : '#64748b' }} />
            Ficha Institucional
            {selectedCompanyInfo && (
              <span className="inst-tab-counter-badge" style={{ background: '#2563eb', color: '#fff' }}>
                {selectedCompanyInfo.companyName.substring(0, 15)}…
              </span>
            )}
          </button>
        </div>

        {/* ── Toolbar de Filtros Globales (Colapsable en móvil) ── */}
        <MobileCollapsibleFilters
          title="Filtros"
          summary={`${fromDate || 'Inicio'} → ${toDate || 'Hoy'} · ${statusScope === 'confirmed' ? 'Confirmados' : statusScope === 'pipeline' ? 'Pipeline' : 'Todos'}`}
          activeCount={(timePreset !== 'year' ? 1 : 0) + (statusScope !== 'confirmed' ? 1 : 0)}
        >
        <section className="reports-hero-panel" style={{ padding: '16px 20px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
            {/* Período Rápido */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                <Calendar size={14} strokeWidth={2.2} style={{ color: '#64748b' }} />
                <span>Período:</span>
              </div>
              <div className="inst-pill-group">
                <button
                  type="button"
                  className={`inst-pill-btn ${timePreset === 'year' ? 'inst-pill-btn--active' : ''}`}
                  onClick={() => handlePresetChange('year')}
                >
                  Este Año ({currentYear})
                </button>
                <button
                  type="button"
                  className={`inst-pill-btn ${timePreset === 'last12' ? 'inst-pill-btn--active' : ''}`}
                  onClick={() => handlePresetChange('last12')}
                >
                  Últimos 12 Meses
                </button>
                <button
                  type="button"
                  className={`inst-pill-btn ${timePreset === 'all' ? 'inst-pill-btn--active' : ''}`}
                  onClick={() => handlePresetChange('all')}
                >
                  Histórico Completo
                </button>
              </div>
            </div>

            {/* Fechas personalizadas con fondo blanco forzado */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#475569' }}>
                Desde:
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => { setFromDate(e.target.value); setTimePreset('custom'); }}
                  className="inst-date-input"
                  style={{ background: '#ffffff', color: '#0f172a', colorScheme: 'light', border: '1px solid #cbd5e1', padding: '6px 10px', borderRadius: '8px', fontSize: '12px', outline: 'none' }}
                />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#475569' }}>
                Hasta:
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => { setToDate(e.target.value); setTimePreset('custom'); }}
                  className="inst-date-input"
                  style={{ background: '#ffffff', color: '#0f172a', colorScheme: 'light', border: '1px solid #cbd5e1', padding: '6px 10px', borderRadius: '8px', fontSize: '12px', outline: 'none' }}
                />
              </label>
            </div>

            {/* Selector de Estado */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                <Filter size={14} strokeWidth={2.2} style={{ color: '#64748b' }} />
                <span>Estados:</span>
              </div>
              <select
                value={statusScope}
                onChange={(e) => setStatusScope(e.target.value)}
                className="inst-select-input"
                style={{ padding: '6px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '12px', fontWeight: 700, background: '#ffffff', color: '#0f172a', colorScheme: 'light' }}
              >
                <option value="confirmed">Confirmados y Realizados (Ventas Reales)</option>
                <option value="pipeline">Pipeline Activo (Cotizaciones + Confirmados)</option>
                <option value="all">Todos los Estados (Sin excepción)</option>
              </select>
            </div>
          </div>
        </section>
        </MobileCollapsibleFilters>


        <InstitucionRankingTab
          activeTab={activeTab}
          macroKpis={macroKpis}
          podiumTop3={podiumTop3}
          openCompanyProfile={openCompanyProfile}
          companyRanking={companyRanking}
          statusDistribution={statusDistribution}
          filteredRows={filteredRows}
          rankingSearch={rankingSearch}
          setRankingSearch={setRankingSearch}
          filteredRanking={filteredRanking}
          periodLabel={periodLabel}
          statusLabel={statusLabel}
          toggleSort={toggleSort}
          sortField={sortField}
          sortDir={sortDir}
        />

        <InstitucionProfileTab
          activeTab={activeTab}
          selectedCompanyInfo={selectedCompanyInfo}
          selectedCompanyToken={selectedCompanyToken}
          setSelectedCompanyToken={setSelectedCompanyToken}
          companyRanking={companyRanking}
          setActiveTab={setActiveTab}
          selectedCompanyRows={selectedCompanyRows}
          companySummary={companySummary}
          monthlyTrendData={monthlyTrendData}
          statusDistribution={statusDistribution}
          salonRankingData={salonRankingData}
          subcategoryRankingData={subcategoryRankingData}
          menuLoading={menuLoading}
          menuRankings={menuRankings}
          managersRanking={managersRanking}
          handleOpenReservation={handleOpenReservation}
          filteredRanking={filteredRanking}
          openCompanyProfile={openCompanyProfile}
        />
      </div>
    </div>
  );
}
