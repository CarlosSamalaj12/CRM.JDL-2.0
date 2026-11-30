import { useState, useMemo, useEffect } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { STATUS_META } from '../calendar/constants';
import ReportInfo from './components/ReportInfo';
import { getEventSeriesFinancialMeta, getQuoteFinancialAmounts } from './components/eventSeriesUtils';
import { getReservationPax, DEFAULT_VISIBLE_COLUMNS, STORAGE_KEY_VENTAS_COLUMNS, COLUMN_DEFINITIONS } from './ventas/ventasUtils';
import { exportVentasExcel, printVentasReport } from './ventas/ventasExportPrint';
import VentasKpiAndFilters from './ventas/VentasKpiAndFilters';
import VentasTableSection from './ventas/VentasTableSection';
import VentasColumnsModal from './ventas/VentasColumnsModal';

export default function ReportsVentas({ onClose }) {
  const { events, users, salones } = useOutletContext();
  const navigate = useNavigate();

  const currentYear = new Date().getFullYear();

  // Lista de vendedores activos
  const sellerUsers = useMemo(() => (users || []).filter(u => {
    const r = String(u.role || u.rol || '').toLowerCase();
    const isActive = u.active !== false;
    return r === 'vendedor' && isActive;
  }).sort((a, b) => (a.fullName || a.name || '').localeCompare(b.fullName || b.name || '')), [users]);

  // Estados de filtros (Multi-selección para Vendedores, Salones y Estados)
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [userFilter, setUserFilter] = useState(new Set());
  const [salonFilter, setSalonFilter] = useState(new Set());
  const [statusFilter, setStatusFilter] = useState(new Set(['Confirmado', 'Pre reserva']));

  // Paginación
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  // Columnas configurables con persistencia en localStorage
  const [visibleColumns, setVisibleColumns] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_VENTAS_COLUMNS);
      if (saved) {
        const parsed = JSON.parse(saved);
        return { ...DEFAULT_VISIBLE_COLUMNS, ...parsed };
      }
    } catch (err) {
      console.error('Error cargando columnas de ventas:', err);
    }
    return DEFAULT_VISIBLE_COLUMNS;
  });
  const [showColModal, setShowColModal] = useState(false);

  // Cerrar modal con tecla Escape
  useEffect(() => {
    if (!showColModal) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowColModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showColModal]);

  const saveColumnPreferences = (nextCols) => {
    setVisibleColumns(nextCols);
    try {
      localStorage.setItem(STORAGE_KEY_VENTAS_COLUMNS, JSON.stringify(nextCols));
    } catch (err) {
      console.error('Error persistiendo columnas de ventas:', err);
    }
  };

  const handleToggleColumn = (key) => {
    const currentActiveCount = Object.values(visibleColumns).filter(Boolean).length;
    // Impedir desactivar la última columna para no dejar la tabla en blanco
    if (visibleColumns[key] && currentActiveCount <= 1) {
      return;
    }
    const next = { ...visibleColumns, [key]: !visibleColumns[key] };
    saveColumnPreferences(next);
  };

  const handleSelectAllColumns = () => {
    const next = {};
    COLUMN_DEFINITIONS.forEach(c => { next[c.key] = true; });
    saveColumnPreferences(next);
  };

  const handleSelectMinimalColumns = () => {
    const next = {
      estado: true,
      cotizacion: false,
      folio: false,
      institucion: true,
      vendedor: false,
      fechas: true,
      salon: false,
      pax: false,
      monto: true,
    };
    saveColumnPreferences(next);
  };

  const handleResetColumns = () => {
    saveColumnPreferences(DEFAULT_VISIBLE_COLUMNS);
  };

  const visibleCount = useMemo(() => {
    return Object.values(visibleColumns).filter(Boolean).length;
  }, [visibleColumns]);

  const totalColumns = COLUMN_DEFINITIONS.length;
  const isAnyHidden = visibleCount < totalColumns;

  // Procesamiento canónico de eventos
  const reportData = useMemo(() => {
    if (!events) return [];
    const rows = [];
    const seenReservations = new Set();

    for (const ev of events) {
      const reservationKey = ev.groupId || ev.id;
      if (reservationKey) {
        if (seenReservations.has(reservationKey)) continue;
        seenReservations.add(reservationKey);
      }

      const financialMeta = getEventSeriesFinancialMeta(ev, events);
      const primaryEvent = financialMeta.primaryEvent || ev;
      const quote = primaryEvent?.quote || ev?.quote || {};
      const assignedUser = users?.find(u => u.id === (primaryEvent?.userId || ev?.userId));
      const finAmounts = getQuoteFinancialAmounts(quote);

      const slotStartDate = String(financialMeta.startDate || primaryEvent?.eventDateStart || primaryEvent?.date || ev?.eventDateStart || ev?.date || '').trim();
      const slotEndDate = String(financialMeta.endDate || primaryEvent?.eventDateEnd || primaryEvent?.endDate || ev?.eventDateEnd || ev?.endDate || slotStartDate).trim();

      rows.push({
        id: ev.id,
        refId: quote?.code || reservationKey || primaryEvent?.id || ev?.id || '',
        folio: quote?.folio || '',
        institucion: quote?.companyName || ev.clientName || quote?.contact || '',
        name: primaryEvent?.name || ev?.name || '',
        eventDate: slotStartDate,
        endDate: slotEndDate,
        startTime: financialMeta.startTime || primaryEvent?.startTime || ev?.startTime || '',
        endTime: financialMeta.endTime || primaryEvent?.endTime || ev?.endTime || '',
        salon: financialMeta.mainSalon || primaryEvent?.salon || ev?.salon || 'Salón Principal',
        status: primaryEvent?.status || ev?.status || '',
        userId: primaryEvent?.userId || ev?.userId,
        userName: assignedUser?.fullName || assignedUser?.name || 'Sin asignar',
        clientName: ev.clientName || quote?.companyName || quote?.contact || '',
        pax: getReservationPax(ev, events),
        quote: quote,
        total: finAmounts.totalGtq,
        subtotal: finAmounts.subtotalGtq,
        discount: finAmounts.discountGtq,
        tip: finAmounts.tipGtq,
        rawTip: finAmounts.rawTip,
        clientTotal: finAmounts.clientTotalGtq,
        hasTip: finAmounts.hasTip,
        isUsd: finAmounts.isUsd,
        rawTotal: finAmounts.rawTotal,
        exchangeRate: finAmounts.exchangeRate,
        exchangeRateDate: finAmounts.exchangeRateDate || quote?.exchangeRateDate || null,
        salones: financialMeta.salones,
        eventType: quote?.eventType || primaryEvent?.name || ev?.name || '',
        statusColor: STATUS_META[primaryEvent?.status || ev?.status]?.color || '#64748b'
      });
    }

    let filtered = rows;
    if (search) {
      const term = search.toLowerCase();
      filtered = filtered.filter(r =>
        r.name?.toLowerCase().includes(term) ||
        r.clientName?.toLowerCase().includes(term) ||
        r.salon?.toLowerCase().includes(term) ||
        r.userName?.toLowerCase().includes(term) ||
        r.refId?.toLowerCase().includes(term) ||
        r.eventType?.toLowerCase().includes(term) ||
        r.folio?.toLowerCase().includes(term) ||
        r.institucion?.toLowerCase().includes(term)
      );
    }
    if (dateFrom) filtered = filtered.filter(r => r.eventDate >= dateFrom);
    if (dateTo) filtered = filtered.filter(r => r.eventDate <= dateTo);
    if (userFilter.size > 0) filtered = filtered.filter(r => userFilter.has(String(r.userId)));
    if (statusFilter.size > 0) filtered = filtered.filter(r => statusFilter.has(r.status));
    if (salonFilter.size > 0) {
      filtered = filtered.filter(r => {
        const list = Array.isArray(r.salones) ? r.salones : [];
        return salonFilter.has(r.salon) || list.some(s => salonFilter.has(s));
      });
    }

    return filtered.sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  }, [events, users, search, dateFrom, dateTo, userFilter, statusFilter, salonFilter]);

  // Cálculos de Resumen
  const summary = useMemo(() => {
    const totalEvents = reportData.length;
    const totalPax = reportData.reduce((sum, r) => sum + (r.pax || 0), 0);
    const totalVentas = reportData.reduce((sum, r) => sum + (r.total || 0), 0);
    const totalPropinas = reportData.reduce((sum, r) => sum + (r.tip || 0), 0);
    const confirmadosList = reportData.filter(r => r.status === 'Confirmado');
    const preReservaList = reportData.filter(r => r.status === 'Pre reserva');

    const confirmadosAmount = confirmadosList.reduce((sum, r) => sum + (r.total || 0), 0);
    const preReservaAmount = preReservaList.reduce((sum, r) => sum + (r.total || 0), 0);

    return {
      totalEvents,
      totalPax,
      totalVentas,
      totalPropinas,
      confirmadosCount: confirmadosList.length,
      confirmadosAmount,
      preReservaCount: preReservaList.length,
      preReservaAmount,
    };
  }, [reportData]);

  // Conversión sobre pipeline
  const { conversionPct, pipelineCount, confirmedPipelineCount } = useMemo(() => {
    if (!events) return { conversionPct: 0, pipelineCount: 0, confirmedPipelineCount: 0 };
    const PIPELINE_STATUSES = new Set(['Pre reserva', '1er Cotizacion', 'Seguimiento', 'Lista de Espera', 'Confirmado']);

    const term = search.trim().toLowerCase();
    const inDateRange = (d) => {
      if (!d) return true;
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      return true;
    };
    const userMatches = (ev) => userFilter.size === 0 || userFilter.has(String(ev.userId));
    const salonMatches = (ev) => {
      if (salonFilter.size === 0) return true;
      const mainSalon = ev.salon || '';
      const list = Array.isArray(ev.salones) ? ev.salones : [];
      return salonFilter.has(mainSalon) || list.some(s => salonFilter.has(s));
    };
    const textMatches = (ev, primaryEvent) => {
      if (!term) return true;
      const assignedUser = users?.find(u => u.id === (primaryEvent?.userId || ev?.userId));
      const userName = assignedUser?.fullName || assignedUser?.name || '';
      const quote = primaryEvent?.quote || ev?.quote || {};
      const haystack = [
        primaryEvent?.name || ev?.name,
        ev.clientName || quote.companyName || quote.contact,
        primaryEvent?.salon || ev?.salon,
        userName,
        quote.code,
        quote.eventType,
        quote.folio,
        quote.companyName,
      ].map(v => String(v || '').toLowerCase());
      return haystack.some(v => v.includes(term));
    };

    const seen = new Set();
    const reservations = [];
    for (const ev of events) {
      if (!PIPELINE_STATUSES.has(ev.status)) continue;
      const key = ev.groupId || ev.id;
      if (!key) continue;
      if (seen.has(key)) continue;
      seen.add(key);
      reservations.push(ev);
    }

    let pCount = 0;
    let cCount = 0;
    for (const ev of reservations) {
      const financialMeta = getEventSeriesFinancialMeta(ev, events);
      const primaryEvent = financialMeta.primaryEvent || ev;
      const eventDate = financialMeta.startDate || primaryEvent?.date || ev?.date || '';
      if (!inDateRange(eventDate)) continue;
      if (!userMatches(primaryEvent)) continue;
      if (!salonMatches(primaryEvent)) continue;
      if (!textMatches(ev, primaryEvent)) continue;

      pCount += 1;
      if (primaryEvent.status === 'Confirmado') cCount += 1;
    }

    const pct = pCount > 0 ? Math.round((cCount / pCount) * 100) : 0;
    return { conversionPct: pct, pipelineCount: pCount, confirmedPipelineCount: cCount };
  }, [events, users, search, dateFrom, dateTo, userFilter, salonFilter]);

  // Ticket promedio PAX
  const avgTicket = useMemo(() => {
    return summary.totalPax > 0 ? (summary.totalVentas / summary.totalPax) : 0;
  }, [summary]);

  // Vendedor Top
  const topSellerData = useMemo(() => {
    const map = new Map();
    for (const row of reportData) {
      const seller = String(row?.userName || 'Sin asignar').trim();
      map.set(seller, Number(map.get(seller) || 0) + Math.max(0, Number(row?.total || 0)));
    }
    const sorted = Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
    if (!sorted.length || !sorted[0][0] || sorted[0][0] === 'Sin asignar') {
      return { name: 'Sin asignar', amount: 0 };
    }
    return { name: sorted[0][0], amount: sorted[0][1] };
  }, [reportData]);

  // Paginación de la tabla
  const totalPages = Math.ceil(reportData.length / pageSize) || 1;
  const paginatedRows = useMemo(() => {
    if (pageSize === 'all') return reportData;
    const start = (currentPage - 1) * pageSize;
    return reportData.slice(start, start + pageSize);
  }, [reportData, currentPage, pageSize]);

  const pageSubtotal = useMemo(() => {
    return paginatedRows.reduce((sum, r) => sum + (r.total || 0), 0);
  }, [paginatedRows]);

  // Presets de fecha
  const applyDatePreset = (preset) => {
    const now = new Date();
    if (preset === 'hoy') {
      const d = now.toISOString().split('T')[0];
      setDateFrom(d);
      setDateTo(d);
    } else if (preset === 'semana') {
      const day = now.getDay() || 7; // Lunes = 1
      const mon = new Date(now);
      mon.setDate(now.getDate() - day + 1);
      const sun = new Date(mon);
      sun.setDate(mon.getDate() + 6);
      setDateFrom(mon.toISOString().split('T')[0]);
      setDateTo(sun.toISOString().split('T')[0]);
    } else if (preset === 'mes') {
      const y = now.getFullYear();
      const m = now.getMonth();
      const first = new Date(y, m, 1).toISOString().split('T')[0];
      const last = new Date(y, m + 1, 0).toISOString().split('T')[0];
      setDateFrom(first);
      setDateTo(last);
    } else if (preset === 'ano') {
      const y = now.getFullYear();
      setDateFrom(`${y}-01-01`);
      setDateTo(`${y}-12-31`);
    }
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    setSearch('');
    setDateFrom('');
    setDateTo('');
    setUserFilter(new Set());
    setSalonFilter(new Set());
    setStatusFilter(new Set(['Confirmado', 'Pre reserva']));
    setCurrentPage(1);
  };

  const toggleStatusChip = (st) => {
    const next = new Set(statusFilter);
    if (next.has(st)) next.delete(st);
    else next.add(st);
    setStatusFilter(next);
    setCurrentPage(1);
  };

  // Exportar Excel profesional con diseño ejecutivo (.xlsx)
  const handleExportExcel = () => exportVentasExcel({ dateFrom, dateTo, reportData, salonFilter, search, statusFilter, userFilter, users });

  const handlePrint = () => printVentasReport({ avgTicket, confirmedPipelineCount, conversionPct, dateFrom, dateTo, pipelineCount, reportData, salonFilter, search, statusFilter, summary, topSellerData, userFilter, users });

  return (
    <div className="reports-page-container" style={{ background: '#f8fafc', minHeight: '100vh', paddingBottom: '40px' }}>
      

      {/* ── BARRA SUPERIOR INSTITUCIONAL ── */}
      <header className="reports-page-header" style={{
        background: '#ffffff',
        borderBottom: '1px solid #e2e8f0',
        padding: '12px 28px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '16px',
        position: 'sticky',
        top: 0,
        zIndex: 50,
      }}>
        {/* Lado Izquierdo: Marca + Indicador de Sincronización */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
          <div className="reports-brand-header" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '9px',
              background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: '0 2px 5px rgba(37,99,235,0.25)',
              flexShrink: 0,
            }}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                <polyline points="9 22 9 12 15 12 15 22" />
              </svg>
            </div>
            <div>
              <div className="reports-mobile-hide" style={{ fontSize: '10px', fontWeight: 800, color: '#64748b', letterSpacing: '0.6px', textTransform: 'uppercase' }}>
                EMS RESERVAS
              </div>
              <div className="reports-title" style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.01em' }}>
                <span className="reports-mobile-hide">Jardines del Lago</span>
                <span className="reports-mobile-only-inline">Reporte de Ventas</span>
              </div>
            </div>
          </div>

          <div className="reports-mobile-hide" style={{ height: '24px', width: '1px', background: '#e2e8f0' }} />

          {/* Cápsula de Sincronización en Tiempo Real */}
          <div className="reports-mobile-hide" style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '9999px',
            padding: '4px 12px',
            fontSize: '11.5px',
            color: '#475569',
            fontWeight: 600,
          }}>
            <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#10b981', boxShadow: '0 0 6px #10b981' }} />
            <span>Sincronizado en tiempo real</span>
            <span style={{ color: '#cbd5e1' }}>•</span>
            <span style={{ color: '#0f172a', fontWeight: 700 }}>{reportData.length} cotizaciones activas</span>
          </div>
        </div>

        {/* Lado Derecho: ReportInfo + Volver a Reportes */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <ReportInfo reportKey="ventas" />
          <button
            type="button"
            onClick={onClose}
            className="reports-btn-back"
            title="Volver a la selección de reportes"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Volver a Reportes</span>
          </button>
        </div>
      </header>

      {/* ── CONTENIDO PRINCIPAL ── */}
      <main className="reports-page-body" style={{ maxWidth: '1360px', margin: '0 auto', padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '22px' }}>
        
        {/* ── ENCABEZADO DE REPORTE Y TARJETAS DE RESUMEN ── */}
        <VentasKpiAndFilters applyDatePreset={applyDatePreset} avgTicket={avgTicket} confirmedPipelineCount={confirmedPipelineCount} conversionPct={conversionPct} currentYear={currentYear} dateFrom={dateFrom} dateTo={dateTo} handleResetFilters={handleResetFilters} pipelineCount={pipelineCount} salonFilter={salonFilter} salones={salones} search={search} sellerUsers={sellerUsers} setCurrentPage={setCurrentPage} setDateFrom={setDateFrom} setDateTo={setDateTo} setSalonFilter={setSalonFilter} setSearch={setSearch} setStatusFilter={setStatusFilter} setUserFilter={setUserFilter} statusFilter={statusFilter} summary={summary} toggleStatusChip={toggleStatusChip} topSellerData={topSellerData} userFilter={userFilter} users={users} />

        {/* ── TABLA DE DETALLE DE OPERACIONES Y RESERVAS ── */}
        <VentasTableSection currentPage={currentPage} handleExportExcel={handleExportExcel} handlePrint={handlePrint} isAnyHidden={isAnyHidden} navigate={navigate} pageSize={pageSize} pageSubtotal={pageSubtotal} paginatedRows={paginatedRows} reportData={reportData} setCurrentPage={setCurrentPage} setPageSize={setPageSize} setShowColModal={setShowColModal} summary={summary} totalColumns={totalColumns} totalPages={totalPages} visibleColumns={visibleColumns} visibleCount={visibleCount} />

        {/* ── FOOTER FORMAL ── */}
        <footer style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '11px',
          color: '#94a3b8',
          borderTop: '1px solid #e2e8f0',
          paddingTop: '16px',
          marginTop: '6px',
        }}>
          <div>
            EMS Reservas © {currentYear} Jardines del Lago. Sistema de Control Operativo y Facturación Hotelera.
          </div>
          <div style={{ display: 'flex', gap: '12px' }}>
            <span>v4.8.2-prod</span>
            <span>•</span>
            <span>Soporte TI</span>
            <span>•</span>
            <span>Manual de Procedimientos</span>
          </div>
        </footer>

      </main>

      {/* ── MODAL DE CONFIGURACIÓN DE COLUMNAS EJECUTIVO ── */}
      <VentasColumnsModal handleResetColumns={handleResetColumns} handleSelectAllColumns={handleSelectAllColumns} handleSelectMinimalColumns={handleSelectMinimalColumns} handleToggleColumn={handleToggleColumn} isAnyHidden={isAnyHidden} setShowColModal={setShowColModal} showColModal={showColModal} totalColumns={totalColumns} visibleColumns={visibleColumns} visibleCount={visibleCount} />

    </div>
  );
}
