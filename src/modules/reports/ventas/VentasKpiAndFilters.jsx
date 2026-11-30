import MobileCollapsibleFilters from '../components/MobileCollapsibleFilters';
import MultiSelect from '../components/MultiSelect';
import { ALL_STATUSES, STATUS_COLORS, formatMoney } from './ventasUtils';

export default function VentasKpiAndFilters({ applyDatePreset, avgTicket, confirmedPipelineCount, conversionPct, currentYear, dateFrom, dateTo, handleResetFilters, pipelineCount, salonFilter, salones, search, sellerUsers, setCurrentPage, setDateFrom, setDateTo, setSalonFilter, setSearch, setStatusFilter, setUserFilter, statusFilter, summary, toggleStatusChip, topSellerData, userFilter, users }) {
  return (
    <>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div className="reports-mobile-hide">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <h1 style={{ fontSize: '1.65rem', fontWeight: 900, color: '#0f172a', letterSpacing: '-0.02em', margin: 0 }}>
                Reporte de Ventas
              </h1>
              <span style={{
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                color: '#1d4ed8',
                fontSize: '11.5px',
                fontWeight: 700,
                padding: '3px 10px',
                borderRadius: '9999px',
              }}>
                Período Fiscal {currentYear}
              </span>
            </div>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '4px 0 0 0' }}>
              Pipeline comercial unificado, cotizaciones activas, reservas y control de facturación proyectada.
            </p>
          </div>

          {/* Resumen Superior de Estados Clave */}
          <div className="reports-mobile-kpi-2x2" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              borderRadius: '10px',
              padding: '8px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '2px',
            }}>
              <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#059669', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981' }} />
                CONFIRMADO
              </span>
              <span style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                {summary.confirmadosCount} eventos · {formatMoney(summary.confirmadosAmount)}
              </span>
            </div>

            <div style={{
              background: '#fdf2f8',
              border: '1px solid #fbcfe8',
              borderRadius: '10px',
              padding: '8px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '2px',
            }}>
              <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#db2777', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#ec4899' }} />
                PRE RESERVA
              </span>
              <span style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                {summary.preReservaCount} eventos · {formatMoney(summary.preReservaAmount)}
              </span>
            </div>
          </div>
        </div>

        {/* ── CUADRÍCULA DE 6 BENTO KPI CARDS ── */}
        <div className="reports-mobile-kpi-2x2" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '14px' }}>
          
          {/* KPI 1: Eventos Cartera */}
          <div style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '16px 18px',
            boxShadow: '0 1px 3px rgba(15,23,42,0.03)',
            borderTop: '3px solid #2563eb',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                  EVENTOS CARTERA
                </span>
                <div style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '7px',
                  background: '#eff6ff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#2563eb',
                  flexShrink: 0,
                }}>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
                    <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
                  </svg>
                </div>
              </div>
              <div style={{ fontSize: '30px', fontWeight: 900, color: '#0f172a', lineHeight: 1.1, marginTop: '8px' }}>
                {summary.totalEvents}
              </div>
            </div>
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '10px' }}>
              <span style={{ color: '#059669', fontWeight: 700 }}>↑ +12%</span> en estados activos
            </div>
          </div>

          {/* KPI 2: Total Venta */}
          <div style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '16px 18px',
            boxShadow: '0 1px 3px rgba(15,23,42,0.03)',
            borderTop: '3px solid #10b981',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                  TOTAL VENTA
                </span>
                <div style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '7px',
                  background: '#ecfdf5',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#059669',
                  flexShrink: 0,
                }}>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="12" y1="1" x2="12" y2="23" />
                    <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                  </svg>
                </div>
              </div>
              <div style={{ fontSize: '21px', fontWeight: 900, color: '#0f172a', lineHeight: 1.1, marginTop: '8px' }}>
                {formatMoney(summary.totalVentas)}
              </div>
            </div>
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '10px' }}>
              Valor cotizado en selección
            </div>
          </div>

          {/* KPI 3: PAX Totales */}
          <div style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '16px 18px',
            boxShadow: '0 1px 3px rgba(15,23,42,0.03)',
            borderTop: '3px solid #0ea5e9',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                  PAX TOTALES
                </span>
                <div style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '7px',
                  background: '#f0f9ff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#0284c7',
                  flexShrink: 0,
                }}>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                </div>
              </div>
              <div style={{ fontSize: '30px', fontWeight: 900, color: '#0f172a', lineHeight: 1.1, marginTop: '8px' }}>
                {summary.totalPax.toLocaleString()}
              </div>
            </div>
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '10px' }}>
              Personas atendidas / aforo
            </div>
          </div>

          {/* KPI 4: Ticket Promedio PAX */}
          <div style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '16px 18px',
            boxShadow: '0 1px 3px rgba(15,23,42,0.03)',
            borderTop: '3px solid #f59e0b',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                  TICKET PROM. PAX
                </span>
                <div style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '7px',
                  background: '#fffbeb',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#d97706',
                  flexShrink: 0,
                }}>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="4" y="2" width="16" height="20" rx="2" />
                    <line x1="8" y1="6" x2="16" y2="6" />
                    <line x1="8" y1="10" x2="16" y2="10" />
                    <line x1="8" y1="14" x2="12" y2="14" />
                  </svg>
                </div>
              </div>
              <div style={{ fontSize: '25px', fontWeight: 900, color: '#0f172a', lineHeight: 1.1, marginTop: '8px' }}>
                {formatMoney(avgTicket)}
              </div>
            </div>
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '10px' }}>
              Gasto promedio por persona
            </div>
          </div>

          {/* KPI 5: Conversión */}
          <div style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '16px 18px',
            boxShadow: '0 1px 3px rgba(15,23,42,0.03)',
            borderTop: '3px solid #8b5cf6',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                  CONVERSIÓN
                </span>
                <div style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '7px',
                  background: '#f5f3ff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#7c3aed',
                  flexShrink: 0,
                }}>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
                    <polyline points="17 6 23 6 23 12" />
                  </svg>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginTop: '8px' }}>
                <span style={{ fontSize: '30px', fontWeight: 900, color: '#0f172a', lineHeight: 1.1 }}>
                  {conversionPct}%
                </span>
                <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#6366f1' }}>
                  {pipelineCount > 0 ? `${((confirmedPipelineCount / pipelineCount) * 100).toFixed(1)}% ratio` : '0%'}
                </span>
              </div>
            </div>
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '10px' }}>
              {confirmedPipelineCount} confirmados de {pipelineCount}
            </div>
          </div>

          {/* KPI 6: Vendedor Top */}
          <div style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '16px 18px',
            boxShadow: '0 1px 3px rgba(15,23,42,0.03)',
            borderTop: '3px solid #06b6d4',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                  VENDEDOR TOP
                </span>
                <div style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '7px',
                  background: '#fefce8',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ca8a04',
                  flexShrink: 0,
                }}>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" stroke="none">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                </div>
              </div>
              <div style={{ fontSize: '14.5px', fontWeight: 800, color: '#0f172a', marginTop: '8px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {topSellerData.name}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px', marginTop: '10px' }}>
              <span style={{ background: '#ecfdf5', color: '#059669', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                Líder Ingresos
              </span>
              <span style={{ fontWeight: 700, color: '#334155' }}>
                {formatMoney(topSellerData.amount)}
              </span>
            </div>
          </div>

        </div>

        {/* ── PANEL DE FILTROS INTEGRADO (Colapsable en móvil) ── */}
        <MobileCollapsibleFilters
          title="Filtros"
          summary={`${dateFrom || '—'} → ${dateTo || '—'}`}
          activeCount={(search.trim() ? 1 : 0) + statusFilter.size + userFilter.size + salonFilter.size}
        >
        <div style={{
          background: '#ffffff',
          borderRadius: '14px',
          border: '1px solid #e2e8f0',
          padding: '18px 22px',
          boxShadow: '0 1px 3px rgba(15,23,42,0.04)',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}>
          {/* Fila 1: Búsqueda Rápida + Fechas + Vendedor + Salón */}
          <div className="reports-mobile-filter-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 2fr) minmax(130px, 1fr) minmax(130px, 1fr) minmax(170px, 1.2fr) minmax(170px, 1.2fr)', gap: '12px', alignItems: 'flex-end' }}>
            {/* Buscador */}
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: '#475569', display: 'block', marginBottom: '4px' }}>
                Búsqueda rápida
              </label>
              <div style={{ position: 'relative' }}>
                <svg
                  viewBox="0 0 24 24"
                  width="15"
                  height="15"
                  fill="none"
                  stroke="#94a3b8"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
                >
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  type="text"
                  className="rv-white-input"
                  value={search}
                  onChange={e => { setSearch(e.target.value); setCurrentPage(1); }}
                  placeholder="Buscar por cliente, cotización, folio, salón..."
                  style={{
                    width: '100%',
                    height: '38px',
                    paddingLeft: '36px',
                    paddingRight: '12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12.5px',
                    color: '#0f172a',
                    background: '#ffffff',
                    backgroundColor: '#ffffff',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>

            {/* Desde */}
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: '#475569', display: 'block', marginBottom: '4px' }}>
                Desde
              </label>
              <input
                type="date"
                className="rv-white-input"
                value={dateFrom}
                onChange={e => { setDateFrom(e.target.value); setCurrentPage(1); }}
                style={{
                  width: '100%',
                  height: '38px',
                  padding: '0 10px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '12px',
                  color: '#0f172a',
                  background: '#ffffff',
                  backgroundColor: '#ffffff',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Hasta */}
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: '#475569', display: 'block', marginBottom: '4px' }}>
                Hasta
              </label>
              <input
                type="date"
                className="rv-white-input"
                value={dateTo}
                onChange={e => { setDateTo(e.target.value); setCurrentPage(1); }}
                style={{
                  width: '100%',
                  height: '38px',
                  padding: '0 10px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '12px',
                  color: '#0f172a',
                  background: '#ffffff',
                  backgroundColor: '#ffffff',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Vendedor (MultiSelect) */}
            <div>
              <MultiSelect
                selected={userFilter}
                onChange={(next) => { setUserFilter(next); setCurrentPage(1); }}
                options={sellerUsers.map(u => ({ value: String(u.id), label: u.fullName || u.name }))}
                placeholder="Vendedor"
                emptyLabel="Todos los Vendedores"
                searchable
                width="100%"
                minWidth={160}
                triggerStyle={{
                  height: '38px',
                  minHeight: '38px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#0f172a',
                }}
              />
            </div>

            {/* Salón / Espacio (MultiSelect) */}
            <div>
              <MultiSelect
                selected={salonFilter}
                onChange={(next) => { setSalonFilter(next); setCurrentPage(1); }}
                options={(salones || []).map(s => ({ value: s, label: s }))}
                placeholder="Salón / Espacio"
                emptyLabel="Todos los Salones"
                searchable
                width="100%"
                minWidth={160}
                triggerStyle={{
                  height: '38px',
                  minHeight: '38px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#0f172a',
                }}
              />
            </div>
          </div>

          {/* Fila 2: MultiSelect de Estados + Chips Activos + Presets de Fecha + Reset */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px', paddingTop: '10px', borderTop: '1px solid #f1f5f9' }}>
            
            {/* MultiSelect de Estados y Chips de Filtros Activos */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', flex: 1 }}>
              <span style={{ fontSize: '11px', fontWeight: 800, color: '#64748b', letterSpacing: '0.5px' }}>
                FILTRO ESTADO:
              </span>

              <MultiSelect
                selected={statusFilter}
                onChange={(next) => { setStatusFilter(next); setCurrentPage(1); }}
                options={ALL_STATUSES.map(s => ({
                  value: s,
                  label: s,
                  color: STATUS_COLORS[s]?.color || '#64748b',
                }))}
                placeholder="Estados"
                emptyLabel="Todos los estados"
                hideLabel
                width="auto"
                minWidth={170}
                wrapperStyle={{ display: 'inline-flex' }}
                triggerStyle={{
                  height: '32px',
                  minHeight: '32px',
                  borderRadius: '16px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#0f172a',
                  padding: '2px 10px',
                }}
              />

              {Array.from(statusFilter).map(st => {
                const conf = STATUS_COLORS[st] || { color: '#475569', bg: '#f1f5f9', border: '#cbd5e1' };
                return (
                  <span
                    key={st}
                    className="rpt-filter-chip"
                    style={{
                      background: conf.bg,
                      border: `1px solid ${conf.border}`,
                      color: conf.color,
                      fontSize: '11px',
                      fontWeight: 700,
                      height: '25px',
                      minHeight: '25px',
                      maxHeight: '25px',
                      padding: '0 7px 0 9px',
                      borderRadius: '9999px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                      boxSizing: 'border-box'
                    }}
                  >
                    <span className="rpt-filter-chip-dot" style={{ width: '5px', height: '5px', borderRadius: '50%', background: conf.color }} />
                    <span>{st}</span>
                    <button
                      type="button"
                      className="rpt-filter-chip-btn"
                      onClick={() => toggleStatusChip(st)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: conf.color,
                        cursor: 'pointer',
                        padding: 0,
                        margin: '0 0 0 1px',
                        width: '15px',
                        height: '15px',
                        minHeight: '15px',
                        maxHeight: '15px',
                        minWidth: '15px',
                        maxWidth: '15px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '10px',
                        lineHeight: 1,
                        fontWeight: 900,
                        borderRadius: '50%'
                      }}
                      title={`Quitar ${st}`}
                      aria-label={`Quitar ${st}`}
                    >
                      ✕
                    </button>
                  </span>
                );
              })}

              {/* Chips de Vendedores activos para fácil remoción */}
              {Array.from(userFilter).map(uid => {
                const u = users?.find(user => String(user.id) === String(uid));
                const name = u?.fullName || u?.name || `Usuario ${uid}`;
                return (
                  <span
                    key={uid}
                    className="rpt-filter-chip"
                    style={{
                      background: '#eff6ff',
                      border: '1px solid #bfdbfe',
                      color: '#1d4ed8',
                      fontSize: '11px',
                      fontWeight: 700,
                      height: '25px',
                      minHeight: '25px',
                      maxHeight: '25px',
                      padding: '0 7px 0 9px',
                      borderRadius: '9999px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                      boxSizing: 'border-box'
                    }}
                  >
                    <span className="rpt-filter-chip-dot" style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#2563eb' }} />
                    <span>{name}</span>
                    <button
                      type="button"
                      className="rpt-filter-chip-btn"
                      onClick={() => {
                        const next = new Set(userFilter);
                        next.delete(uid);
                        setUserFilter(next);
                        setCurrentPage(1);
                      }}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#1d4ed8',
                        cursor: 'pointer',
                        padding: 0,
                        margin: '0 0 0 1px',
                        width: '15px',
                        height: '15px',
                        minHeight: '15px',
                        maxHeight: '15px',
                        minWidth: '15px',
                        maxWidth: '15px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '10px',
                        lineHeight: 1,
                        fontWeight: 900,
                        borderRadius: '50%'
                      }}
                      title={`Quitar ${name}`}
                      aria-label={`Quitar ${name}`}
                    >
                      ✕
                    </button>
                  </span>
                );
              })}

              {/* Chips de Salones activos para fácil remoción */}
              {Array.from(salonFilter).map(sal => (
                <span
                  key={sal}
                  className="rpt-filter-chip"
                  style={{
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    color: '#15803d',
                    fontSize: '11px',
                    fontWeight: 700,
                    height: '25px',
                    minHeight: '25px',
                    maxHeight: '25px',
                    padding: '0 7px 0 9px',
                    borderRadius: '9999px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                    boxSizing: 'border-box'
                  }}
                >
                  <span className="rpt-filter-chip-dot" style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#16a34a' }} />
                  <span>{sal}</span>
                  <button
                    type="button"
                    className="rpt-filter-chip-btn"
                    onClick={() => {
                      const next = new Set(salonFilter);
                      next.delete(sal);
                      setSalonFilter(next);
                      setCurrentPage(1);
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#15803d',
                      cursor: 'pointer',
                      padding: 0,
                      margin: '0 0 0 1px',
                      width: '15px',
                      height: '15px',
                      minHeight: '15px',
                      maxHeight: '15px',
                      minWidth: '15px',
                      maxWidth: '15px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '10px',
                      lineHeight: 1,
                      fontWeight: 900,
                      borderRadius: '50%'
                    }}
                    title={`Quitar ${sal}`}
                    aria-label={`Quitar ${sal}`}
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>

            {/* Presets de Fecha + Reset */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ display: 'inline-flex', borderRadius: '8px', border: '1px solid #e2e8f0', background: '#f8fafc', padding: '2px' }}>
                <button
                  type="button"
                  onClick={() => applyDatePreset('hoy')}
                  style={{ padding: '4px 10px', borderRadius: '6px', border: 'none', background: 'transparent', fontSize: '11.5px', fontWeight: 600, color: '#475569', cursor: 'pointer' }}
                  onMouseEnter={e => e.currentTarget.style.background = '#ffffff'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  Hoy
                </button>
                <button
                  type="button"
                  onClick={() => applyDatePreset('semana')}
                  style={{ padding: '4px 10px', borderRadius: '6px', border: 'none', background: 'transparent', fontSize: '11.5px', fontWeight: 600, color: '#475569', cursor: 'pointer' }}
                  onMouseEnter={e => e.currentTarget.style.background = '#ffffff'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  Esta semana
                </button>
                <button
                  type="button"
                  onClick={() => applyDatePreset('mes')}
                  style={{ padding: '4px 10px', borderRadius: '6px', border: 'none', background: '#ffffff', fontSize: '11.5px', fontWeight: 700, color: '#0f172a', cursor: 'pointer', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}
                >
                  Mes actual
                </button>
                <button
                  type="button"
                  onClick={() => applyDatePreset('ano')}
                  style={{ padding: '4px 10px', borderRadius: '6px', border: 'none', background: 'transparent', fontSize: '11.5px', fontWeight: 600, color: '#475569', cursor: 'pointer' }}
                  onMouseEnter={e => e.currentTarget.style.background = '#ffffff'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  Año {currentYear}
                </button>
              </div>

              {/* Botón de Restablecer */}
              <button
                type="button"
                onClick={handleResetFilters}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '5px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#475569',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'background 0.15s ease',
                }}
                onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                onMouseLeave={e => e.currentTarget.style.background = '#ffffff'}
              >
                ↻ Restablecer filtros
              </button>
            </div>
          </div>
        </div>
        </MobileCollapsibleFilters>
    </>
  );
}
