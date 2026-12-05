import { useState, useMemo, useRef } from 'react';
import { useOutletContext } from 'react-router-dom';
import toast from 'react-hot-toast';
import { formatMoney } from '../../utils/numberToWords';
import ReportInfo from './components/ReportInfo';
import MobileCollapsibleFilters from './components/MobileCollapsibleFilters';
import IngresosCategoriasCharts from './ingresosCategorias/IngresosCategoriasCharts';
import IngresosCategoriasLedger from './ingresosCategorias/IngresosCategoriasLedger';
import {
  CATEGORY_DEFINITIONS,
  MONTH_NAMES,
  buildIngresosCategoriasReport,
  filterAndGroupServiceItems,
  formatDisplayDate,
  getLocalDateStr,
  getMonthName,
} from './ingresosCategorias/ingresosCategoriasUtils';
import {
  exportIngresosCategoriasExcel,
  printIngresosCategoriasReport,
} from './ingresosCategorias/ingresosCategoriasExport';

function IconWallet({ size = 18, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
      <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
      <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
    </svg>
  );
}

function IconAward({ size = 18, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="7" />
      <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
    </svg>
  );
}

function IconTrendingUp({ size = 18, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
      <polyline points="17 6 23 6 23 12" />
    </svg>
  );
}

function IconLayers({ size = 18, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="12 2 2 7 12 12 22 7 12 2" />
      <polyline points="2 17 12 22 22 17" />
      <polyline points="2 12 12 17 22 12" />
    </svg>
  );
}

export default function ReportsIngresosCategorias({ onClose }) {
  const { events, users } = useOutletContext();
  const ledgerRef = useRef(null);

  const today = new Date();
  const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const lastOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);

  const [fromDate, setFromDate] = useState(getLocalDateStr(firstOfMonth));
  const [toDate, setToDate] = useState(getLocalDateStr(lastOfMonth));
  const [activePreset, setActivePreset] = useState('thisMonth');
  const [sellerId, setSellerId] = useState('all');

  // Filtros del detalle de servicios (por defecto: agrupado por evento, del más antiguo al más reciente)
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedMonthKey, setSelectedMonthKey] = useState('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('date_asc');
  const [viewMode, setViewMode] = useState('event'); // 'event' | 'service'
  const [exportingExcel, setExportingExcel] = useState(false);

  // Opciones rápidas de Mes / Año (1 clic para elegir p. ej. Noviembre 2026)
  const quickMonthOptions = useMemo(() => {
    const yearsSet = new Set([today.getFullYear() - 1, today.getFullYear(), today.getFullYear() + 1]);
    for (const ev of events || []) {
      const y = Number(String(ev?.date || '').slice(0, 4));
      if (y >= 2020 && y <= 2035) yearsSet.add(y);
    }
    const years = Array.from(yearsSet).sort((a, b) => b - a);
    const list = [];
    for (const y of years) {
      for (let m = 11; m >= 0; m--) {
        list.push({
          key: `${y}-${String(m + 1).padStart(2, '0')}`,
          year: y,
          month: m,
          label: `${MONTH_NAMES[m]} ${y}`,
        });
      }
    }
    return list;
  }, [events]);

  // Detectar si el rango actual corresponde exactamente a un mes calendario
  const activeQuickMonthKey = useMemo(() => {
    if (!fromDate || !toDate) return '';
    const y = Number(fromDate.slice(0, 4));
    const m = Number(fromDate.slice(5, 7)) - 1;
    if (Number.isNaN(y) || Number.isNaN(m)) return '';
    const expectedStart = getLocalDateStr(new Date(y, m, 1));
    const expectedEnd = getLocalDateStr(new Date(y, m + 1, 0));
    if (fromDate === expectedStart && toDate === expectedEnd) {
      return `${y}-${String(m + 1).padStart(2, '0')}`;
    }
    return '';
  }, [fromDate, toDate]);

  const sellerOptions = useMemo(() => {
    return (users || [])
      .filter((u) => {
        const role = String(u.role || u.rol || '').toLowerCase();
        return role === 'vendedor' || role === 'admin' || !role;
      })
      .map((u) => ({
        id: String(u.id),
        name: u.fullName || u.name || u.username || 'Sin nombre',
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [users]);

  const setPreset = (preset) => {
    setActivePreset(preset);
    setSelectedMonthKey('all');
    const t = new Date();
    if (preset === 'thisMonth') {
      setFromDate(getLocalDateStr(new Date(t.getFullYear(), t.getMonth(), 1)));
      setToDate(getLocalDateStr(new Date(t.getFullYear(), t.getMonth() + 1, 0)));
    } else if (preset === 'lastMonth') {
      setFromDate(getLocalDateStr(new Date(t.getFullYear(), t.getMonth() - 1, 1)));
      setToDate(getLocalDateStr(new Date(t.getFullYear(), t.getMonth(), 0)));
    } else if (preset === 'last3Months') {
      setFromDate(getLocalDateStr(new Date(t.getFullYear(), t.getMonth() - 2, 1)));
      setToDate(getLocalDateStr(new Date(t.getFullYear(), t.getMonth() + 1, 0)));
    } else if (preset === 'year') {
      setFromDate(getLocalDateStr(new Date(t.getFullYear(), 0, 1)));
      setToDate(getLocalDateStr(new Date(t.getFullYear(), 11, 31)));
    }
  };

  const handleQuickMonthChange = (monthKey) => {
    if (!monthKey) return;
    const [yStr, mStr] = monthKey.split('-');
    const y = Number(yStr);
    const m = Number(mStr) - 1;
    if (Number.isNaN(y) || Number.isNaN(m)) return;
    setFromDate(getLocalDateStr(new Date(y, m, 1)));
    setToDate(getLocalDateStr(new Date(y, m + 1, 0)));
    setActivePreset('customMonth');
    setSelectedMonthKey('all');
  };

  const report = useMemo(() => {
    return buildIngresosCategoriasReport({
      events,
      users,
      fromDate,
      toDate,
      sellerId,
    });
  }, [events, users, fromDate, toDate, sellerId]);

  const filteredLedger = useMemo(() => {
    return filterAndGroupServiceItems(report.lineItems, {
      categoryKey: selectedCategory,
      monthKey: selectedMonthKey,
      search,
      sortBy,
    });
  }, [report.lineItems, selectedCategory, selectedMonthKey, search, sortBy]);

  const { categoryData, monthlyData, grandTotal, totalEvents, totalItems, avgPerEvent, avgPerMonth, monthCount } = report;
  const currentMonthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const leaderCategory = categoryData[0]?.totalAmount > 0 ? categoryData[0] : null;
  const activeLinesCount = categoryData.filter((c) => c.totalAmount > 0).length;

  const periodLabel = useMemo(() => {
    if (activeQuickMonthKey) {
      const [yStr, mStr] = activeQuickMonthKey.split('-');
      return `${getMonthName(Number(mStr) - 1)} ${yStr}`;
    }
    return `${formatDisplayDate(fromDate)} al ${formatDisplayDate(toDate)}`;
  }, [activeQuickMonthKey, fromDate, toDate]);

  const selectedMonthLabel = useMemo(() => {
    if (selectedMonthKey === 'all') return '';
    const [yStr, mStr] = selectedMonthKey.split('-');
    return `${getMonthName(Number(mStr) - 1)} ${yStr}`;
  }, [selectedMonthKey]);

  const selectedCategoryLabel = useMemo(() => {
    if (selectedCategory === 'all') return 'Todas las Categorías';
    return CATEGORY_DEFINITIONS.find((c) => c.key === selectedCategory)?.label || 'Todas las Categorías';
  }, [selectedCategory]);

  const selectedSellerLabel = useMemo(() => {
    if (sellerId === 'all') return 'Todos los vendedores';
    return sellerOptions.find((u) => u.id === sellerId)?.name || 'Vendedor';
  }, [sellerId, sellerOptions]);

  const statusLabel = 'Solo Confirmados';

  const scrollToLedger = () => {
    if (ledgerRef.current && typeof ledgerRef.current.scrollIntoView === 'function') {
      ledgerRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleToggleCategory = (catKey) => {
    setSelectedCategory((prev) => (prev === catKey ? 'all' : catKey));
  };

  const handleMatrixCellClick = (monthKey, catKey) => {
    setSelectedMonthKey(monthKey);
    setSelectedCategory(catKey || 'all');
    setTimeout(scrollToLedger, 60);
  };

  const handleExportExcel = async () => {
    if (exportingExcel) return;
    setExportingExcel(true);
    try {
      await exportIngresosCategoriasExcel({
        fromDate,
        toDate,
        categoryLabel: selectedCategoryLabel,
        sellerLabel: selectedSellerLabel,
        statusLabel,
        categoryData,
        monthlyData,
        filteredItems: filteredLedger.items,
        filteredTotalGtq: filteredLedger.filteredTotalGtq,
        grandTotal,
      });
      toast.success('Excel de Ingresos por Categoría descargado');
    } catch (err) {
      console.error('[ReportsIngresosCategorias] Error exportando Excel:', err);
      toast.error('No se pudo generar el archivo Excel');
    } finally {
      setExportingExcel(false);
    }
  };

  const handlePrint = () => {
    const ok = printIngresosCategoriasReport({
      fromDate,
      toDate,
      categoryLabel: selectedCategoryLabel,
      sellerLabel: selectedSellerLabel,
      statusLabel,
      categoryData,
      filteredItems: filteredLedger.items,
      filteredTotalGtq: filteredLedger.filteredTotalGtq,
      grandTotal,
    });
    if (!ok) {
      toast.error('Permite las ventanas emergentes para imprimir el reporte');
    }
  };

  const activeFilterCount =
    (activePreset !== 'thisMonth' ? 1 : 0) +
    (sellerId !== 'all' ? 1 : 0) +
    (selectedCategory !== 'all' ? 1 : 0);

  return (
    <div className="reports-page-container">
      {/* ── Header Ejecutivo (Stitch MCP) ── */}
      <div className="reports-page-header">
        <div className="reports-brand-header">
          <div className="reports-brand-badge">
            <img src="/Oficial_JDL_acua.png" alt="" className="reports-brand-logo" />
          </div>
          <div>
            <div className="reports-eyebrow">EMS Reservas | Jardines del Lago</div>
            <div className="reports-title">Ingresos por Categoría de Servicio</div>
            <div className="reports-subtitle">
              Desglose real ítem por ítem en Quetzales (GTQ) · Alimentos &amp; Bebidas · Hospedajes · Misceláneos
            </div>
          </div>
        </div>

        <div className="ric-header-actions">
          <ReportInfo reportKey="ingresosCategorias" />

          <button
            type="button"
            className="ric-btn-excel reports-btn-excel"
            onClick={handleExportExcel}
            disabled={exportingExcel}
            title="Exportar Resumen y Detalle filtrado a Excel"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>{exportingExcel ? 'Exportando...' : 'Exportar Excel'}</span>
          </button>

          <button
            type="button"
            className="ric-btn-pdf reports-btn-pdf"
            onClick={handlePrint}
            title="Imprimir o guardar como PDF"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="6 9 6 2 18 2 18 9" />
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
              <rect x="6" y="14" width="12" height="8" />
            </svg>
            <span>Imprimir / PDF</span>
          </button>

          <button
            className="reports-btn-back"
            type="button"
            onClick={onClose}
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

      <div className="reports-page-body" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        {/* ── Barra de Filtros Bento (Colapsable en móvil) ── */}
        <MobileCollapsibleFilters
          title="Filtros"
          summary={`${periodLabel}${selectedCategory !== 'all' ? ` · ${selectedCategoryLabel}` : ''}`}
          activeCount={activeFilterCount}
        >
          <section className="ric-filter-card">
            <div className="ric-filter-row">
              <div className="ric-presets-group">
                <span className="ric-filter-label">Período:</span>
                <button
                  type="button"
                  className={`reports-preset-btn ${activePreset === 'thisMonth' ? 'active' : ''}`}
                  onClick={() => setPreset('thisMonth')}
                >
                  Este Mes
                </button>
                <button
                  type="button"
                  className={`reports-preset-btn ${activePreset === 'lastMonth' ? 'active' : ''}`}
                  onClick={() => setPreset('lastMonth')}
                >
                  Mes Anterior
                </button>
                <button
                  type="button"
                  className={`reports-preset-btn ${activePreset === 'last3Months' ? 'active' : ''}`}
                  onClick={() => setPreset('last3Months')}
                >
                  Últimos 3M
                </button>
                <button
                  type="button"
                  className={`reports-preset-btn ${activePreset === 'year' ? 'active' : ''}`}
                  onClick={() => setPreset('year')}
                >
                  Año
                </button>
              </div>

              <div className="ric-filter-controls">
                <label className="ric-control-field">
                  <span className="ric-filter-label">Mes rápido</span>
                  <select
                    className="ric-select"
                    value={activeQuickMonthKey}
                    onChange={(e) => handleQuickMonthChange(e.target.value)}
                    aria-label="Seleccionar mes y año"
                  >
                    <option value="">Rango personalizado</option>
                    {quickMonthOptions.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="ric-control-field">
                  <span className="ric-filter-label">Desde</span>
                  <input
                    type="date"
                    className="ric-date-input"
                    value={fromDate}
                    onChange={(e) => {
                      setFromDate(e.target.value);
                      setActivePreset('custom');
                      setSelectedMonthKey('all');
                    }}
                  />
                </label>

                <label className="ric-control-field">
                  <span className="ric-filter-label">Hasta</span>
                  <input
                    type="date"
                    className="ric-date-input"
                    value={toDate}
                    onChange={(e) => {
                      setToDate(e.target.value);
                      setActivePreset('custom');
                      setSelectedMonthKey('all');
                    }}
                  />
                </label>

                <select
                  className="ric-select"
                  value={sellerId}
                  onChange={(e) => setSellerId(e.target.value)}
                  aria-label="Filtrar por vendedor"
                >
                  <option value="all">Todos los vendedores</option>
                  {sellerOptions.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>
        </MobileCollapsibleFilters>

        {/* ── 4 Tarjetas KPI Bento ── */}
        <section className="ric-kpi-grid">
          <article className="ric-kpi-card">
            <div className="ric-kpi-top">
              <span className="ric-kpi-eyebrow">Ingresos Netos</span>
              <span className="ric-kpi-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>
                <IconWallet size={18} />
              </span>
            </div>
            <div className="ric-kpi-value ric-tabular">{formatMoney(grandTotal)}</div>
            <span className="ric-kpi-sub ric-tabular">
              {totalEvents} {totalEvents === 1 ? 'evento' : 'eventos'} · {totalItems}{' '}
              {totalItems === 1 ? 'servicio' : 'servicios'}
            </span>
          </article>

          <article className="ric-kpi-card">
            <div className="ric-kpi-top">
              <span className="ric-kpi-eyebrow">Categoría Líder</span>
              <span className="ric-kpi-icon" style={{ background: '#ecfdf5', color: '#059669' }}>
                <IconAward size={18} />
              </span>
            </div>
            <div className="ric-kpi-value is-text">
              {leaderCategory ? leaderCategory.label : '—'}
            </div>
            <span className="ric-kpi-sub is-emerald ric-tabular">
              {leaderCategory
                ? `${formatMoney(leaderCategory.totalAmount)} · ${leaderCategory.pct.toFixed(1)}%`
                : 'Sin ingresos en el período'}
            </span>
          </article>

          <article className="ric-kpi-card">
            <div className="ric-kpi-top">
              <span className="ric-kpi-eyebrow">Ticket Promedio / Evento</span>
              <span className="ric-kpi-icon" style={{ background: '#f5f3ff', color: '#7c3aed' }}>
                <IconTrendingUp size={18} />
              </span>
            </div>
            <div className="ric-kpi-value ric-tabular">{formatMoney(avgPerEvent)}</div>
            <span className="ric-kpi-sub ric-tabular">
              Prom. mensual: {formatMoney(avgPerMonth)} ({monthCount} {monthCount === 1 ? 'mes' : 'meses'})
            </span>
          </article>

          <article className="ric-kpi-card">
            <div className="ric-kpi-top">
              <span className="ric-kpi-eyebrow">Líneas Activas</span>
              <span className="ric-kpi-icon" style={{ background: '#fffbeb', color: '#d97706' }}>
                <IconLayers size={18} />
              </span>
            </div>
            <div className="ric-kpi-value ric-tabular">
              {activeLinesCount} / {CATEGORY_DEFINITIONS.length}
            </div>
            <span className="ric-kpi-sub">
              {activeLinesCount === CATEGORY_DEFINITIONS.length
                ? 'Todas con facturación'
                : 'Categorías con facturación'}
            </span>
          </article>
        </section>

        {/* ── Analítica Visual 40/60 (Donut + Tarjetas Interactivas) ── */}
        <IngresosCategoriasCharts
          categoryData={categoryData}
          grandTotal={grandTotal}
          selectedCategory={selectedCategory}
          onToggleCategory={handleToggleCategory}
        />

        {/* ── Detalle de Servicios Ítem por Ítem (Por Servicio / Agrupado por Evento) ── */}
        <IngresosCategoriasLedger
          ledgerRef={ledgerRef}
          categoryData={categoryData}
          totalItemsCount={totalItems}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          selectedMonthKey={selectedMonthKey}
          selectedMonthLabel={selectedMonthLabel}
          onClearMonthFilter={() => setSelectedMonthKey('all')}
          search={search}
          onSearchChange={setSearch}
          sortBy={sortBy}
          onSortChange={setSortBy}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          filteredData={filteredLedger}
          periodLabel={periodLabel}
          onResetAllFilters={() => {
            setSelectedCategory('all');
            setSelectedMonthKey('all');
            setSearch('');
          }}
        />

        {/* ── Matriz Mensual × Categoría (Celdas clicables) ── */}
        <section className="ric-panel-card">
          <div className="ric-panel-head">
            <div>
              <span className="ric-panel-eyebrow">Desglose Mensual</span>
              <h3 className="ric-panel-title">Matriz Mensual × Categoría</h3>
            </div>
            <span className="ric-panel-hint">
              Haz clic en cualquier monto para filtrar ese mes y categoría en el detalle superior
            </span>
          </div>

          <div className="reports-table-wrap" style={{ maxHeight: '420px', overflowY: 'auto' }}>
            <table className="reports-table" style={{ minWidth: '640px' }}>
              <thead>
                <tr>
                  <th>Mes</th>
                  <th style={{ textAlign: 'right' }}>Total Mes</th>
                  {CATEGORY_DEFINITIONS.map((cat) => (
                    <th key={cat.key} style={{ textAlign: 'right' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: cat.color }} />
                        <span>{cat.label}</span>
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {monthlyData.map((m) => {
                  const isCurrentMonth = m.monthKey === currentMonthKey;
                  const isMonthSelected = selectedMonthKey === m.monthKey;
                  return (
                    <tr
                      key={m.monthKey}
                      style={{
                        background: isMonthSelected ? '#eff6ff' : isCurrentMonth ? '#f8fafc' : 'transparent',
                      }}
                    >
                      <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          className={`ric-matrix-cell-btn ${isMonthSelected && selectedCategory === 'all' ? 'is-active' : ''}`}
                          style={{ textAlign: 'left', width: 'auto' }}
                          onClick={() => handleMatrixCellClick(m.monthKey, 'all')}
                          title={`Ver todos los servicios de ${m.monthName} ${m.year}`}
                        >
                          {m.monthName} {m.year}
                        </button>
                      </td>
                      <td style={{ fontWeight: 800, color: '#0f172a', textAlign: 'right' }} className="ric-tabular">
                        {m.total > 0 ? formatMoney(m.total) : '—'}
                      </td>
                      {CATEGORY_DEFINITIONS.map((cat) => {
                        const catMonth = m.categories.find((c) => c.key === cat.key);
                        const amount = catMonth?.amount || 0;
                        const isCellActive = selectedMonthKey === m.monthKey && selectedCategory === cat.key;
                        return (
                          <td key={cat.key} style={{ textAlign: 'right', padding: '5px 6px' }}>
                            {amount > 0 ? (
                              <button
                                type="button"
                                className={`ric-matrix-cell-btn ric-tabular ${isCellActive ? 'is-active' : ''}`}
                                onClick={() => handleMatrixCellClick(m.monthKey, cat.key)}
                                title={`Filtrar ${cat.label} en ${m.monthName} ${m.year}`}
                              >
                                {formatMoney(amount)}
                              </button>
                            ) : (
                              <span style={{ color: '#cbd5e1' }}>—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
              {grandTotal > 0 && (
                <tfoot>
                  <tr style={{ background: '#f8fafc', borderTop: '2px solid #cbd5e1' }}>
                    <td style={{ fontWeight: 800, color: '#0f172a' }}>Total Período</td>
                    <td style={{ fontWeight: 900, color: '#0f172a', textAlign: 'right' }} className="ric-tabular">
                      {formatMoney(grandTotal)}
                    </td>
                    {CATEGORY_DEFINITIONS.map((cat) => {
                      const total = categoryData.find((c) => c.key === cat.key)?.totalAmount || 0;
                      return (
                        <td key={cat.key} style={{ textAlign: 'right', fontWeight: 800, color: '#0f172a' }} className="ric-tabular">
                          {total > 0 ? formatMoney(total) : '—'}
                        </td>
                      );
                    })}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
