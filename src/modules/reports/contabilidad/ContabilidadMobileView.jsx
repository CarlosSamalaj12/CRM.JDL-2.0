import { AlertCircle, AlertTriangle, Building2, Calendar, Check, ChevronRight, ChevronUp, Clock, Coins, CreditCard, Eye, FileText, Filter, Landmark, Phone, RotateCcw, Search, Sparkles, User, X } from 'lucide-react';
import { Fragment } from 'react';
import { createPortal } from 'react-dom';
import { formatCompactMoney, formatDateEs, formatMoney, getAccountInitials, getAccountToneStyles, renderFormattedParts } from './contabilidadUtils';

export default function ContabilidadMobileView({ accounts, allAccounts, currentPage, dateFrom, dateTo, expandedAccounts, getDetailTab, handleClearSearch, handleDatePreset, handlePageChange, handleResetFilters, handleResetSecondaryFilters, handleTriggerSearch, pageSize, paginatedAccounts, salonFilter, searchDraft, secondaryFiltersCount, sellerFilter, setActiveEventStatementRow, setActiveStatementCompanyId, setCurrentPage, setDateFrom, setDateTo, setDetailTab, setPreviewVoucher, setSalonFilter, setSearchDraft, setSellerFilter, setShowAdvanceForm, setShowMobileFilters, setSortBy, setStatusTab, showMobileFilters, sortBy, statusCounts, statusTab, summary, toggleExpandAccount, totalPages, uniqueSalones, uniqueSellers }) {
  return (
      <div className="acct-mobile-view">
        {/* 1. Diagnóstico de Cartera Móvil */}
        <div className="acct-mobile-diagnostic-card">
          <div className="acct-mobile-diagnostic-icon">
            <AlertCircle size={18} color="#0284c7" />
          </div>
          <div className="acct-mobile-diagnostic-content">
            <div className="acct-mobile-diagnostic-title">Diagnóstico de Cartera</div>
            <div className="acct-mobile-diagnostic-text">
              Cartera de <strong>{allAccounts.length} empresas</strong> cotizadas por{' '}
              <strong>{formatCompactMoney(summary.netAmount)}</strong>. Existen{' '}
              <span className="acct-overdue-pill-highlight">
                {summary.overdueCount} instituciones vencidas
              </span>{' '}
              que requieren gestión de cobro hoy.
            </div>
          </div>
        </div>

        {/* 2. Resumen Financiero QTZ (Carrusel Deslizable) */}
        <div className="acct-mobile-carousel-header">
          <span className="acct-mobile-carousel-title">
            RESUMEN FINANCIERO <span style={{ color: '#94a3b8', fontSize: '11px', fontWeight: 700 }}>QTZ</span>
          </span>
          <span className="acct-mobile-carousel-hint">Deslizar →</span>
        </div>

        <div className="acct-mobile-kpi-carousel">
          {/* Card 1: Saldo Pendiente */}
          <div className="acct-mobile-kpi-slide is-pending">
            <div className="acct-mobile-kpi-slide-header">
              <span className="acct-mobile-kpi-slide-label">SALDO PENDIENTE</span>
              <span className="acct-mobile-kpi-slide-pill is-mora">● {summary.overdueCount} Mora</span>
            </div>
            <div className="acct-mobile-kpi-slide-amount">
              {renderFormattedParts(summary.pendingAmount, '#e11d48')}
            </div>
            <div className="acct-mobile-kpi-slide-footer">
              <span style={{ color: '#e11d48', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 700 }}>
                <AlertTriangle size={12} strokeWidth={2.2} /> Requiere cobro
              </span>
              <span style={{ color: '#64748b', fontWeight: 600 }}>
                {summary.netAmount > 0 ? ((summary.pendingAmount / summary.netAmount) * 100).toFixed(1) : '0.0'}% cartera
              </span>
            </div>
            <div className="acct-mobile-kpi-slide-bar">
              <div
                className="acct-mobile-kpi-slide-fill is-pending"
                style={{ width: `${Math.min(100, summary.netAmount > 0 ? (summary.pendingAmount / summary.netAmount) * 100 : 0)}%` }}
              />
            </div>
          </div>

          {/* Card 2: Venta Neta */}
          <div className="acct-mobile-kpi-slide is-net">
            <div className="acct-mobile-kpi-slide-header">
              <span className="acct-mobile-kpi-slide-label">VENTA NETA</span>
              <span className="acct-mobile-kpi-slide-icon" style={{ background: '#f0f9ff', color: '#0284c7' }}>
                <Coins size={14} strokeWidth={2.2} />
              </span>
            </div>
            <div className="acct-mobile-kpi-slide-amount">
              {renderFormattedParts(summary.netAmount, '#0284c7')}
            </div>
            <div className="acct-mobile-kpi-slide-footer">
              <span style={{ color: '#64748b', fontWeight: 600 }}>Total cotizado y confirmado</span>
              <span style={{ color: '#0f172a', fontWeight: 700 }}>{summary.totalEvents} eventos</span>
            </div>
          </div>

          {/* Card 3: Cobrado */}
          <div className="acct-mobile-kpi-slide is-collected">
            <div className="acct-mobile-kpi-slide-header">
              <span className="acct-mobile-kpi-slide-label">COBRADO</span>
              <span className="acct-mobile-kpi-slide-pill is-success">{summary.amortizationRate.toFixed(1)}%</span>
            </div>
            <div className="acct-mobile-kpi-slide-amount">
              {renderFormattedParts(summary.collectedAmount, '#16a34a')}
            </div>
            <div className="acct-mobile-kpi-slide-footer">
              <span style={{ color: '#16a34a', fontWeight: 700 }}>{summary.totalAdvances} pagos conciliados</span>
            </div>
            <div className="acct-mobile-kpi-slide-bar">
              <div
                className="acct-mobile-kpi-slide-fill is-collected"
                style={{ width: `${Math.min(100, summary.amortizationRate)}%` }}
              />
            </div>
          </div>

          {/* Card 4: Saldo a Favor */}
          <div className="acct-mobile-kpi-slide is-credit">
            <div className="acct-mobile-kpi-slide-header">
              <span className="acct-mobile-kpi-slide-label">SALDO A FAVOR</span>
              <span className="acct-mobile-kpi-slide-icon" style={{ background: '#f5f3ff', color: '#9333ea' }}>
                <Sparkles size={14} strokeWidth={2.2} />
              </span>
            </div>
            <div className="acct-mobile-kpi-slide-amount">
              {renderFormattedParts(summary.creditAmount, '#9333ea')}
            </div>
            <div className="acct-mobile-kpi-slide-footer">
              <span style={{ color: '#64748b', fontWeight: 600 }}>Disponible para aplicación</span>
            </div>
          </div>

          {/* Card 5: Instituciones */}
          <div className="acct-mobile-kpi-slide is-institutions">
            <div className="acct-mobile-kpi-slide-header">
              <span className="acct-mobile-kpi-slide-label">INSTITUCIONES</span>
              <span className="acct-mobile-kpi-slide-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>
                <Landmark size={14} strokeWidth={2.2} />
              </span>
            </div>
            <div className="acct-mobile-kpi-slide-amount">
              <span style={{ fontWeight: 900 }}>{allAccounts.length}</span>{' '}
              <span style={{ fontSize: '13px', color: '#64748b', fontWeight: 600 }}>cuentas</span>
            </div>
            <div className="acct-mobile-kpi-slide-footer">
              <span style={{ color: '#64748b', fontWeight: 600 }}>{summary.totalEvents} eventos registrados</span>
            </div>
          </div>
        </div>

        {/* 3. Buscador Móvil + Botón de Filtros */}
        <div className="acct-mobile-search-wrapper">
          <div className="acct-mobile-search-bar">
            <Search size={16} color="#94a3b8" />
            <input
              type="text"
              value={searchDraft}
              onChange={e => setSearchDraft(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleTriggerSearch(e); }}
              placeholder="Buscar empresa, cotización, contacto..."
              className="acct-mobile-search-input"
            />
            {searchDraft && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="acct-mobile-clear-btn"
                title="Limpiar búsqueda"
              >
                <X size={14} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowMobileFilters(true)}
              className={`acct-mobile-filter-btn ${secondaryFiltersCount > 0 ? 'has-active' : ''}`}
              title="Filtros de Cartera"
            >
              <Filter size={15} strokeWidth={2.2} />
              {secondaryFiltersCount > 0 && (
                <span className="acct-mobile-filter-badge">{secondaryFiltersCount}</span>
              )}
            </button>
          </div>

          {/* Tira de Filtros Activos (Quick Removable Chips) */}
          {secondaryFiltersCount > 0 && (
            <div className="acct-mobile-active-chips-strip">
              <span className="acct-mobile-active-chips-label">Filtros:</span>
              {dateFrom && (
                <span className="acct-mobile-chip">
                  <span>Desde: {dateFrom}</span>
                  <button type="button" onClick={() => { setDateFrom(''); setCurrentPage(1); }}><X size={11} /></button>
                </span>
              )}
              {dateTo && (
                <span className="acct-mobile-chip">
                  <span>Hasta: {dateTo}</span>
                  <button type="button" onClick={() => { setDateTo(''); setCurrentPage(1); }}><X size={11} /></button>
                </span>
              )}
              {sellerFilter && (
                <span className="acct-mobile-chip">
                  <span>{uniqueSellers.find(u => String(u.id) === String(sellerFilter))?.name || 'Vendedor'}</span>
                  <button type="button" onClick={() => { setSellerFilter(''); setCurrentPage(1); }}><X size={11} /></button>
                </span>
              )}
              {salonFilter && (
                <span className="acct-mobile-chip">
                  <span>{salonFilter}</span>
                  <button type="button" onClick={() => { setSalonFilter(''); setCurrentPage(1); }}><X size={11} /></button>
                </span>
              )}
              <button
                type="button"
                className="acct-mobile-clear-all-chip"
                onClick={handleResetSecondaryFilters}
              >
                Limpiar todo
              </button>
            </div>
          )}
        </div>

        {/* Modal Bottom Sheet de Filtros Móviles */}
        {showMobileFilters && createPortal(
          <div
            className="acct-mobile-sheet-overlay"
            onClick={() => setShowMobileFilters(false)}
          >
            <div
              className="acct-mobile-sheet-container"
              onClick={e => e.stopPropagation()}
            >
              {/* Drag Handle */}
              <div className="acct-mobile-sheet-handle" />

              {/* Header */}
              <div className="acct-mobile-sheet-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Filter size={18} color="#2563eb" strokeWidth={2.4} />
                  <span style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>
                    Filtros de Cartera
                  </span>
                  {secondaryFiltersCount > 0 && (
                    <span className="acct-mobile-sheet-count-badge">{secondaryFiltersCount} activos</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowMobileFilters(false)}
                  className="acct-mobile-sheet-close-btn"
                  title="Cerrar filtros"
                >
                  <X size={18} strokeWidth={2.4} />
                </button>
              </div>

              {/* Body */}
              <div className="acct-mobile-sheet-body">
                {/* 1. Rango de Fechas */}
                <div className="acct-mobile-sheet-section">
                  <div className="acct-mobile-sheet-label">
                    <Calendar size={13} color="#64748b" />
                    <span>Fecha del Evento</span>
                  </div>

                  {/* Date Quick Presets */}
                  <div className="acct-mobile-date-presets">
                    <button
                      type="button"
                      className={`acct-date-preset-btn ${!dateFrom && !dateTo ? 'is-active' : ''}`}
                      onClick={() => handleDatePreset('ALL')}
                    >
                      Cualquiera
                    </button>
                    <button
                      type="button"
                      className="acct-date-preset-btn"
                      onClick={() => handleDatePreset('THIS_MONTH')}
                    >
                      Este Mes
                    </button>
                    <button
                      type="button"
                      className="acct-date-preset-btn"
                      onClick={() => handleDatePreset('NEXT_30')}
                    >
                      Próx. 30 días
                    </button>
                    <button
                      type="button"
                      className="acct-date-preset-btn"
                      onClick={() => handleDatePreset('THIS_YEAR')}
                    >
                      Este Año
                    </button>
                  </div>

                  <div className="acct-mobile-sheet-date-grid">
                    <div>
                      <span className="acct-sheet-sublabel">Desde:</span>
                      <input
                        type="date"
                        value={dateFrom}
                        onChange={e => setDateFrom(e.target.value)}
                        className="acct-sheet-input-date"
                      />
                    </div>
                    <div>
                      <span className="acct-sheet-sublabel">Hasta:</span>
                      <input
                        type="date"
                        value={dateTo}
                        onChange={e => setDateTo(e.target.value)}
                        className="acct-sheet-input-date"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Asesor / Ejecutivo */}
                <div className="acct-mobile-sheet-section">
                  <div className="acct-mobile-sheet-label">
                    <User size={13} color="#64748b" />
                    <span>Ejecutivo Comercial</span>
                  </div>
                  <select
                    value={sellerFilter}
                    onChange={e => setSellerFilter(e.target.value)}
                    className="acct-sheet-select"
                  >
                    <option value="">Todos los ejecutivos</option>
                    {uniqueSellers.map(u => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                  </select>
                </div>

                {/* 3. Salón / Área */}
                <div className="acct-mobile-sheet-section">
                  <div className="acct-mobile-sheet-label">
                    <Building2 size={13} color="#64748b" />
                    <span>Salón o Área</span>
                  </div>
                  <select
                    value={salonFilter}
                    onChange={e => setSalonFilter(e.target.value)}
                    className="acct-sheet-select"
                  >
                    <option value="">Todos los salones</option>
                    {uniqueSalones.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Footer */}
              <div className="acct-mobile-sheet-footer">
                <button
                  type="button"
                  onClick={() => { handleResetSecondaryFilters(); }}
                  className="acct-mobile-sheet-btn is-reset"
                >
                  <RotateCcw size={13} />
                  <span>Restablecer</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setCurrentPage(1); setShowMobileFilters(false); }}
                  className="acct-mobile-sheet-btn is-apply"
                >
                  <span>Aplicar Filtros</span>
                  {secondaryFiltersCount > 0 && <span>({secondaryFiltersCount})</span>}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* 4. Pestañas de Estado (Scroll Horizontal Idénticas a la Maqueta) */}
        <div className="acct-mobile-status-scroll">
          <button
            type="button"
            className={`acct-mobile-pill is-pill-all ${statusTab === 'ALL' ? 'is-active' : ''}`}
            onClick={() => { setStatusTab('ALL'); setCurrentPage(1); }}
          >
            <span>Todos</span>
            <span className="acct-mobile-pill-count">{statusCounts.all}</span>
          </button>

          <button
            type="button"
            className={`acct-mobile-pill is-pill-overdue ${statusTab === 'OVERDUE' ? 'is-active' : ''}`}
            onClick={() => { setStatusTab('OVERDUE'); setCurrentPage(1); }}
          >
            <span className="acct-pill-dot is-dot-overdue" />
            <span>Vencidos</span>
            <span className="acct-mobile-pill-count">{statusCounts.overdue}</span>
          </button>

          <button
            type="button"
            className={`acct-mobile-pill is-pill-due ${statusTab === 'DUE_SOON' ? 'is-active' : ''}`}
            onClick={() => { setStatusTab('DUE_SOON'); setCurrentPage(1); }}
          >
            <span className="acct-pill-dot is-dot-due" />
            <span>Por Vencer</span>
            <span className="acct-mobile-pill-count">{statusCounts.dueSoon}</span>
          </button>

          <button
            type="button"
            className={`acct-mobile-pill is-pill-ok ${statusTab === 'UP_TO_DATE' ? 'is-active' : ''}`}
            onClick={() => { setStatusTab('UP_TO_DATE'); setCurrentPage(1); }}
          >
            <span className="acct-pill-dot is-dot-ok" />
            <span>Al Día</span>
            <span className="acct-mobile-pill-count">{statusCounts.upToDate}</span>
          </button>

          <button
            type="button"
            className={`acct-mobile-pill is-pill-credit ${statusTab === 'CREDIT' ? 'is-active' : ''}`}
            onClick={() => { setStatusTab('CREDIT'); setCurrentPage(1); }}
          >
            <span className="acct-pill-dot is-dot-credit" />
            <span>Saldo a Favor</span>
            <span className="acct-mobile-pill-count">{statusCounts.credit}</span>
          </button>
        </div>

        {/* 5. Contador y Ordenamiento Móvil */}
        <div className="acct-mobile-meta-bar">
          <span className="acct-mobile-meta-count">
            Mostrando <strong>{accounts.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} - {Math.min(currentPage * pageSize, accounts.length)}</strong> de <strong>{accounts.length}</strong> cuentas
          </span>
          <div className="acct-mobile-sort-container">
            <span className="acct-mobile-sort-label">Ordenar:</span>
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value)}
              className="acct-mobile-sort-select"
            >
              <option value="PENDING_DESC">Mayor saldo ▾</option>
              <option value="PENDING_ASC">Menor saldo ▾</option>
              <option value="NET_DESC">Mayor venta ▾</option>
              <option value="NAME_ASC">Nombre A-Z ▾</option>
              <option value="DUE_ASC">Próximo vencimiento ▾</option>
            </select>
          </div>
        </div>

        {/* 6. Tarjetas Ejecutivas Móviles */}
        <div className="acct-mobile-cards-list">
          {paginatedAccounts.length === 0 ? (
            <div className="acct-mobile-empty-state">
              <Search size={32} color="#94a3b8" />
              <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#475569', marginTop: '8px' }}>
                No se encontraron cuentas
              </div>
              <div style={{ fontSize: '11.5px', color: '#94a3b8', marginTop: '3px' }}>
                Intenta con otro término o restablece los filtros.
              </div>
              <button
                type="button"
                onClick={handleResetFilters}
                className="acct-mobile-empty-reset-btn"
              >
                Restablecer filtros
              </button>
            </div>
          ) : (
            paginatedAccounts.map(account => {
              const isExpanded = expandedAccounts.has(account.key);
              const toneStyles = getAccountToneStyles(account.collectionTone);
              const initials = getAccountInitials(account.companyName);
              const repRow = account.rows.find(r => r.balancePending > 0) || account.rows[0];
              const targetDate = repRow?.dueDate || repRow?.eventDate || '';
              const dateLabel = (account.collectionTone === 'overdue' || account.collectionTone === 'due')
                ? 'Vencimiento:'
                : 'Fecha Evento:';
              const currentTab = getDetailTab(account.key);
              const isOkTone = account.collectionTone === 'ok';
              const amortPct = account.netAmount > 0
                ? ((account.collectedAmount / account.netAmount) * 100)
                : 0;

              return (
                <div
                  key={`mobile-${account.key}`}
                  className="acct-mobile-card"
                  style={{ borderTop: `3.5px solid ${toneStyles.borderTop}` }}
                >
                  {/* Cabecera de la Tarjeta */}
                  <div className="acct-mobile-card-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      {/* Avatar de Iniciales */}
                      <div
                        className="acct-mobile-avatar"
                        style={{ background: toneStyles.bg, color: toneStyles.color, border: `1px solid ${toneStyles.borderColor}` }}
                      >
                        {initials}
                      </div>

                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span className="acct-mobile-card-title">
                            {account.companyName}
                          </span>
                          <span className="acct-mobile-event-count-badge">
                            {account.eventsCount} {account.eventsCount === 1 ? 'evento' : 'eventos'}
                          </span>
                        </div>
                        <div className="acct-mobile-card-executive">
                          <User size={11} strokeWidth={2} />
                          <span>{account.primarySeller || 'Sin asesor asignado'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Badge de Estado */}
                    <div
                      className="acct-mobile-status-badge"
                      style={{ background: toneStyles.bg, color: toneStyles.color, border: `1px solid ${toneStyles.borderColor}` }}
                    >
                      ● {account.collectionBadgeText}
                    </div>
                  </div>

                  {/* Cuadro Financiero Interno */}
                  <div className="acct-mobile-inner-box">
                    <div className="acct-mobile-inner-grid">
                      <div>
                        <div className="acct-mobile-inner-label">SALDO PENDIENTE</div>
                        <div
                          className="acct-mobile-inner-val"
                          style={{ color: account.pendingAmount > 0 ? '#e11d48' : '#16a34a' }}
                        >
                          {renderFormattedParts(account.pendingAmount, account.pendingAmount > 0 ? '#e11d48' : '#16a34a')}
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        {isOkTone ? (
                          <>
                            <div className="acct-mobile-inner-label">COBRADO ({amortPct.toFixed(1)}%)</div>
                            <div className="acct-mobile-inner-val" style={{ color: '#16a34a' }}>
                              {renderFormattedParts(account.collectedAmount, '#16a34a')}
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="acct-mobile-inner-label">VENTA NETA</div>
                            <div className="acct-mobile-inner-val" style={{ color: '#0f172a' }}>
                              {renderFormattedParts(account.netAmount, '#0f172a')}
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Barra de Amortización */}
                    <div className="acct-mobile-amort-row">
                      <span className="acct-mobile-amort-text">
                        <span style={{ color: isOkTone ? '#16a34a' : '#0284c7' }}>●</span>{' '}
                        {isOkTone ? 'Venta Total:' : 'Amortizado:'}{' '}
                        <strong>
                          Q {Number(isOkTone ? account.netAmount : account.collectedAmount).toLocaleString('es-GT', { minimumFractionDigits: 2 })}
                        </strong>
                      </span>
                      <span
                        className="acct-mobile-amort-pct"
                        style={{ background: isOkTone ? '#ecfdf5' : '#f8fafc', color: isOkTone ? '#16a34a' : '#64748b' }}
                      >
                        {amortPct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="acct-mobile-progress-track">
                      <div
                        className="acct-mobile-progress-fill"
                        style={{
                          width: `${Math.min(100, amortPct)}%`,
                          background: isOkTone ? '#10b981' : (account.collectionTone === 'overdue' ? '#ef4444' : '#0284c7')
                        }}
                      />
                    </div>

                    {/* Fila de Vencimiento / Fecha */}
                    <div className="acct-mobile-date-row">
                      <span className="acct-mobile-date-label">
                        <Calendar size={12} strokeWidth={2} />
                        <span>{dateLabel}</span>
                      </span>
                      <span className="acct-mobile-date-val">
                        {formatDateEs(targetDate)}
                      </span>
                    </div>
                  </div>

                  {/* Fila de Botones de Acción */}
                  <div className="acct-mobile-actions-row">
                    {/* Botón Teléfono */}
                    {account.contactPhone ? (
                      <a
                        href={`tel:${account.contactPhone.replace(/\D/g, '')}`}
                        className="acct-btn-mobile-phone"
                        title={`Llamar a ${account.contactPhone}`}
                      >
                        <Phone size={12} strokeWidth={2.2} />
                        <span>{account.contactPhone}</span>
                      </a>
                    ) : (
                      <span className="acct-btn-mobile-phone is-disabled" title="Teléfono no disponible">
                        <Phone size={12} strokeWidth={2.2} />
                        <span>Sin tel</span>
                      </span>
                    )}

                    {/* Botón Propuesta Contextual */}
                    {account.collectionTone === 'overdue' && (
                      <button
                        type="button"
                        className="acct-btn-mobile-proposal is-overdue"
                        onClick={() => setActiveStatementCompanyId(account.key)}
                        title="Gestionar cobro vencido"
                      >
                        <AlertTriangle size={13} strokeWidth={2.2} />
                        <span>Solicitar pago</span>
                      </button>
                    )}
                    {account.collectionTone === 'due' && (
                      <button
                        type="button"
                        className="acct-btn-mobile-proposal is-due"
                        onClick={() => setActiveStatementCompanyId(account.key)}
                        title="Enviar recordatorio previo"
                      >
                        <Clock size={13} strokeWidth={2.2} />
                        <span>Recordatorio previo</span>
                      </button>
                    )}
                    {account.collectionTone === 'credit' && (
                      <button
                        type="button"
                        className="acct-btn-mobile-proposal is-credit"
                        onClick={() => setActiveStatementCompanyId(account.key)}
                        title="Consultar saldo a favor"
                      >
                        <Sparkles size={13} strokeWidth={2.2} />
                        <span>Saldo a favor</span>
                      </button>
                    )}
                    {isOkTone && (
                      <button
                        type="button"
                        className="acct-btn-mobile-proposal is-ok"
                        onClick={() => setActiveStatementCompanyId(account.key)}
                        title="Cuenta en plazo"
                      >
                        <Check size={13} strokeWidth={2.5} />
                        <span>En plazo pactado</span>
                      </button>
                    )}

                    {/* Botón Estado ("Ver estado de cuenta") */}
                    <button
                      type="button"
                      className="acct-btn-mobile-state"
                      onClick={() => setActiveStatementCompanyId(account.key)}
                      title="Ver estado de cuenta de la empresa al instante"
                    >
                      <FileText size={12} strokeWidth={2.2} />
                      <span>Estado</span>
                    </button>

                    {/* Botón Detalle con chevron */}
                    <button
                      type="button"
                      className={`acct-btn-mobile-detail ${isExpanded ? 'is-active' : ''}`}
                      onClick={() => toggleExpandAccount(account.key)}
                      title={isExpanded ? 'Ocultar detalle' : 'Ver desglose por eventos'}
                    >
                      <span>Detalle</span>
                      {isExpanded ? <ChevronUp size={13} strokeWidth={2.2} /> : <ChevronRight size={13} strokeWidth={2.2} />}
                    </button>
                  </div>

                  {/* Panel Desplegable de Detalle Móvil */}
                  {isExpanded && (
                    <div className="acct-mobile-expanded-box">
                      {/* Pestañas de Detalle */}
                      <div className="acct-mobile-detail-tabs">
                        <button
                          type="button"
                          className={`acct-mobile-dtab-btn ${currentTab === 'events' ? 'is-active' : ''}`}
                          onClick={() => setDetailTab(account.key, 'events')}
                        >
                          <Calendar size={12} />
                          <span>Eventos ({account.rows.length})</span>
                        </button>
                        <button
                          type="button"
                          className={`acct-mobile-dtab-btn ${currentTab === 'contacts' ? 'is-active' : ''}`}
                          onClick={() => setDetailTab(account.key, 'contacts')}
                        >
                          <User size={12} />
                          <span>Contacto</span>
                        </button>
                        <button
                          type="button"
                          className={`acct-mobile-dtab-btn ${currentTab === 'amortizations' ? 'is-active' : ''}`}
                          onClick={() => setDetailTab(account.key, 'amortizations')}
                        >
                          <CreditCard size={12} />
                          <span>Abonos ({account.advancesCount})</span>
                        </button>
                      </div>

                      {/* Contenido Pestaña Eventos */}
                      {currentTab === 'events' && (
                        <div className="acct-mobile-events-list">
                          {account.rows.map(row => (
                            <div key={row.id} className="acct-mobile-event-subcard">
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                                <div>
                                  <div style={{ fontWeight: 800, fontSize: '12px', color: '#0f172a' }}>
                                    {row.name}
                                  </div>
                                  <div style={{ fontSize: '10.5px', color: '#64748b', marginTop: '2px' }}>
                                    <strong>{row.folio || row.refId}</strong> • {row.salon} • {row.eventDate}
                                  </div>
                                </div>
                                <span
                                  className="acct-mobile-event-status-pill"
                                  style={{ background: row.balancePending > 0 ? '#fef2f2' : '#f0fdf4', color: row.balancePending > 0 ? '#b91c1c' : '#15803d' }}
                                >
                                  {row.balancePending > 0 ? 'Con Saldo' : 'Al Día'}
                                </span>
                              </div>

                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginTop: '8px', padding: '6px 8px', background: '#f8fafc', borderRadius: '6px' }}>
                                <div>
                                  <span style={{ color: '#64748b' }}>Total:</span> <strong>{formatMoney(row.total)}</strong>
                                </div>
                                <div>
                                  <span style={{ color: '#64748b' }}>Saldo:</span>{' '}
                                  <strong style={{ color: row.balancePending > 0 ? '#dc2626' : '#16a34a' }}>
                                    {formatMoney(row.balancePending)}
                                  </strong>
                                </div>
                              </div>

                              <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                                <button
                                  type="button"
                                  className="acct-btn-subrow-pay"
                                  onClick={() => { setActiveEventStatementRow(row); setShowAdvanceForm(true); }}
                                >
                                  <CreditCard size={11} />
                                  <span>Aplicar Pago</span>
                                </button>
                                <button
                                  type="button"
                                  className="acct-btn-subrow-state"
                                  onClick={() => setActiveEventStatementRow(row)}
                                >
                                  <FileText size={11} />
                                  <span>Hoja Evento</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Contenido Pestaña Contactos */}
                      {currentTab === 'contacts' && (
                        <div className="acct-mobile-contact-box">
                          <div className="acct-mobile-contact-item">
                            <span className="acct-mobile-contact-lbl">Teléfono Principal:</span>
                            <span className="acct-mobile-contact-val">{account.contactPhone || 'No registrado'}</span>
                          </div>
                          <div className="acct-mobile-contact-item">
                            <span className="acct-mobile-contact-lbl">Correo Electrónico:</span>
                            <span className="acct-mobile-contact-val">{account.rows[0]?.managerEmail || 'No registrado'}</span>
                          </div>
                          <div className="acct-mobile-contact-item">
                            <span className="acct-mobile-contact-lbl">Ejecutivo Asignado:</span>
                            <span className="acct-mobile-contact-val">{account.primarySeller}</span>
                          </div>
                          <div className="acct-mobile-contact-item">
                            <span className="acct-mobile-contact-lbl">Tipo Institución:</span>
                            <span className="acct-mobile-contact-val">{account.companyType || 'Corporativo / Privado'}</span>
                          </div>
                        </div>
                      )}

                      {/* Contenido Pestaña Amortizaciones */}
                      {currentTab === 'amortizations' && (
                        <div className="acct-mobile-amort-list">
                          {account.rows.flatMap(r => (r.advances || []).map(a => ({ ...a, eventName: r.name, eventFolio: r.folio || r.refId }))).length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '14px', color: '#94a3b8', fontSize: '11px' }}>
                              No hay abonos registrados para esta cuenta.
                            </div>
                          ) : (
                            account.rows.flatMap(r => (r.advances || []).map(a => ({ ...a, eventName: r.name, eventFolio: r.folio || r.refId })))
                              .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
                              .map((adv, idx) => (
                                <div key={adv.id || idx} className="acct-mobile-adv-item">
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#0f172a' }}>
                                      {adv.paymentType || 'Transferencia'} • {adv.voucherNumber || 'S/N'}
                                    </span>
                                    <span style={{ fontSize: '12px', fontWeight: 900, color: '#16a34a' }}>
                                      Q {Number(adv.amount || 0).toLocaleString('es-GT', { minimumFractionDigits: 2 })}
                                    </span>
                                  </div>
                                  <div style={{ fontSize: '10px', color: '#64748b', marginTop: '2px' }}>
                                    {adv.date} • {adv.eventName} ({adv.eventFolio})
                                  </div>
                                  {adv.evidenceDataUrl && (
                                    <button
                                      type="button"
                                      onClick={() => setPreviewVoucher(adv)}
                                      className="acct-btn-row-action is-voucher"
                                      style={{ marginTop: '6px', fontSize: '10.5px' }}
                                    >
                                      <Eye size={11} /> Ver Comprobante
                                    </button>
                                  )}
                                </div>
                              ))
                          )}
                        </div>
                      )}

                      {/* Botón Footer: Ver Estado Corporativo Completo */}
                      <div style={{ marginTop: '12px', textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => setActiveStatementCompanyId(account.key)}
                          className="acct-mobile-full-statement-btn"
                        >
                          <FileText size={13} strokeWidth={2.2} />
                          <span>Ver Estado de Cuenta Completo</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* 7. Paginación Móvil */}
        <div className="acct-mobile-pagination">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => handlePageChange(currentPage - 1)}
            className="acct-mobile-page-btn is-nav"
          >
            Anterior
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(p => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1)
              .map((p, idx, arr) => (
                <Fragment key={`m-page-${p}`}>
                  {idx > 0 && arr[idx - 1] !== p - 1 && (
                    <span style={{ padding: '0 2px', color: '#94a3b8', fontSize: '11px' }}>...</span>
                  )}
                  <button
                    type="button"
                    onClick={() => handlePageChange(p)}
                    className={`acct-mobile-page-btn ${currentPage === p ? 'is-active' : ''}`}
                  >
                    {p}
                  </button>
                </Fragment>
              ))}
          </div>

          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => handlePageChange(currentPage + 1)}
            className="acct-mobile-page-btn is-nav"
          >
            Siguiente
          </button>
        </div>
      </div>
  );
}
