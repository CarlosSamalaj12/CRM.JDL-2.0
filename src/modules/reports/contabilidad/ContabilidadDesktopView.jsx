import BentoSelect from '../../../components/BentoSelect';
import { Building2, Calendar, CheckCircle2, ChevronDown, ChevronUp, Coins, CreditCard, Eye, FileText, Filter, Landmark, Phone, Search, Sparkles, User, X } from 'lucide-react';
import { Fragment } from 'react';
import { formatCompactMoney, formatMoney } from './contabilidadUtils';

export default function ContabilidadDesktopView({ accounts, allAccounts, appliedSearch, currentPage, dateFrom, dateTo, expandedAccounts, getDetailTab, handleClearSearch, handlePageChange, handleResetFilters, handleTriggerSearch, institutionTypeFilter, navigate, onClose, pageSize, paginatedAccounts, salonFilter, searchDraft, searchInputRef, sellerFilter, setActiveEventStatementRow, setActiveStatementCompanyId, setCurrentPage, setDateFrom, setDateTo, setDetailTab, setInstitutionTypeFilter, setPageSize, setPreviewVoucher, setSalonFilter, setSearchDraft, setSellerFilter, setShowAdvanceForm, setSortBy, setStatusTab, sortBy, statusCounts, statusTab, summary, toggleExpandAccount, totalPages, uniqueSalones, uniqueSellers }) {
  return (
      <div className="acct-desktop-view">
        {/* ── 5 TARJETAS KPI (Idénticas a la Referencia) ── */}
        <div className="acct-kpi-grid" style={{ marginBottom: '16px' }}>
        {/* 1. Instituciones */}
        <div className="acct-kpi-card acct-kpi-card--instituciones">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              INSTITUCIONES
            </span>
            <div style={{
              width: '28px', height: '28px', borderRadius: '7px', background: '#eff6ff',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#2563eb'
            }}>
              <Landmark size={15} strokeWidth={2} />
            </div>
          </div>
          <div style={{ fontSize: '24px', fontWeight: 900, color: '#0f172a' }}>
            {allAccounts.length} <span style={{ fontSize: '13px', fontWeight: 600, color: '#64748b' }}>empresas</span>
          </div>
          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
            {summary.totalEvents} eventos registrados
          </div>
        </div>

        {/* 2. Venta Neta */}
        <div className="acct-kpi-card acct-kpi-card--ventas">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              VENTA NETA
            </span>
            <div style={{
              width: '28px', height: '28px', borderRadius: '7px', background: '#f0f9ff',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0284c7'
            }}>
              <Coins size={15} strokeWidth={2} />
            </div>
          </div>
          <div style={{ fontSize: '22px', fontWeight: 900, color: '#0f172a' }}>
            {formatMoney(summary.netAmount)}
          </div>
          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
            Total cotizado y confirmado
          </div>
        </div>

        {/* 3. Cobrado */}
        <div className="acct-kpi-card acct-kpi-card--cobrado">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, color: '#166534', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              COBRADO
            </span>
            <span style={{
              background: '#dcfce7', color: '#15803d', fontSize: '10.5px', fontWeight: 800,
              padding: '2px 6px', borderRadius: '6px'
            }}>
              {summary.amortizationRate.toFixed(1)}%
            </span>
          </div>
          <div style={{ fontSize: '22px', fontWeight: 900, color: '#16a34a' }}>
            {formatMoney(summary.collectedAmount)}
          </div>
          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
            {summary.totalAdvances} pagos conciliados
          </div>
        </div>

        {/* 4. Saldo Pendiente */}
        <div className="acct-kpi-card acct-kpi-card--pendiente">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, color: '#991b1b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              SALDO PENDIENTE
            </span>
            <span style={{
              background: '#fee2e2', color: '#b91c1c', fontSize: '10.5px', fontWeight: 800,
              padding: '2px 6px', borderRadius: '6px'
            }}>
              {statusCounts.overdue} Mora
            </span>
          </div>
          <div style={{ fontSize: '22px', fontWeight: 900, color: '#dc2626' }}>
            {formatMoney(summary.pendingAmount)}
          </div>
          <div style={{ fontSize: '11px', color: '#dc2626', fontWeight: 600, marginTop: '4px' }}>
            Requiere gestión de cobro
          </div>
        </div>

        {/* 5. Saldo a Favor */}
        <div className="acct-kpi-card acct-kpi-card--favor">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, color: '#6d28d9', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              SALDO A FAVOR
            </span>
            <div style={{
              width: '28px', height: '28px', borderRadius: '7px', background: '#f5f3ff',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8b5cf6'
            }}>
              <Sparkles size={15} strokeWidth={2} />
            </div>
          </div>
          <div style={{ fontSize: '22px', fontWeight: 900, color: '#7c3aed' }}>
            {formatMoney(summary.creditAmount)}
          </div>
          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
            Disponible para aplicación
          </div>
        </div>
      </div>

      {/* ── BANNER DE DIAGNÓSTICO DE CARTERA ── */}
      <div className="acct-diagnostic-banner" style={{ marginBottom: '16px' }}>
        <div style={{
          width: '24px', height: '24px', borderRadius: '50%', background: '#2563eb',
          color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '12px', fontWeight: 900, flexShrink: 0
        }}>
          i
        </div>
        <div>
          <strong>Diagnóstico de Cartera:</strong> La cartera registra un total de <strong>{allAccounts.length} empresas</strong> cotizadas por <strong>{formatCompactMoney(summary.netAmount)}</strong>. Al corte, se han recaudado <strong>{formatMoney(summary.collectedAmount)}</strong> en anticipos. El saldo pendiente es de <strong>{formatMoney(summary.pendingAmount)}</strong>, existiendo <strong style={{ color: '#b91c1c' }}>{summary.overdueCount} instituciones con saldo vencido</strong> que requieren contacto prioritario hoy.
        </div>
      </div>

      {/* ── PANEL DE BÚSQUEDA Y FILTROS ── */}
      <div className="acct-filters-panel" style={{ marginBottom: '16px' }}>
        {/* Fila 1: Buscador Óptimo con Enter + Pestañas de Estado */}
        <div className="acct-search-row">
          <form onSubmit={handleTriggerSearch} className="acct-search-input-wrapper">
            <Search size={16} strokeWidth={2} style={{ position: 'absolute', left: '12px', color: '#64748b' }} />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Filtrar por nombre de empresa, código de cotización, contacto... (Presiona Enter)"
              value={searchDraft}
              onChange={e => setSearchDraft(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  handleTriggerSearch(e);
                }
              }}
            />
            {searchDraft && (
              <button
                type="button"
                onClick={handleClearSearch}
                style={{
                  position: 'absolute', right: '55px', background: 'none', border: 'none',
                  color: '#94a3b8', cursor: 'pointer', padding: '4px'
                }}
                title="Limpiar búsqueda"
              >
                <X size={14} strokeWidth={2.2} />
              </button>
            )}
            <div style={{
              position: 'absolute', right: '10px', display: 'flex', alignItems: 'center',
              background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '5px',
              padding: '2px 6px', fontSize: '10px', color: '#64748b', fontWeight: 700, pointerEvents: 'none'
            }}>
              Ctrl + K
            </div>
          </form>

          {/* Pestañas de Estado */}
          <div className="acct-status-pills">
            <button
              type="button"
              className={`acct-status-pill ${statusTab === 'ALL' ? 'active' : ''}`}
              onClick={() => { setStatusTab('ALL'); setCurrentPage(1); }}
            >
              <span>Todos</span>
              <span style={{ opacity: 0.8, fontSize: '11px' }}>{statusCounts.all}</span>
            </button>

            <button
              type="button"
              className={`acct-status-pill ${statusTab === 'OVERDUE' ? 'active active--overdue' : ''}`}
              onClick={() => { setStatusTab('OVERDUE'); setCurrentPage(1); }}
            >
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#dc2626' }}></span>
              <span>Vencidos</span>
              <span style={{ fontWeight: 800, color: statusTab === 'OVERDUE' ? '#b91c1c' : '#dc2626' }}>{statusCounts.overdue}</span>
            </button>

            <button
              type="button"
              className={`acct-status-pill ${statusTab === 'DUE_SOON' ? 'active active--due' : ''}`}
              onClick={() => { setStatusTab('DUE_SOON'); setCurrentPage(1); }}
            >
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#f59e0b' }}></span>
              <span>Por Vencer</span>
              <span style={{ fontWeight: 800, color: statusTab === 'DUE_SOON' ? '#b45309' : '#f59e0b' }}>{statusCounts.dueSoon}</span>
            </button>

            <button
              type="button"
              className={`acct-status-pill ${statusTab === 'UP_TO_DATE' ? 'active active--ok' : ''}`}
              onClick={() => { setStatusTab('UP_TO_DATE'); setCurrentPage(1); }}
            >
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#16a34a' }}></span>
              <span>Al Día</span>
              <span style={{ fontWeight: 800, color: statusTab === 'UP_TO_DATE' ? '#15803d' : '#16a34a' }}>{statusCounts.upToDate}</span>
            </button>

            <button
              type="button"
              className={`acct-status-pill ${statusTab === 'CREDIT' ? 'active active--credit' : ''}`}
              onClick={() => { setStatusTab('CREDIT'); setCurrentPage(1); }}
            >
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#8b5cf6' }}></span>
              <span>Saldo a Favor</span>
            </button>
          </div>
        </div>

        {/* Fila 2: Filtros Secundarios */}
        <div className="acct-secondary-filters-grid">
          <div className="acct-filter-group">
            <label>Desde (Fecha)</label>
            <input
              type="date"
              value={dateFrom}
              onChange={e => { setDateFrom(e.target.value); setCurrentPage(1); }}
            />
          </div>

          <div className="acct-filter-group">
            <label>Hasta (Fecha)</label>
            <input
              type="date"
              value={dateTo}
              onChange={e => { setDateTo(e.target.value); setCurrentPage(1); }}
            />
          </div>

          <div className="acct-filter-group acct-filter-group--seller">
            <label>Vendedor</label>
            <BentoSelect
              value={sellerFilter}
              onChange={val => { setSellerFilter(val); setCurrentPage(1); }}
              options={uniqueSellers.map(u => ({
                value: String(u.id),
                label: u.name,
                role: 'vendedor'
              }))}
              placeholder="Todos los vendedores"
              allSublabel="Mostrar cartera de todo el equipo"
              searchPlaceholder="Buscar vendedor..."
              headerTitle="VENDEDORES"
              kind="user"
            />
          </div>

          <div className="acct-filter-group">
            <label>Estado de Cartera</label>
            <select
              value={statusTab}
              onChange={e => { setStatusTab(e.target.value); setCurrentPage(1); }}
            >
              <option value="ALL">Todos los estados</option>
              <option value="OVERDUE">Vencidos</option>
              <option value="DUE_SOON">Por Vencer</option>
              <option value="UP_TO_DATE">Al Día</option>
              <option value="CREDIT">Saldo a Favor</option>
            </select>
          </div>

          <div className="acct-filter-group">
            <label>Salón / Área</label>
            <select
              value={salonFilter}
              onChange={e => { setSalonFilter(e.target.value); setCurrentPage(1); }}
            >
              <option value="">Todos los salones</option>
              {uniqueSalones.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="acct-filter-group">
            <label>Tipo Institución</label>
            <select
              value={institutionTypeFilter}
              onChange={e => { setInstitutionTypeFilter(e.target.value); setCurrentPage(1); }}
            >
              <option value="">Todas las instituciones</option>
              <option value="Corporativo">Corporativo / Empresa</option>
              <option value="Gobierno">Gobierno / Institución</option>
              <option value="Particular">Particular / Social</option>
              <option value="ONG">ONG / Fundación</option>
            </select>
          </div>
        </div>

        {/* Fila 3: Filtros Activos + Botón Aplicar */}
        <div className="acct-active-tags-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Filtros aplicados:</span>
            
            {appliedSearch && (
              <span className="acct-tag-pill">
                Búsqueda: "{appliedSearch}"
                <button type="button" onClick={handleClearSearch}><X size={11} /></button>
              </span>
            )}

            {sellerFilter && (
              <span className="acct-tag-pill">
                Vendedor: {uniqueSellers.find(u => u.id === sellerFilter)?.name || sellerFilter}
                <button type="button" onClick={() => setSellerFilter('')}><X size={11} /></button>
              </span>
            )}

            {(dateFrom || dateTo) && (
              <span className="acct-tag-pill">
                Período: {dateFrom || 'Inicio'} a {dateTo || 'Hoy'}
                <button type="button" onClick={() => { setDateFrom(''); setDateTo(''); }}><X size={11} /></button>
              </span>
            )}

            {statusTab !== 'ALL' && (
              <span className="acct-tag-pill">
                Estado: {statusTab}
                <button type="button" onClick={() => setStatusTab('ALL')}><X size={11} /></button>
              </span>
            )}

            {salonFilter && (
              <span className="acct-tag-pill">
                Salón: {salonFilter}
                <button type="button" onClick={() => setSalonFilter('')}><X size={11} /></button>
              </span>
            )}

            {institutionTypeFilter && (
              <span className="acct-tag-pill">
                Institución: {institutionTypeFilter}
                <button type="button" onClick={() => setInstitutionTypeFilter('')}><X size={11} /></button>
              </span>
            )}

            {!appliedSearch && !sellerFilter && !dateFrom && !dateTo && statusTab === 'ALL' && !salonFilter && !institutionTypeFilter && (
              <span style={{ fontSize: '11px', color: '#94a3b8', fontStyle: 'italic' }}>Ninguno (Mostrando cartera completa)</span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              onClick={handleResetFilters}
              style={{
                background: 'none', border: 'none', color: '#64748b',
                fontSize: '11.5px', fontWeight: 600, cursor: 'pointer'
              }}
            >
              Restablecer filtros
            </button>

            <button
              type="button"
              onClick={handleTriggerSearch}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                background: '#2563eb', color: '#ffffff', border: 'none',
                borderRadius: '8px', padding: '7px 16px', fontSize: '12px',
                fontWeight: 700, cursor: 'pointer', boxShadow: '0 2px 6px rgba(37, 99, 235, 0.25)'
              }}
            >
              <Filter size={13} strokeWidth={2.2} />
              <span>Aplicar Filtros</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── TABLA DE CARTERA DETALLADA ── */}
      <div className="acct-table-card">
        {/* Cabecera de la Tabla */}
        <div className="acct-table-card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a' }}>
              Instituciones y Cartera Detallada
            </span>
            <span style={{
              background: '#f1f5f9', color: '#475569', fontSize: '11px', fontWeight: 700,
              padding: '2px 8px', borderRadius: '12px'
            }}>
              Mostrando {accounts.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} - {Math.min(currentPage * pageSize, accounts.length)} de {accounts.length}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Ordenar por:</span>
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value)}
              style={{
                background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px',
                padding: '5px 10px', fontSize: '11.5px', fontWeight: 600, color: '#0f172a'
              }}
            >
              <option value="PENDING_DESC">Mayor saldo pendiente</option>
              <option value="PENDING_ASC">Menor saldo pendiente</option>
              <option value="NET_DESC">Mayor venta neta</option>
              <option value="NAME_ASC">Alfabético (A - Z)</option>
              <option value="DUE_ASC">Próximo vencimiento</option>
            </select>
          </div>
        </div>

        {/* Tabla */}
        <div className="acct-table-wrapper">
          <table className="acct-table">
            <thead>
              <tr>
                <th className="acct-col-status">INDICADOR / ESTADO</th>
                <th className="acct-col-company">INSTITUCIÓN / EVENTO</th>
                <th className="acct-col-contact">CONTACTO</th>
                <th className="acct-col-events">EVENTOS</th>
                <th className="acct-col-net">VENTA NETA</th>
                <th className="acct-col-collected">COBRADO</th>
                <th className="acct-col-pending">PENDIENTE</th>
                <th className="acct-col-credit">SALDO FAVOR</th>
                <th className="acct-col-due">PROPUESTA COBRO</th>
                <th className="acct-col-actions">ACCIONES</th>
              </tr>
            </thead>
            <tbody>
              {paginatedAccounts.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ padding: '36px', textAlign: 'center', color: '#94a3b8' }}>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: '#64748b' }}>No se encontraron empresas con los filtros actuales.</div>
                    <div style={{ fontSize: '12px', marginTop: '4px' }}>Intenta cambiar el término de búsqueda o restablecer los filtros.</div>
                  </td>
                </tr>
              ) : (
                paginatedAccounts.map(account => {
                  const isExpanded = expandedAccounts.has(account.key);
                  const isOverdue = account.collectionTone === 'overdue';
                  const isDue = account.collectionTone === 'due';
                  const isCredit = account.collectionTone === 'credit';
                  const amortPct = account.netAmount > 0 ? (account.collectedAmount / account.netAmount) * 100 : 0;
                  const currentTab = getDetailTab(account.key);

                  return (
                    <Fragment key={account.key}>
                      <tr style={{ background: isExpanded ? '#f8fafc' : '#ffffff' }}>
                        {/* Indicador / Estado */}
                        <td className="acct-col-status">
                          {isOverdue ? (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: '5px',
                              background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca',
                              padding: '3px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 700
                            }}>
                              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#dc2626' }}></span>
                              {account.collectionBadgeText}
                            </span>
                          ) : isDue ? (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: '5px',
                              background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a',
                              padding: '3px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 700
                            }}>
                              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#f59e0b' }}></span>
                              {account.collectionBadgeText}
                            </span>
                          ) : isCredit ? (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: '5px',
                              background: '#f5f3ff', color: '#6d28d9', border: '1px solid #ddd6fe',
                              padding: '3px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 700
                            }}>
                              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#8b5cf6' }}></span>
                              Saldo a Favor
                            </span>
                          ) : (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: '5px',
                              background: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0',
                              padding: '3px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 700
                            }}>
                              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#16a34a' }}></span>
                              Al Día
                            </span>
                          )}
                        </td>

                        {/* Institución / Evento */}
                        <td className="acct-col-company">
                          <div style={{ fontWeight: 800, fontSize: '12.5px', color: '#0f172a', textTransform: 'uppercase' }}>
                            {account.companyName}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                            <User size={11} strokeWidth={2} />
                            <span>Ejecutivo: {account.primarySeller}</span>
                          </div>
                        </td>

                        {/* Contacto */}
                        <td className="acct-col-contact">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', fontWeight: 600, color: '#334155' }}>
                            <Phone size={11} strokeWidth={2} color="#64748b" />
                            <span>{account.contactPhone || account.rows?.[0]?.quote?.contact || 'S/N'}</span>
                          </div>
                          <div style={{ fontSize: '10.5px', color: '#64748b', marginTop: '2px' }}>
                            {account.pendingEventsCount} pend. • {account.paidEventsCount} al día
                          </div>
                        </td>

                        {/* Eventos */}
                        <td className="acct-col-events">
                          <span style={{
                            background: '#f1f5f9', color: '#0f172a', fontSize: '11.5px', fontWeight: 800,
                            padding: '3px 8px', borderRadius: '6px'
                          }}>
                            {account.eventsCount}
                          </span>
                        </td>

                        {/* Venta Neta */}
                        <td className="acct-col-net">
                          {formatMoney(account.netAmount)}
                        </td>

                        {/* Cobrado */}
                        <td className="acct-col-collected">
                          <div style={{ fontWeight: 800, fontSize: '12px', color: '#16a34a' }}>
                            {formatMoney(account.collectedAmount)}
                          </div>
                          <div style={{ fontSize: '10px', color: '#16a34a', fontWeight: 600 }}>
                            {amortPct.toFixed(1)}% amortizado
                          </div>
                        </td>

                        {/* Pendiente */}
                        <td className="acct-col-pending" style={{ color: account.pendingAmount > 0 ? '#dc2626' : '#16a34a', fontWeight: 800, fontSize: '12.5px' }}>
                          {formatMoney(account.pendingAmount)}
                        </td>

                        {/* Saldo Favor */}
                        <td className="acct-col-credit" style={{ color: account.creditAmount > 0 ? '#7c3aed' : '#64748b', fontWeight: account.creditAmount > 0 ? 800 : 500, fontSize: '12px' }}>
                          {formatMoney(account.creditAmount)}
                        </td>

                        {/* Propuesta Cobro */}
                        <td className="acct-col-due">
                          <div style={{ fontSize: '11px', color: '#475569', fontWeight: 600 }}>
                            {account.collectionDueLabel}
                          </div>
                          {account.pendingAmount > 0 && (
                            <div style={{
                              display: 'inline-flex', alignItems: 'center', gap: '4px',
                              background: '#fef9c3', color: '#854d0e', border: '1px solid #fde047',
                              padding: '2px 6px', borderRadius: '4px', fontSize: '9.5px', fontWeight: 800, marginTop: '2px'
                            }}>
                              <Calendar size={9} />
                              <span>{account.collectionEta}</span>
                            </div>
                          )}
                        </td>

                        {/* Acciones */}
                        <td className="acct-col-actions">
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
                            <button
                              type="button"
                              className={`acct-btn-detail ${isExpanded ? 'is-active' : ''}`}
                              onClick={() => toggleExpandAccount(account.key)}
                              title={isExpanded ? "Ocultar desglose" : "Consultar desglose por eventos, contactos y amortizaciones"}
                            >
                              <span>Detalle</span>
                              {isExpanded ? <ChevronUp size={12} strokeWidth={2.2} /> : <ChevronDown size={12} strokeWidth={2.2} />}
                            </button>

                            <button
                              type="button"
                              className="acct-btn-state"
                              onClick={() => setActiveStatementCompanyId(account.key)}
                              title="Ver estado de cuenta específico del cliente seleccionado al instante"
                            >
                              <FileText size={12} strokeWidth={2} />
                              <span>Estado</span>
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* ── FILA EXPANDIDA: DESGLOSE COMPLETO (EVENTOS, CONTACTOS, AMORTIZACIONES) ── */}
                      {isExpanded && (
                        <tr style={{ background: '#f8fafc' }}>
                          <td colSpan={10} style={{ padding: '12px 20px 18px 24px', borderLeft: '4px solid #2563eb' }}>
                            <div className="acct-expanded-box">
                              {/* Barra Superior de Pestañas */}
                              <div className="acct-detail-tabs-bar">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginRight: '14px' }}>
                                  <Building2 size={15} color="#2563eb" />
                                  <span style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a' }}>
                                    {account.companyName}
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  className={`acct-detail-tab-btn ${currentTab === 'events' ? 'is-active' : ''}`}
                                  onClick={() => setDetailTab(account.key, 'events')}
                                >
                                  <Calendar size={13} />
                                  <span>Eventos Registrados</span>
                                  <span className="acct-detail-tab-badge">{account.rows.length}</span>
                                </button>

                                <button
                                  type="button"
                                  className={`acct-detail-tab-btn ${currentTab === 'contacts' ? 'is-active' : ''}`}
                                  onClick={() => setDetailTab(account.key, 'contacts')}
                                >
                                  <User size={13} />
                                  <span>Contactos & Asesor</span>
                                </button>

                                <button
                                  type="button"
                                  className={`acct-detail-tab-btn ${currentTab === 'amortizations' ? 'is-active' : ''}`}
                                  onClick={() => setDetailTab(account.key, 'amortizations')}
                                >
                                  <CreditCard size={13} />
                                  <span>Trazabilidad de Amortizaciones</span>
                                  <span className="acct-detail-tab-badge">{account.advancesCount}</span>
                                </button>

                                <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <button
                                    type="button"
                                    onClick={() => setActiveStatementCompanyId(account.key)}
                                    title="Ver estado de cuenta de la empresa"
                                    style={{
                                      background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe',
                                      borderRadius: '6px', padding: '4px 10px', fontSize: '11px', fontWeight: 700,
                                      cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px'
                                    }}
                                  >
                                    <FileText size={12} />
                                    <span>Ver Estado Corporativo</span>
                                  </button>
                                </div>
                              </div>

                              {/* ── CONTENIDO PESTAÑA 1: EVENTOS ── */}
                              {currentTab === 'events' && (
                                <div style={{ overflowX: 'auto' }}>
                                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px' }}>
                                    <thead>
                                      <tr style={{ background: '#f8fafc', color: '#475569', fontWeight: 700, borderBottom: '1px solid #e2e8f0' }}>
                                        <th style={{ padding: '8px 10px', textAlign: 'left' }}>Fecha</th>
                                        <th style={{ padding: '8px 10px', textAlign: 'left' }}>Folio / Cotización</th>
                                        <th style={{ padding: '8px 10px', textAlign: 'left' }}>Nombre Evento</th>
                                        <th style={{ padding: '8px 10px', textAlign: 'left' }}>Salón</th>
                                        <th style={{ padding: '8px 10px', textAlign: 'left' }}>Vendedor</th>
                                        <th style={{ padding: '8px 10px', textAlign: 'right' }}>Venta Neta</th>
                                        <th style={{ padding: '8px 10px', textAlign: 'right' }}>Cobrado</th>
                                        <th style={{ padding: '8px 10px', textAlign: 'right' }}>Saldo Pendiente</th>
                                        <th style={{ padding: '8px 10px', textAlign: 'center' }}>Acciones del Evento</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {account.rows.map(evRow => {
                                        const evAmortPct = evRow.total > 0 ? (evRow.advancesTotal / evRow.total) * 100 : 0;
                                        return (
                                          <tr key={evRow.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                            <td style={{ padding: '7px 10px', fontWeight: 600 }}>{evRow.eventDate}</td>
                                            <td style={{ padding: '7px 10px', fontWeight: 800, color: '#0284c7' }}>
                                              {evRow.folio || evRow.refId}
                                            </td>
                                            <td style={{ padding: '7px 10px', fontWeight: 700, color: '#0f172a' }}>{evRow.name}</td>
                                            <td style={{ padding: '7px 10px', color: '#475569' }}>{evRow.salon}</td>
                                            <td style={{ padding: '7px 10px', color: '#475569' }}>{evRow.userName}</td>
                                            <td style={{ padding: '7px 10px', textAlign: 'right', fontWeight: 700 }}>
                                              {formatMoney(evRow.total)}
                                              {evRow.hasTip && evRow.tip > 0 && (
                                                <div style={{ fontSize: '9.5px', color: '#059669', fontWeight: 700, marginTop: '2px' }}>
                                                  + Propina: {formatMoney(evRow.tip)}
                                                </div>
                                              )}
                                            </td>
                                            <td style={{ padding: '7px 10px', textAlign: 'right' }}>
                                              <div style={{ color: '#16a34a', fontWeight: 700 }}>{formatMoney(evRow.advancesTotal)}</div>
                                              <div style={{ fontSize: '10px', color: '#15803d' }}>{evAmortPct.toFixed(1)}%</div>
                                            </td>
                                            <td style={{ padding: '7px 10px', textAlign: 'right', fontWeight: 800, color: evRow.balancePending > 0 ? '#dc2626' : '#16a34a' }}>
                                              {formatMoney(evRow.balancePending)}
                                            </td>
                                            <td style={{ padding: '7px 10px', textAlign: 'center' }}>
                                              <div style={{ display: 'inline-flex', gap: '6px' }}>
                                                <button
                                                  type="button"
                                                  className="acct-btn-subrow-pay"
                                                  onClick={() => {
                                                    setActiveEventStatementRow(evRow);
                                                    setShowAdvanceForm(true);
                                                  }}
                                                  title="Aplicar abono o registrar cobro a este evento"
                                                >
                                                  <CreditCard size={12} />
                                                  <span>Aplicar Pago</span>
                                                </button>

                                                <button
                                                  type="button"
                                                  className="acct-btn-subrow-state"
                                                  onClick={() => setActiveEventStatementRow(evRow)}
                                                  title="Abrir hoja formal del estado de cuenta de este evento"
                                                >
                                                  <FileText size={12} />
                                                  <span>Estado</span>
                                                </button>

                                                <button
                                                  type="button"
                                                  className="acct-btn-cancel-form"
                                                  onClick={() => { onClose?.(); navigate(`/reserva/${evRow.actionEventId}`); }}
                                                  style={{ height: '26px', minHeight: '26px', padding: '0 8px', fontSize: '10.5px' }}
                                                  title="Abrir detalles de la reserva en el calendario"
                                                >
                                                  <span>Reserva</span>
                                                </button>
                                              </div>
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              )}

                              {/* ── CONTENIDO PESTAÑA 2: CONTACTOS ── */}
                              {currentTab === 'contacts' && (
                                <div className="acct-contact-grid">
                                  <div className="acct-contact-item">
                                    <div className="acct-contact-item-icon"><User size={16} /></div>
                                    <div>
                                      <div className="acct-contact-item-label">Contacto Registrado</div>
                                      <div className="acct-contact-item-value">{account.rows[0]?.clientName || account.rows[0]?.manager || account.companyName}</div>
                                    </div>
                                  </div>

                                  <div className="acct-contact-item">
                                    <div className="acct-contact-item-icon" style={{ background: '#f0fdf4', color: '#16a34a' }}><Phone size={16} /></div>
                                    <div>
                                      <div className="acct-contact-item-label">Teléfono Directo</div>
                                      <div className="acct-contact-item-value">
                                        {account.contactPhone ? (
                                          <a href={`tel:${account.contactPhone.replace(/\s+/g, '')}`} className="acct-contact-link">
                                            {account.contactPhone}
                                          </a>
                                        ) : (
                                          <span style={{ color: '#94a3b8' }}>No registrado</span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="acct-contact-item">
                                    <div className="acct-contact-item-icon" style={{ background: '#f5f3ff', color: '#7c3aed' }}><FileText size={16} /></div>
                                    <div>
                                      <div className="acct-contact-item-label">Correo Electrónico</div>
                                      <div className="acct-contact-item-value">
                                        {account.rows[0]?.managerEmail ? (
                                          <a href={`mailto:${account.rows[0].managerEmail}`} className="acct-contact-link">
                                            {account.rows[0].managerEmail}
                                          </a>
                                        ) : (
                                          <span style={{ color: '#94a3b8' }}>No registrado</span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="acct-contact-item">
                                    <div className="acct-contact-item-icon" style={{ background: '#fffbeb', color: '#b45309' }}><User size={16} /></div>
                                    <div>
                                      <div className="acct-contact-item-label">Ejecutivo Comercial</div>
                                      <div className="acct-contact-item-value">{account.primarySeller}</div>
                                    </div>
                                  </div>

                                  <div className="acct-contact-item">
                                    <div className="acct-contact-item-icon" style={{ background: '#f1f5f9', color: '#475569' }}><Building2 size={16} /></div>
                                    <div>
                                      <div className="acct-contact-item-label">Tipo de Institución</div>
                                      <div className="acct-contact-item-value">{account.companyType || 'Corporativo / Privado'}</div>
                                    </div>
                                  </div>

                                  <div className="acct-contact-item">
                                    <div className="acct-contact-item-icon" style={{ background: '#ecfdf5', color: '#059669' }}><CheckCircle2 size={16} /></div>
                                    <div>
                                      <div className="acct-contact-item-label">Resumen de Eventos</div>
                                      <div className="acct-contact-item-value">
                                        {account.eventsCount} eventos ({account.paidEventsCount} al día, {account.pendingEventsCount} con saldo)
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              )}

                              {/* ── CONTENIDO PESTAÑA 3: TRAZABILIDAD DE AMORTIZACIONES ── */}
                              {currentTab === 'amortizations' && (
                                <div>
                                  <div className="acct-amort-summary-bar">
                                    <div className="acct-amort-stat">
                                      <span className="acct-amort-stat-label">Venta Neta Total</span>
                                      <span className="acct-amort-stat-val" style={{ color: '#0f172a' }}>{formatMoney(account.netAmount)}</span>
                                    </div>
                                    <div className="acct-amort-stat">
                                      <span className="acct-amort-stat-label">Total Amortizado</span>
                                      <span className="acct-amort-stat-val" style={{ color: '#16a34a' }}>{formatMoney(account.collectedAmount)}</span>
                                    </div>
                                    <div className="acct-amort-progress-container">
                                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 800, color: '#166534', marginBottom: '3px' }}>
                                        <span>Cobertura</span>
                                        <span>{amortPct.toFixed(1)}%</span>
                                      </div>
                                      <div className="acct-amort-progress-bar">
                                        <div className="acct-amort-progress-fill" style={{ width: `${Math.min(100, amortPct)}%` }}></div>
                                      </div>
                                    </div>
                                    <div className="acct-amort-stat">
                                      <span className="acct-amort-stat-label">Saldo por Amortizar</span>
                                      <span className="acct-amort-stat-val" style={{ color: account.pendingAmount > 0 ? '#dc2626' : '#16a34a' }}>
                                        {formatMoney(account.pendingAmount)}
                                      </span>
                                    </div>
                                  </div>

                                  {(() => {
                                    const allAdvances = [];
                                    for (const r of account.rows) {
                                      if (Array.isArray(r.advances)) {
                                        for (const adv of r.advances) {
                                          allAdvances.push({ ...adv, eventFolio: r.folio || r.refId, eventName: r.name, evRow: r });
                                        }
                                      }
                                    }
                                    allAdvances.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

                                    if (allAdvances.length === 0) {
                                      return (
                                        <div style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                                          <Coins size={28} color="#94a3b8" style={{ marginBottom: '6px' }} />
                                          <div style={{ fontSize: '13px', fontWeight: 700, color: '#334155' }}>No se registran abonos en la cartera de esta institución</div>
                                          <div style={{ fontSize: '11.5px', marginTop: '4px' }}>Haz clic en "Aplicar Pago" en la pestaña de eventos para ingresar el primer anticipo o liquidación.</div>
                                        </div>
                                      );
                                    }

                                    return (
                                      <div style={{ overflowX: 'auto' }}>
                                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px' }}>
                                          <thead>
                                            <tr style={{ background: '#f8fafc', color: '#475569', fontWeight: 700, borderBottom: '1px solid #e2e8f0' }}>
                                              <th style={{ padding: '8px 10px', textAlign: 'left' }}>Fecha</th>
                                              <th style={{ padding: '8px 10px', textAlign: 'left' }}>Evento / Folio</th>
                                              <th style={{ padding: '8px 10px', textAlign: 'left' }}>Método de Pago</th>
                                              <th style={{ padding: '8px 10px', textAlign: 'left' }}>No. Boleta / Ref</th>
                                              <th style={{ padding: '8px 10px', textAlign: 'left' }}>Aplicado Por</th>
                                              <th style={{ padding: '8px 10px', textAlign: 'right' }}>Monto Abono</th>
                                              <th style={{ padding: '8px 10px', textAlign: 'center' }}>Acciones</th>
                                            </tr>
                                          </thead>
                                          <tbody>
                                            {allAdvances.map((adv, idx) => (
                                              <tr key={adv.id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                <td style={{ padding: '8px 10px', fontWeight: 600 }}>{adv.date || '—'}</td>
                                                <td style={{ padding: '8px 10px' }}>
                                                  <span style={{ fontWeight: 800, color: '#0284c7' }}>{adv.eventFolio}</span>
                                                  <span style={{ color: '#64748b', marginLeft: '6px', fontSize: '11px' }}>({adv.eventName})</span>
                                                </td>
                                                <td style={{ padding: '8px 10px', fontWeight: 600, color: '#334155' }}>
                                                  {adv.paymentType || 'Efectivo'}
                                                </td>
                                                <td style={{ padding: '8px 10px', color: '#475569' }}>
                                                  {adv.receiptNumber || adv.boletaNumber || 'S/N'}
                                                </td>
                                                <td style={{ padding: '8px 10px', color: '#475569' }}>
                                                  {adv.userName || adv.createdByName || adv.appliedByName || 'Sistema'}
                                                </td>
                                                <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 800, color: '#16a34a' }}>
                                                  {formatMoney(adv.amount)}
                                                </td>
                                                <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                                                  <div style={{ display: 'inline-flex', gap: '4px' }}>
                                                    {adv.voucherImage && (
                                                      <button
                                                        type="button"
                                                        className="acct-btn-row-action is-voucher"
                                                        onClick={() => setPreviewVoucher(adv.voucherImage)}
                                                        title="Ver boleta o comprobante bancario"
                                                      >
                                                        <Eye size={11} />
                                                        <span>Ver Boleta</span>
                                                      </button>
                                                    )}
                                                    <button
                                                      type="button"
                                                      className="acct-btn-subrow-state"
                                                      onClick={() => setActiveEventStatementRow(adv.evRow)}
                                                      title="Ver estado de cuenta de este evento"
                                                      style={{ height: '24px', minHeight: '24px', padding: '0 7px', fontSize: '10.5px' }}
                                                    >
                                                      <FileText size={11} />
                                                      <span>Ver Evento</span>
                                                    </button>
                                                  </div>
                                                </td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    );
                                  })()}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Barra de Paginación */}
        <div className="acct-pagination-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>Registros por página:</span>
            <select
              value={pageSize}
              onChange={e => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}
              style={{
                background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '6px',
                padding: '3px 8px', fontSize: '11.5px', fontWeight: 600, color: '#0f172a'
              }}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
            <span style={{ color: '#cbd5e1' }}>|</span>
            <span>
              {accounts.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} - {Math.min(currentPage * pageSize, accounts.length)} de {accounts.length} empresas
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => handlePageChange(currentPage - 1)}
              style={{
                background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '6px',
                padding: '4px 10px', fontSize: '11.5px', fontWeight: 600, color: currentPage <= 1 ? '#cbd5e1' : '#334155',
                cursor: currentPage <= 1 ? 'not-allowed' : 'pointer'
              }}
            >
              Anterior
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(p => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1)
              .map((p, idx, arr) => (
                <Fragment key={p}>
                  {idx > 0 && arr[idx - 1] !== p - 1 && <span style={{ padding: '0 4px', color: '#94a3b8' }}>...</span>}
                  <button
                    type="button"
                    onClick={() => handlePageChange(p)}
                    style={{
                      background: currentPage === p ? '#0284c7' : '#ffffff',
                      color: currentPage === p ? '#ffffff' : '#334155',
                      border: '1px solid',
                      borderColor: currentPage === p ? '#0284c7' : '#cbd5e1',
                      borderRadius: '6px', minWidth: '28px', height: '28px',
                      fontSize: '11.5px', fontWeight: 700, cursor: 'pointer'
                    }}
                  >
                    {p}
                  </button>
                </Fragment>
              ))}

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => handlePageChange(currentPage + 1)}
              style={{
                background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '6px',
                padding: '4px 10px', fontSize: '11.5px', fontWeight: 600, color: currentPage >= totalPages ? '#cbd5e1' : '#334155',
                cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer'
              }}
            >
              Siguiente
            </button>
          </div>
        </div>
      </div>
      </div>
  );
}
