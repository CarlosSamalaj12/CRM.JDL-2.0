import { ArrowDown, ArrowUp, Building2, Check, CheckCircle2, Copy, CreditCard, FileDown, FileText, Printer, Save, X } from 'lucide-react';
import QuoteDocSettingsPanel from './QuoteDocSettingsPanel';
import QuoteCatalogAndCartGrid from './QuoteCatalogAndCartGrid';

export default function QuoteDesktopView({ abonosTotal, addServiceItem, allCartDates, applyCompanyManager, authLoading, availableServiceDates, companySearchQuery, companySearchSubmitted, contractTemplates, discountAuth, event, exchangeRateDate, exchangeRateValue, executeCompanySearch, filteredCompanies, filteredServices, formasPago, formatDraftDate, handleApplyTemplate, handleClearCompanySearch, handleCompanySearchKeyDown, handleCompanySelect, handleDiscardDraft, handleDuplicateSelected, handleLoadVersion, handleMoveSelected, handleOpenAdvances, handleReimprimir, handleRequestClose, handleRestoreDraft, handleSaveQuote, handleSelectAllDayToggle, handleSelectRowToggle, handleUnlinkCompany, highlightedRowIds, institutionFieldRef, menuMontajeSummary, mobileTab, navigate, openCreateCompanyModal, openEditCompanyModal, pendingDraft, quickTemplates, quote, removeServiceItem, saldoAFavor, saldoPendiente, saving, selectedCatalogService, selectedItemIds, selectedQuoteCompany, selectedServiceDate, serviceQty, serviceSearch, setAuthLoading, setCompanySearchQuery, setDiscountAuth, setMobileTab, setQuickManagerDraft, setQuote, setSelectedCatalogService, setSelectedItemIds, setSelectedServiceDate, setServiceQty, setServiceSearch, setShowCompanyResults, setShowCreateServiceModal, setShowDocPanel, setShowJsonBackupModal, setShowQuickManagerModal, showCompanyResults, showDocPanel, tipConfig, totals }) {
  return (
      <div
        id="qp-root"
        style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          zIndex: 999999,
          display: 'flex',
          flexDirection: 'column',
          background: '#f1f5f9',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >

        {/* ── HEADER ── */}
        <div className="qp-header" style={{
          flexShrink: 0,
          background: '#ffffff',
          borderBottom: '1px solid #cbd5e1',
          padding: '12px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          zIndex: 1000
        }}>
          {/* Info Evento (Fila Superior en Móvil / Izquierda en Desktop) */}
          <div className="qp-header-top-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minWidth: 0, flex: 1, gap: 12 }}>
            <div className="qp-header-info" style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
              <img src="/Oficial_JDL_acua.png" alt="Logo" style={{ height: 28, width: 'auto', flexShrink: 0 }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="qp-badge-crumb" style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 2 }}>
                  EMS / Reservas / Cotización
                </div>
                <div className="qp-title" style={{ fontSize: 20, fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>
                  Cotizar evento
                </div>
                <div className="qp-subtitle" style={{ fontSize: 12, color: '#475569', fontWeight: 600, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={`${event?.name || 'Nuevo Evento'} — ${quote.venue || '(sin salón)'} — ${quote.eventDate || '---'}`}>
                  {event?.name || 'Nuevo Evento'} — {quote.venue || '(sin salón)'} — {quote.eventDate || '---'}{quote.schedule ? ` — ${quote.schedule}` : ''}
                </div>
              </div>
            </div>

            {/* Botón cerrar exclusivo para móvil */}
            <button className="qp-close-btn qp-mobile-close-btn" style={{ padding: 6, flexShrink: 0 }} onClick={handleRequestClose} aria-label="Cerrar">
              <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" width="18" height="18">
                <path d="M4 4l10 10M14 4l-10 10" />
              </svg>
            </button>
          </div>

          {/* Controles (Versión, Contrato, Moneda, Acciones) */}
          <div className="qp-header-controls" style={{ display: 'flex', alignItems: 'flex-end', gap: 12, flexShrink: 0, flexWrap: 'wrap' }}>
            {/* Versión */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ fontSize: 9, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.3px', whiteSpace: 'nowrap' }}>Versión</div>
              <select 
                style={{ 
                  padding: '6px 10px', 
                  borderRadius: '6px', 
                  border: '1px solid #cbd5e1', 
                  fontSize: '12px', 
                  fontWeight: 600,
                  color: '#0f172a',
                  background: '#ffffff',
                  width: 110, 
                  height: 32,
                  outline: 'none',
                  boxSizing: 'border-box'
                }} 
                value={quote.version} 
                onChange={e => {
                  const selected = Number(e.target.value);
                  const vData = quote.versions?.find(v => Number(v.version) === selected);
                  if (vData) handleLoadVersion(vData);
                }}
              >
                {quote.versions?.length > 0 ? (
                  [...quote.versions]
                    .sort((a, b) => Number(b.version || 0) - Number(a.version || 0))
                    .map((v) => {
                      const vNum = Number(v.version || 1);
                      return <option key={vNum} value={vNum}>V{vNum}{vNum === Number(quote.version) ? ' (actual)' : ''}</option>;
                    })
                ) : (
                  <option value={quote.version || 1}>V{quote.version || 1} (actual)</option>
                )}
              </select>
            </div>

            {/* Plantillas */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ fontSize: 9, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.3px', whiteSpace: 'nowrap' }}>Contrato</div>
              <div style={{ display: 'flex', gap: 4 }}>
                {contractTemplates.map(tpl => {
                  const checked = quote.templateIds.includes(tpl.id);
                  return (
                    <button
                      type="button"
                      key={tpl.id}
                      onClick={() => setQuote(p => ({
                        ...p,
                        templateIds: checked ? [] : [tpl.id]
                      }))}
                      style={{
                        padding: '0 10px', borderRadius: 6, cursor: 'pointer', userSelect: 'none', height: 32,
                        border: `1.5px solid ${checked ? '#16a34a' : '#cbd5e1'}`,
                        background: checked ? '#f0fdf4' : '#ffffff',
                        color: checked ? '#166534' : '#334155',
                        transition: 'all 0.12s', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4,
                        boxShadow: checked ? '0 0 0 1px #16a34a' : 'none',
                        boxSizing: 'border-box',
                        fontWeight: 700, fontSize: 11
                      }}
                    >
                      {checked && <Check size={13} strokeWidth={2.5} />}
                      <span>{tpl.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Moneda */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ fontSize: 9, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.3px', whiteSpace: 'nowrap' }}>Moneda</div>
              <select 
                style={{ 
                  padding: '6px 10px', 
                  borderRadius: '6px', 
                  border: '1px solid #cbd5e1', 
                  fontSize: '12px', 
                  fontWeight: 600,
                  color: '#0f172a',
                  background: '#ffffff',
                  width: 120, 
                  height: 32,
                  outline: 'none',
                  boxSizing: 'border-box'
                }} 
                value={quote.currency || 'GTQ'} 
                onChange={e => setQuote(p => ({ ...p, currency: e.target.value }))}
              >
                <option value="GTQ">Quetzales (Q)</option>
                <option value="USD">Dólares ($)</option>
              </select>
              {quote.currency === 'USD' && (
                <div style={{ fontSize: 9.5, color: '#0369a1', background: '#f0f9ff', padding: '1px 6px', borderRadius: 4, border: '1px solid #bae6fd', fontWeight: 700, display: 'inline-block', whiteSpace: 'nowrap' }}>
                  TC Q {Number(exchangeRateValue || 7.75).toFixed(2)}{exchangeRateDate ? ` (${String(exchangeRateDate).slice(8,10)}/${String(exchangeRateDate).slice(5,7)}/${String(exchangeRateDate).slice(0,4)})` : ''}
                </div>
              )}
            </div>

            {/* Acciones */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ fontSize: 9, fontWeight: 800, color: 'transparent', userSelect: 'none' }}>&nbsp;</div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button 
                  className="qp-btn" 
                  type="button" 
                  style={{ 
                    height: 32, 
                    padding: '0 12px', 
                    fontSize: 12, 
                    fontWeight: 700,
                    background: showDocPanel ? '#3b82f6' : undefined,
                    color: showDocPanel ? '#ffffff' : undefined,
                    borderColor: showDocPanel ? '#2563eb' : undefined,
                    boxSizing: 'border-box',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5
                  }} 
                  onClick={() => setShowDocPanel(p => !p)}
                >
                  <Building2 size={13} strokeWidth={2} />
                  <span>Datos empresa</span>
                </button>
                {event?.id && (
                  <button 
                    className="qp-btn" 
                    type="button" 
                    style={{ 
                      height: 32, 
                      padding: '0 12px', 
                      fontSize: 12, 
                      fontWeight: 700,
                      background: '#10b981',
                      color: '#ffffff',
                      borderColor: '#059669',
                      boxSizing: 'border-box',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5
                    }} 
                    onClick={() => {
                      const evDate = event?.date || event?.eventDateStart || new Date().toISOString().split('T')[0];
                      navigate(`/kanban?highlightEvento=${event.id}&date=${evDate.slice(0, 10)}`);
                    }}
                  >
                    <FileText size={13} strokeWidth={2} />
                    <span>Informe</span>
                  </button>
                )}
                <button
                  className="qp-btn"
                  type="button"
                  style={{
                    height: 32,
                    padding: '0 10px',
                    fontSize: 12,
                    fontWeight: 700,
                    boxSizing: 'border-box',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5
                  }}
                  onClick={() => setShowJsonBackupModal(true)}
                  title="Descargar o restaurar respaldo JSON"
                >
                  <FileDown size={13} strokeWidth={2} />
                  <span>Respaldo JSON</span>
                </button>
              </div>
            </div>

            {/* Botón cerrar exclusivo para desktop */}
            <button className="qp-close-btn qp-desktop-close-btn" style={{ marginLeft: 8, padding: 6, alignSelf: 'center' }} onClick={handleRequestClose} aria-label="Cerrar">
              <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" width="18" height="18">
                <path d="M4 4l10 10M14 4l-10 10" />
              </svg>
            </button>
          </div>
        </div>

        {/* ── BANNER DE RECUPERACIÓN DE BORRADOR (DESKTOP) ── */}
        {pendingDraft && (
          <div style={{
            background: 'linear-gradient(90deg, #eff6ff 0%, #f0fdf4 100%)',
            borderBottom: '1px solid #bfdbfe',
            padding: '10px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            zIndex: 999
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{
                width: 32, height: 32, borderRadius: '50%',
                background: '#dbeafe', display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: '#2563eb', flexShrink: 0
              }}>
                <Save size={16} strokeWidth={2.2} />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#1e3a8a' }}>
                  Borrador no guardado disponible ({(pendingDraft.items || []).length} servicio{(pendingDraft.items || []).length === 1 ? '' : 's'})
                </div>
                <div style={{ fontSize: 11, color: '#64748b' }}>
                  Guardado localmente el {formatDraftDate(pendingDraft.savedAt)}. ¿Deseas restaurar estos cambios al carrito?
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                onClick={handleRestoreDraft}
                style={{
                  background: '#2563eb', color: '#ffffff',
                  border: 'none', borderRadius: '6px',
                  padding: '7px 16px', fontSize: '12px', fontWeight: 700,
                  cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
                  boxShadow: '0 1px 3px rgba(37,99,235,0.2)'
                }}
              >
                <Check size={14} strokeWidth={2.5} />
                <span>Restaurar borrador</span>
              </button>
              <button
                type="button"
                onClick={handleDiscardDraft}
                style={{
                  background: '#ffffff', color: '#64748b',
                  border: '1px solid #cbd5e1', borderRadius: '6px',
                  padding: '7px 14px', fontSize: '12px', fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Descartar
              </button>
            </div>
          </div>
        )}

        {/* ── Panel datos empresa (modal) ── */}
        <QuoteDocSettingsPanel applyCompanyManager={applyCompanyManager} companySearchQuery={companySearchQuery} companySearchSubmitted={companySearchSubmitted} executeCompanySearch={executeCompanySearch} filteredCompanies={filteredCompanies} formasPago={formasPago} handleClearCompanySearch={handleClearCompanySearch} handleCompanySearchKeyDown={handleCompanySearchKeyDown} handleCompanySelect={handleCompanySelect} handleUnlinkCompany={handleUnlinkCompany} institutionFieldRef={institutionFieldRef} openCreateCompanyModal={openCreateCompanyModal} openEditCompanyModal={openEditCompanyModal} quote={quote} selectedQuoteCompany={selectedQuoteCompany} setCompanySearchQuery={setCompanySearchQuery} setQuickManagerDraft={setQuickManagerDraft} setQuote={setQuote} setShowCompanyResults={setShowCompanyResults} setShowDocPanel={setShowDocPanel} setShowQuickManagerModal={setShowQuickManagerModal} showCompanyResults={showCompanyResults} showDocPanel={showDocPanel} />

        {/* ── BODY SCROLLABLE ── */}
        <QuoteCatalogAndCartGrid abonosTotal={abonosTotal} addServiceItem={addServiceItem} allCartDates={allCartDates} authLoading={authLoading} availableServiceDates={availableServiceDates} discountAuth={discountAuth} event={event} filteredServices={filteredServices} handleApplyTemplate={handleApplyTemplate} handleSelectAllDayToggle={handleSelectAllDayToggle} handleSelectRowToggle={handleSelectRowToggle} highlightedRowIds={highlightedRowIds} menuMontajeSummary={menuMontajeSummary} mobileTab={mobileTab} quickTemplates={quickTemplates} quote={quote} removeServiceItem={removeServiceItem} saldoAFavor={saldoAFavor} saldoPendiente={saldoPendiente} selectedCatalogService={selectedCatalogService} selectedItemIds={selectedItemIds} selectedServiceDate={selectedServiceDate} serviceQty={serviceQty} serviceSearch={serviceSearch} setAuthLoading={setAuthLoading} setDiscountAuth={setDiscountAuth} setMobileTab={setMobileTab} setQuote={setQuote} setSelectedCatalogService={setSelectedCatalogService} setSelectedServiceDate={setSelectedServiceDate} setServiceQty={setServiceQty} setServiceSearch={setServiceSearch} setShowCreateServiceModal={setShowCreateServiceModal} tipConfig={tipConfig} totals={totals} />
        {/* fin body */}

        {/* ── FOOTER INFERIOR DOCKADO ── */}
        <div className="qp-docked-footer" style={{
          flexShrink: 0,
          background: '#ffffff',
          borderTop: '1px solid #cbd5e1',
          padding: '10px 20px',
          display: 'flex',
          justifyContent: 'flex-end',
          alignItems: 'center',
          gap: 12,
          boxShadow: '0 -4px 14px rgba(15, 23, 42, 0.05)',
          zIndex: 30
        }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center' }}>
            <button
              className="qp-btn"
              type="button"
              onClick={handleOpenAdvances}
              onMouseDown={e => e.stopPropagation()}
              style={{ 
                height: 38,
                padding: '0 16px',
                borderRadius: 8,
                background: '#ecfdf5', 
                borderColor: '#8fd8b4', 
                color: '#0f766e', 
                boxShadow: '0 2px 6px rgba(15,118,110,.08)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontWeight: 700,
                fontSize: 12.5,
                cursor: 'pointer'
              }}
            >
              <CreditCard size={15} strokeWidth={2} />
              <span>Anticipos</span>
            </button>
            <button
              className="qp-btn"
              type="button"
              onClick={handleReimprimir}
              style={{ 
                height: 38,
                padding: '0 16px',
                borderRadius: 8,
                background: '#f8f3ff', 
                borderColor: '#c8b6ea', 
                color: '#5b3b91', 
                boxShadow: '0 2px 6px rgba(91,59,145,.08)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontWeight: 700,
                fontSize: 12.5,
                cursor: 'pointer'
              }}
            >
              <Printer size={15} strokeWidth={2} />
              <span>Imprimir</span>
            </button>
            <button 
              className="qp-btn-primary" 
              type="button" 
              onClick={handleSaveQuote} 
              disabled={saving}
              style={{ 
                height: 38,
                padding: '0 20px',
                borderRadius: 8,
                background: '#0f4c81',
                borderColor: '#0b3b64',
                color: '#ffffff',
                boxShadow: '0 2px 8px rgba(15,76,129,.25)',
                opacity: saving ? 0.5 : 1,
                cursor: saving ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                fontWeight: 800,
                fontSize: 13
              }}
            >
              <Save size={15} strokeWidth={2.2} />
              <span>{saving ? 'Guardando...' : 'Guardar cotización'}</span>
            </button>
          </div>
        </div>

        {/* Barra flotante de selección para que nunca se pierda de vista al hacer scroll */}
        {selectedItemIds.size > 0 && (
          <div className="qp-floating-selection-bar">
            <span style={{ fontSize: 12, fontWeight: 800, color: '#86efac', display: 'inline-flex', alignItems: 'center', gap: 6, padding: '2px 9px', borderRadius: 999, background: 'rgba(255,255,255,0.08)' }}>
              <CheckCircle2 size={13} strokeWidth={2.5} />
              <span>{selectedItemIds.size} {selectedItemIds.size === 1 ? 'seleccionado' : 'seleccionados'}</span>
            </span>

            <div style={{ width: 1, height: 18, background: 'rgba(255,255,255,0.2)', margin: '0 2px' }} />

            <button
              type="button"
              onClick={handleDuplicateSelected}
              style={{
                background: 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.18)',
                color: '#ffffff',
                padding: '5px 12px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}
            >
              <Copy size={13} strokeWidth={2} />
              <span>Duplicar</span>
            </button>

            <button
              type="button"
              onClick={() => handleMoveSelected('up')}
              style={{
                background: 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.18)',
                color: '#ffffff',
                padding: '5px 11px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}
            >
              <ArrowUp size={13} strokeWidth={2.2} />
              <span>Subir</span>
            </button>

            <button
              type="button"
              onClick={() => handleMoveSelected('down')}
              style={{
                background: 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.18)',
                color: '#ffffff',
                padding: '5px 11px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}
            >
              <ArrowDown size={13} strokeWidth={2.2} />
              <span>Bajar</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedItemIds(new Set())}
              style={{
                background: 'rgba(239,68,68,0.22)',
                border: '1px solid rgba(239,68,68,0.4)',
                color: '#fca5a5',
                padding: '5px 11px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4
              }}
            >
              <X size={13} strokeWidth={2.2} />
              <span>Limpiar</span>
            </button>
          </div>
        )}

      </div>
  );
}
