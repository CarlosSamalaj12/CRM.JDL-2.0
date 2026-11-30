import { AlertTriangle, Building2, Calendar, Check, CreditCard, FileDown, FileText, Pencil, Plus, Printer, Save, Search, ShoppingCart, Sparkles, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import authService from '../../../../services/authService';
import { moneyGT } from './quoteModalUtils';
import QuoteDiscountAuthControl from './QuoteDiscountAuthControl';

export default function QuoteMobileView({ abonosTotal, addServiceItem, allCartDates, applyCompanyManager, authLoading, availableServiceDates, companySearchQuery, companySearchSubmitted, contractTemplates, discountAuth, event, executeCompanySearch, filteredCompanies, filteredServices, formatDraftDate, handleApplyTemplate, handleClearCompanySearch, handleCompanySearchKeyDown, handleCompanySelect, handleDiscardDraft, handleLoadVersion, handleOpenAdvances, handleReimprimir, handleRequestClose, handleRestoreDraft, handleSaveQuote, handleStepItemQty, handleUnlinkCompany, mobileTab, navigate, openCreateCompanyModal, openEditCompanyModal, pendingDraft, quickTemplates, quote, removeServiceItem, saldoPendiente, saving, selectedCatalogService, selectedQuoteCompany, selectedServiceDate, serviceQty, serviceSearch, setAuthLoading, setCompanySearchQuery, setDiscountAuth, setMobileTab, setQuickManagerDraft, setQuote, setSelectedCatalogService, setSelectedServiceDate, setServiceQty, setServiceSearch, setShowCompanyResults, setShowCreateServiceModal, setShowDocPanel, setShowJsonBackupModal, setShowQuickManagerModal, showCompanyResults, showDocPanel, tipConfig, totals }) {
  return (
        <div className="quote-mobile-root">
          {/* 1. Header Superior Móvil */}
          <header className="quote-mobile-header">
            <div className="quote-mobile-header-top">
              <div className="quote-mobile-header-title-block">
                <span className="quote-mobile-brand-tag">
                  {quote.venue || 'EMS / RESERVAS / COTIZACIÓN'}
                </span>
                <h1 className="quote-mobile-main-title">Cotizar evento</h1>
                <div className="quote-mobile-subtitle">
                  {event?.name || quote.companyName || 'Nuevo Evento'} {quote.eventDate ? `• ${quote.eventDate}` : ''}
                </div>
              </div>
              <div className="quote-mobile-header-actions">
                <button
                  type="button"
                  className="qp-close-btn"
                  onClick={handleRequestClose}
                  aria-label="Cerrar"
                  style={{
                    width: 36, height: 36, minHeight: 36, maxHeight: 36, minWidth: 36, maxWidth: 36,
                    padding: 0, borderRadius: 8, background: '#ffffff', border: '1px solid #cbd5e1',
                    color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }}
                >
                  <X size={18} strokeWidth={2.4} />
                </button>
              </div>
            </div>

            {/* Fila Horizontal de Chips de Configuración Global */}
            <div className="quote-mobile-chips-bar">
              {/* Contrato */}
              <div className="quote-mobile-contract-group">
                {contractTemplates.map(tpl => {
                  const checked = quote.templateIds.includes(tpl.id);
                  return (
                    <button
                      type="button"
                      key={tpl.id}
                      className={`quote-mobile-contract-btn ${checked ? 'is-active' : ''}`}
                      onClick={() => setQuote(p => ({
                        ...p,
                        templateIds: checked ? [] : [tpl.id]
                      }))}
                    >
                      {checked && <Check size={11} strokeWidth={2.5} />}
                      <span>{tpl.name}</span>
                    </button>
                  );
                })}
              </div>

              {/* Moneda */}
              <select
                className="quote-mobile-pill-select"
                value={quote.currency || 'GTQ'}
                onChange={e => setQuote(p => ({ ...p, currency: e.target.value }))}
                title="Moneda de la cotización"
              >
                <option value="GTQ">Q (GTQ)</option>
                <option value="USD">$ (USD)</option>
              </select>

              {/* Versión */}
              <select
                className="quote-mobile-pill-select"
                value={quote.version}
                onChange={e => {
                  const selected = Number(e.target.value);
                  const vData = quote.versions?.find(v => Number(v.version) === selected);
                  if (vData) handleLoadVersion(vData);
                }}
                title="Versión de cotización"
              >
                {quote.versions?.length > 0 ? (
                  [...quote.versions]
                    .sort((a, b) => Number(b.version || 0) - Number(a.version || 0))
                    .map((v) => {
                      const vNum = Number(v.version || 1);
                      return <option key={vNum} value={vNum}>V{vNum}{vNum === Number(quote.version) ? ' (act.)' : ''}</option>;
                    })
                ) : (
                  <option value={quote.version || 1}>V{quote.version || 1}</option>
                )}
              </select>

              {/* Acciones Rápidas */}
              <button
                type="button"
                className="quote-mobile-header-pill-btn"
                onClick={() => setShowDocPanel(true)}
              >
                <Building2 size={12} strokeWidth={2} />
                <span>Datos</span>
              </button>

              {event?.id && (
                <button
                  type="button"
                  className="quote-mobile-header-pill-btn is-info"
                  onClick={() => {
                    const evDate = event?.date || event?.eventDateStart || new Date().toISOString().split('T')[0];
                    navigate(`/kanban?highlightEvento=${event.id}&date=${evDate.slice(0, 10)}`);
                  }}
                >
                  <FileText size={12} strokeWidth={2} />
                  <span>Informe</span>
                </button>
              )}

              <button
                type="button"
                className="quote-mobile-header-pill-btn"
                onClick={() => setShowJsonBackupModal(true)}
                title="Descargar o restaurar respaldo JSON"
              >
                <FileDown size={12} strokeWidth={2} />
                <span>JSON</span>
              </button>
            </div>
          </header>

          {/* Banner de recuperación de borrador offline (Móvil) */}
          {pendingDraft && (
            <div style={{
              background: '#eff6ff',
              borderBottom: '1px solid #bfdbfe',
              padding: '10px 14px',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              zIndex: 999
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Save size={16} strokeWidth={2.2} color="#2563eb" />
                <div style={{ fontSize: 12, color: '#1e3a8a', fontWeight: 600 }}>
                  Borrador no guardado disponible ({(pendingDraft.items || []).length} servicios)
                </div>
              </div>
              <div style={{ fontSize: 11, color: '#64748b' }}>
                Guardado el {formatDraftDate(pendingDraft.savedAt)}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={handleRestoreDraft}
                  style={{
                    flex: 1, padding: '7px 12px', background: '#2563eb', color: '#fff',
                    borderRadius: 6, border: 'none', fontWeight: 700, fontSize: 12, cursor: 'pointer'
                  }}
                >
                  Restaurar
                </button>
                <button
                  type="button"
                  onClick={handleDiscardDraft}
                  style={{
                    padding: '7px 12px', background: '#fff', color: '#64748b',
                    borderRadius: 6, border: '1px solid #cbd5e1', fontWeight: 600, fontSize: 12, cursor: 'pointer'
                  }}
                >
                  Descartar
                </button>
              </div>
            </div>
          )}

          {/* 2. Pestañas Ejecutivas Segmentadas */}
          <div className="quote-mobile-tabs-container">
            <div className="quote-mobile-tabs-bar">
              <button
                type="button"
                className={`quote-mobile-tab-btn ${mobileTab === 'agregar' ? 'is-active' : ''}`}
                onClick={() => setMobileTab('agregar')}
              >
                <Plus size={13} strokeWidth={2.4} />
                <span>Catálogo y Servicios</span>
              </button>
              <button
                type="button"
                className={`quote-mobile-tab-btn ${mobileTab === 'carrito' ? 'is-active' : ''}`}
                onClick={() => setMobileTab('carrito')}
              >
                <ShoppingCart size={13} strokeWidth={2} />
                <span>Carrito</span>
                <span className="quote-mobile-tab-badge">{quote.items?.length || 0}</span>
              </button>
            </div>
          </div>

          {/* 3. Contenedor de Scroll */}
          <div className="quote-mobile-scroll-body">
            {mobileTab === 'agregar' ? (
              <>
                {!quote.templateIds?.length ? (
                  <div className="quote-mobile-card" style={{ textAlign: 'center', padding: '32px 16px' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: 10, background: '#e8f1fb', color: '#0f4c81', margin: '0 auto 10px' }}>
                      <FileText size={22} strokeWidth={2} />
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>Selecciona un Contrato</div>
                    <div style={{ fontSize: 12, color: '#64748b' }}>Elige <strong>Jardines</strong> o <strong>ServiHosp</strong> en la barra superior para habilitar el catálogo de servicios.</div>
                  </div>
                ) : (
                  <>
                    {/* A. Catálogo de Servicios */}
                    <div className="quote-mobile-card">
                      <div className="quote-mobile-card-header">
                        <div>
                          <div className="quote-mobile-card-eyebrow">Catálogo</div>
                          <h2 className="quote-mobile-card-title">Agregar servicio</h2>
                        </div>
                      </div>

                      {/* Buscador de Servicio */}
                      <div className="quote-mobile-search-box">
                        <Search size={16} strokeWidth={2.2} color="#64748b" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                        <input
                          type="text"
                          className="quote-mobile-search-input"
                          placeholder="Buscar servicio en el catálogo..."
                          value={serviceSearch}
                          onChange={e => {
                            setServiceSearch(e.target.value);
                            if (selectedCatalogService && selectedCatalogService.name !== e.target.value) {
                              setSelectedCatalogService(null);
                            }
                          }}
                        />
                        {selectedCatalogService && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCatalogService(null);
                              setServiceSearch('');
                            }}
                            style={{
                              position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                              background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4
                            }}
                          >
                            <X size={14} strokeWidth={2.4} />
                          </button>
                        )}

                        {/* Desplegable de sugerencias */}
                        {filteredServices.length > 0 && (
                          <div style={{
                            position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0,
                            background: '#ffffff', border: '1.5px solid #cbd5e1', borderRadius: 10,
                            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.15)', zIndex: 100, maxHeight: 220, overflowY: 'auto'
                          }}>
                            {filteredServices.map(s => (
                              <div
                                key={s.id}
                                onMouseDown={e => {
                                  e.preventDefault();
                                  setSelectedCatalogService(s);
                                  setServiceSearch(s.name);
                                }}
                                style={{
                                  padding: '10px 12px', borderBottom: '1px solid #f1f5f9', cursor: 'pointer',
                                  display: 'flex', flexDirection: 'column', gap: 2
                                }}
                              >
                                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>{s.name}</div>
                                <div style={{ fontSize: 11, color: '#64748b', display: 'flex', justifyContent: 'space-between' }}>
                                  <span>{s.category || 'General'}</span>
                                  <strong style={{ color: '#0f4c81' }}>{moneyGT(s.price, quote.currency)}</strong>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Cantidad y Fecha */}
                      <div className="quote-mobile-qty-date-grid">
                        <div className="quote-mobile-field-wrap">
                          <span className="quote-mobile-field-label">Cantidad</span>
                          <div className="quote-mobile-stepper-control">
                            <button
                              type="button"
                              className="quote-mobile-stepper-btn"
                              onClick={() => setServiceQty(prev => Math.max(1, (Number(prev) || 1) - 1))}
                            >
                              −
                            </button>
                            <input
                              type="number"
                              className="quote-mobile-stepper-val"
                              min="1"
                              value={serviceQty}
                              onChange={e => {
                                const val = e.target.value;
                                setServiceQty(val === '' ? '' : Math.max(1, parseInt(val) || 1));
                              }}
                            />
                            <button
                              type="button"
                              className="quote-mobile-stepper-btn"
                              onClick={() => setServiceQty(prev => (Number(prev) || 1) + 1)}
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="quote-mobile-field-wrap">
                          <span className="quote-mobile-field-label">Fecha Servicio</span>
                          <select
                            className="quote-mobile-select-date"
                            value={selectedServiceDate}
                            onChange={e => setSelectedServiceDate(e.target.value)}
                          >
                            {availableServiceDates.map(d => (
                              <option key={d} value={d}>{d}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Botones de acción del catálogo */}
                      <div className="quote-mobile-catalog-actions">
                        <button
                          type="button"
                          className="quote-mobile-btn-add-item"
                          disabled={!selectedCatalogService}
                          onClick={() => {
                            if (selectedCatalogService) {
                              addServiceItem(selectedCatalogService);
                              toast.success(`Agregado: ${selectedCatalogService.name}`);
                            }
                          }}
                        >
                          <Plus size={15} strokeWidth={2.4} />
                          <span>Agregar al carrito</span>
                        </button>
                        <button
                          type="button"
                          className="quote-mobile-btn-new-svc"
                          onClick={() => setShowCreateServiceModal(true)}
                        >
                          <span>Crear nuevo</span>
                        </button>
                      </div>
                    </div>

                    {/* B. Plantillas Rápidas */}
                    <div className="quote-mobile-card">
                      <div className="quote-mobile-card-header">
                        <div>
                          <div className="quote-mobile-card-eyebrow">Plantillas y Paquetes</div>
                          <h2 className="quote-mobile-card-title">Aplicar plantilla rápida</h2>
                        </div>
                      </div>

                      <select
                        id="quoteMobileTemplateSelect"
                        className="quote-mobile-template-select"
                        value={quote.templateId}
                        onChange={e => setQuote(p => ({ ...p, templateId: e.target.value }))}
                      >
                        <option value="">-- Selecciona un paquete o plantilla --</option>
                        {quickTemplates.map(t => (
                          <option key={t.id} value={t.id}>{t.name || t.nombre}</option>
                        ))}
                      </select>

                      <button
                        type="button"
                        className="quote-mobile-btn-apply-tpl"
                        onClick={handleApplyTemplate}
                      >
                        <Sparkles size={14} strokeWidth={2.2} />
                        <span>Aplicar plantilla al evento</span>
                      </button>
                    </div>
                  </>
                )}
              </>
            ) : (
              <>
                {/* ── Pestaña 2: Carrito y Totales ── */}
                {quote.items.length === 0 ? (
                  <div className="quote-mobile-card" style={{ textAlign: 'center', padding: '36px 16px' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 48, height: 48, borderRadius: 12, background: '#f1f5f9', color: '#94a3b8', margin: '0 auto 12px' }}>
                      <ShoppingCart size={24} strokeWidth={1.8} />
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>Tu carrito está vacío</div>
                    <div style={{ fontSize: 12, color: '#64748b', marginBottom: 14 }}>Aún no has agregado ningún servicio a esta cotización.</div>
                    <button
                      type="button"
                      className="quote-mobile-btn-add-item"
                      onClick={() => setMobileTab('agregar')}
                      style={{ margin: '0 auto', minHeight: 40, padding: '0 20px' }}
                    >
                      <Plus size={14} strokeWidth={2.4} />
                      <span>Ir al catálogo a agregar servicios</span>
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Lista de Servicios Agrupados por Fecha */}
                    {allCartDates.map(date => {
                      const norm = (s) => String(s || '').trim().slice(0, 10);
                      const fallbackDate = availableServiceDates[0] || norm(quote.eventDate) || 'sin-fecha';
                      const dayItems = quote.items.filter(item => (norm(item.serviceDate || item.date || item.eventDate) || fallbackDate) === date);
                      if (dayItems.length === 0) return null;
                      const daySubtotal = dayItems.reduce((sum, item) => sum + (Number(item.qty || 0) * Number(item.price || 0)), 0);

                      return (
                        <div key={date} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <div className="quote-mobile-date-group-header">
                            <span className="quote-mobile-date-group-title">
                              <Calendar size={13} strokeWidth={2} style={{ color: '#0f4c81' }} />
                              <span>{date}</span>
                              <span style={{ fontSize: 10, background: '#e2e8f0', color: '#475569', padding: '1px 6px', borderRadius: 4 }}>
                                {dayItems.length}
                              </span>
                            </span>
                            <span className="quote-mobile-date-group-subtotal">
                              {moneyGT(daySubtotal, quote.currency)}
                            </span>
                          </div>

                          {dayItems.map(item => {
                            const lineTotal = Number(item.qty || 0) * Number(item.price || 0);
                            const itemDate = norm(item.serviceDate || item.date || item.eventDate || date);

                            return (
                              <div key={item.rowId} className="quote-mobile-item-card">
                                <div className="quote-mobile-item-card-top">
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <div className="quote-mobile-item-name">{item.name}</div>
                                    <div className="quote-mobile-item-category">{item.category || 'Servicio'}</div>
                                  </div>
                                </div>

                                <div className="quote-mobile-item-card-mid">
                                  {/* Stepper Táctil */}
                                  <div className="quote-mobile-stepper-control" style={{ width: 110, height: 34 }}>
                                    <button
                                      type="button"
                                      className="quote-mobile-stepper-btn"
                                      style={{ width: 32, height: 34, minHeight: 34 }}
                                      onClick={() => handleStepItemQty(item.rowId, -1)}
                                    >
                                      −
                                    </button>
                                    <span style={{ flex: 1, textAlign: 'center', fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
                                      {item.qty}
                                    </span>
                                    <button
                                      type="button"
                                      className="quote-mobile-stepper-btn"
                                      style={{ width: 32, height: 34, minHeight: 34 }}
                                      onClick={() => handleStepItemQty(item.rowId, 1)}
                                    >
                                      +
                                    </button>
                                  </div>

                                  <div className="quote-mobile-item-price-block" style={{ textAlign: 'right' }}>
                                    <span className="quote-mobile-item-unit-price">{moneyGT(item.price, quote.currency)} c/u</span>
                                    <span className="quote-mobile-item-total">{moneyGT(lineTotal, quote.currency)}</span>
                                  </div>
                                </div>

                                <div className="quote-mobile-item-card-bot">
                                  {availableServiceDates.length > 1 ? (
                                    <select
                                      className="quote-mobile-item-date-select"
                                      value={itemDate}
                                      onChange={e => {
                                        const newDate = e.target.value;
                                        setQuote(p => ({
                                          ...p,
                                          items: p.items.map(i => i.rowId === item.rowId ? { ...i, serviceDate: newDate } : i)
                                        }));
                                      }}
                                    >
                                      {availableServiceDates.map(d => (
                                        <option key={d} value={d}>{d}</option>
                                      ))}
                                    </select>
                                  ) : (
                                    <span style={{ fontSize: 11, color: '#64748b' }}>Fecha: {itemDate}</span>
                                  )}

                                  <button
                                    type="button"
                                    className="quote-mobile-btn-trash"
                                    title="Eliminar servicio"
                                    onClick={() => removeServiceItem(item.rowId)}
                                  >
                                    <Trash2 size={14} strokeWidth={2.2} />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}

                    {/* Tarjeta de Descuentos */}
                    <div className="quote-mobile-card">
                      <div className="quote-mobile-card-header">
                        <div>
                          <div className="quote-mobile-card-eyebrow">Descuento Comercial</div>
                          <h2 className="quote-mobile-card-title">Aplicar descuento</h2>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <select
                          className="quote-mobile-select-date"
                          value={String(quote.discountType || '').trim().toUpperCase() === 'PERCENT' ? 'PERCENT' : 'AMOUNT'}
                          onChange={e => setQuote(p => ({ ...p, discountType: e.target.value }))}
                        >
                          <option value="AMOUNT">Monto Fijo ({quote.currency === 'USD' ? '$' : 'Q'})</option>
                          <option value="PERCENT">Porcentaje (%)</option>
                        </select>
                        <input
                          type="number"
                          min="0"
                          step={quote.discountType === 'PERCENT' ? '1' : '10'}
                          className="quote-mobile-search-input"
                          style={{ padding: '0 12px', height: 38, minHeight: 38 }}
                          value={quote.discountValue}
                          onChange={e => setQuote(p => ({ ...p, discountValue: Math.max(0, parseFloat(e.target.value) || 0) }))}
                          placeholder={quote.discountType === 'PERCENT' ? 'Ej. 10%' : 'Ej. 500'}
                        />
                      </div>
                      {totals.discountAmount > 0 && (
                        <div style={{ fontSize: 12, color: '#0f4c81', fontWeight: 700, textAlign: 'right' }}>
                          Descuento aplicado: −{moneyGT(totals.discountAmount, quote.currency)}
                        </div>
                      )}
                      {totals.proposedDiscountAmount > 0 && !totals.isDiscountApproved && (
                        <div style={{ fontSize: 11, color: '#b45309', background: '#fffbeb', border: '1px solid #fef3c7', padding: '6px 10px', borderRadius: 6, lineHeight: '1.4' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                            <span>Descuento propuesto:</span>
                            <span>−{moneyGT(totals.proposedDiscountAmount, quote.currency)}</span>
                          </div>
                          <div style={{ fontSize: 10, color: '#92400e', marginTop: 2 }}>
                            {totals.discountPendingNotice}
                          </div>
                        </div>
                      )}
                      <QuoteDiscountAuthControl
                        quote={quote}
                        setQuote={setQuote}
                        discountAuth={discountAuth}
                        setDiscountAuth={setDiscountAuth}
                        totals={totals}
                        event={event}
                        curUser={authService.getCurrentUser()}
                        authLoading={authLoading}
                        setAuthLoading={setAuthLoading}
                        isMobile={true}
                      />
                    </div>

                    {/* Tarjeta de Propinas */}
                    <div className="quote-mobile-card">
                      <div className="quote-mobile-card-header">
                        <div>
                          <div className="quote-mobile-card-eyebrow">Personal de Servicio</div>
                          <h2 className="quote-mobile-card-title">Propina sugerida</h2>
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="quote-mobile-tag"
                            style={{ cursor: 'pointer', background: '#f0f9ff', color: '#0284c7', border: '1px solid #bae6fd', fontWeight: 700 }}
                            onClick={() => setQuote(p => ({ ...p, tipType: 'PERCENT', tipValue: tipConfig.defaultPercent || 10 }))}
                          >
                            {tipConfig.defaultPercent || 10}% Sugerido
                          </button>
                          {quote.tipValue > 0 && (
                            <button
                              type="button"
                              className="quote-mobile-tag"
                              style={{ cursor: 'pointer', background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', fontWeight: 700 }}
                              onClick={() => setQuote(p => ({ ...p, tipValue: 0 }))}
                            >
                              Quitar
                            </button>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <select
                          className="quote-mobile-select-date"
                          value={quote.tipType}
                          onChange={e => setQuote(p => ({ ...p, tipType: e.target.value }))}
                        >
                          <option value="PERCENT">Porcentaje (%)</option>
                          <option value="AMOUNT">Monto Fijo ({quote.currency === 'USD' ? '$' : 'Q'})</option>
                        </select>
                        <input
                          type="number"
                          min="0"
                          step={quote.tipType === 'PERCENT' ? '1' : '10'}
                          className="quote-mobile-search-input"
                          style={{ padding: '0 12px', height: 38, minHeight: 38 }}
                          value={quote.tipValue}
                          onChange={e => setQuote(p => ({ ...p, tipValue: Math.max(0, parseFloat(e.target.value) || 0) }))}
                          placeholder={quote.tipType === 'PERCENT' ? 'Ej. 10%' : 'Ej. 200'}
                        />
                      </div>
                      {totals.tipAmount > 0 && (
                        <div style={{ fontSize: 12, color: '#0284c7', fontWeight: 700, textAlign: 'right', marginTop: 4 }}>
                          Propina calculada: +{moneyGT(totals.tipAmount, quote.currency)}
                        </div>
                      )}
                    </div>

                    {/* Tarjeta de Resumen Financiero */}
                    <div className="quote-mobile-card">
                      <div className="quote-mobile-card-header">
                        <div>
                          <div className="quote-mobile-card-eyebrow">Control Financiero</div>
                          <h2 className="quote-mobile-card-title">Resumen de liquidación</h2>
                        </div>
                      </div>

                      <div className="quote-mobile-summary-row">
                        <span>Subtotal de servicios:</span>
                        <strong>{moneyGT(totals.subtotal, quote.currency)}</strong>
                      </div>
                      {totals.discountAmount > 0 && (
                        <div className="quote-mobile-summary-row" style={{ color: '#dc2626' }}>
                          <span>Descuento aplicado:</span>
                          <strong>−{moneyGT(totals.discountAmount, quote.currency)}</strong>
                        </div>
                      )}
                      {totals.proposedDiscountAmount > 0 && !totals.isDiscountApproved && (
                        <div className="quote-mobile-summary-row" style={{ color: '#d97706', flexDirection: 'column', alignItems: 'flex-start', gap: 2, background: '#fffbeb', padding: '6px 8px', borderRadius: 6 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', fontWeight: 700 }}>
                            <span>Descuento propuesto:</span>
                            <span>−{moneyGT(totals.proposedDiscountAmount, quote.currency)}</span>
                          </div>
                          <span style={{ fontSize: 10, color: '#92400e', fontWeight: 500 }}>
                            {totals.discountPendingNotice}
                          </span>
                        </div>
                      )}
                      {totals.tipAmount > 0 && (
                        <div className="quote-mobile-summary-row" style={{ color: '#0284c7' }}>
                          <span>Propina ({quote.tipType === 'PERCENT' ? `${Number(quote.tipValue).toFixed(0)}%` : 'fija'}):</span>
                          <strong>+{moneyGT(totals.tipAmount, quote.currency)}</strong>
                        </div>
                      )}
                      <div className="quote-mobile-summary-row is-total">
                        <span>Total de la Cotización:</span>
                        <strong style={{ color: '#0f4c81' }}>{moneyGT(totals.total, quote.currency)}</strong>
                      </div>
                      <div className="quote-mobile-summary-row">
                        <span>Anticipos / Abonos recibidos:</span>
                        <strong style={{ color: '#166534' }}>{moneyGT(abonosTotal, quote.currency)}</strong>
                      </div>
                      <div className="quote-mobile-summary-row is-balance">
                        <span>Saldo Pendiente por Cobrar:</span>
                        <strong style={{ fontSize: 16 }}>{moneyGT(saldoPendiente, quote.currency)}</strong>
                      </div>
                    </div>
                  </>
                )}
              </>
            )}
          </div>

          {/* 4. Barra Inferior Fija de Alto Impacto (Sticky Bottom) */}
          <div className="quote-mobile-bottom-bar">
            {/* Resumen Financiero en Vivo */}
            <div className="quote-mobile-bottom-financial-summary">
              <div className="quote-mobile-bottom-total-col">
                <span className="quote-mobile-bottom-total-label">Total Cotización</span>
                <span className="quote-mobile-bottom-total-val">{moneyGT(totals.total, quote.currency)}</span>
              </div>
              <div className="quote-mobile-bottom-balance-col">
                <span className="quote-mobile-bottom-balance-label">Saldo Pendiente</span>
                <span className="quote-mobile-bottom-balance-val">{moneyGT(saldoPendiente, quote.currency)}</span>
              </div>
            </div>

            {/* Fila del Botón Principal */}
            <div className="quote-mobile-bottom-main-row">
              <button
                type="button"
                className="quote-mobile-btn-save-cta"
                onClick={handleSaveQuote}
                disabled={saving}
              >
                <Save size={17} strokeWidth={2.4} />
                <span>{saving ? 'Guardando cotización...' : 'Guardar Cotización'}</span>
              </button>
            </div>

            {/* Fila Secundaria de Píldoras */}
            <div className="quote-mobile-bottom-sub-row">
              <button
                type="button"
                className="quote-mobile-sub-pill-btn is-advances"
                onClick={handleOpenAdvances}
              >
                <CreditCard size={13} strokeWidth={2.2} />
                <span>Anticipos ({quote.advances?.length || 0})</span>
              </button>
              <button
                type="button"
                className="quote-mobile-sub-pill-btn"
                onClick={handleReimprimir}
              >
                <Printer size={13} strokeWidth={2.2} />
                <span>Imprimir</span>
              </button>
              <button
                type="button"
                className="quote-mobile-sub-pill-btn"
                onClick={() => setShowDocPanel(true)}
              >
                <Building2 size={13} strokeWidth={2.2} />
                <span>Datos Empresa</span>
              </button>
            </div>
          </div>

          {/* Modal Móvil: Datos de la Empresa / Titular */}
          {showDocPanel && (
            <div className="quote-mobile-modal-overlay">
              <header className="quote-mobile-modal-header">
                <div className="quote-mobile-modal-title-block">
                  <span className="quote-mobile-brand-tag">Empresa y Titular</span>
                  <h2 className="quote-mobile-modal-title">
                    <Building2 size={18} strokeWidth={2.2} style={{ color: '#0f4c81' }} />
                    <span>Datos de la Empresa</span>
                  </h2>
                  <span className="quote-mobile-modal-subtitle">
                    {quote.companyName || 'Selecciona o registra una empresa'}
                  </span>
                </div>
                <button
                  type="button"
                  className="qp-close-btn"
                  onClick={() => setShowDocPanel(false)}
                  style={{ width: 36, height: 36, minHeight: 36, maxHeight: 36, minWidth: 36, maxWidth: 36, padding: 0, borderRadius: 8, background: '#ffffff', border: '1px solid #cbd5e1', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <X size={18} strokeWidth={2.4} />
                </button>
              </header>

              <div className="quote-mobile-modal-body">
                {/* Tarjeta 1: Institución / Empresa */}
                <div className="quote-mobile-card">
                  <div className="quote-mobile-card-header">
                    <div>
                      <div className="quote-mobile-card-eyebrow">Catálogo de Empresas</div>
                      <h3 className="quote-mobile-card-title">Institución / Organización</h3>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {selectedQuoteCompany && (
                        <button
                          type="button"
                          className="quote-mobile-header-pill-btn"
                          style={{ height: 32, minHeight: 32 }}
                          onClick={() => openEditCompanyModal(selectedQuoteCompany)}
                        >
                          <Pencil size={12} strokeWidth={2} />
                          <span>Editar</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="quote-mobile-header-pill-btn"
                        style={{ height: 32, minHeight: 32, background: '#0f4c81', color: '#ffffff', borderColor: '#0b3b64' }}
                        onClick={() => openCreateCompanyModal()}
                      >
                        <Plus size={12} strokeWidth={2.2} />
                        <span>Nueva</span>
                      </button>
                    </div>
                  </div>

                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 42, minHeight: 42, paddingLeft: 12, paddingRight: companySearchQuery ? 68 : 38 }}
                      value={companySearchQuery}
                      onChange={e => {
                        setCompanySearchQuery(e.target.value);
                        if (showCompanyResults) setShowCompanyResults(false);
                      }}
                      onKeyDown={handleCompanySearchKeyDown}
                      placeholder="Buscar empresa (Presiona Enter)..."
                    />
                    <div style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center', gap: 4 }}>
                      {companySearchQuery && (
                        <button
                          type="button"
                          onClick={handleClearCompanySearch}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#94a3b8',
                            cursor: 'pointer',
                            padding: 4,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: '50%'
                          }}
                          title="Limpiar búsqueda"
                        >
                          <X size={15} strokeWidth={2.4} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => executeCompanySearch()}
                        style={{
                          background: '#0f4c81',
                          border: 'none',
                          color: '#ffffff',
                          cursor: 'pointer',
                          padding: '6px 8px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: 6
                        }}
                        title="Buscar en catálogo (Enter)"
                      >
                        <Search size={14} strokeWidth={2.5} />
                      </button>
                    </div>
                    {showCompanyResults && companySearchSubmitted.trim() && (
                      <div className="quote-mobile-company-drop">
                        {filteredCompanies.map(c => (
                          <div
                            key={c.id}
                            className="quote-mobile-company-drop-item"
                            onClick={() => {
                              handleCompanySelect(c);
                            }}
                          >
                            <span style={{ fontWeight: 800, color: '#0f172a' }}>{c.name}</span>
                            <span style={{ fontSize: 11, color: '#64748b' }}>{c.owner ? `Encargado: ${c.owner}` : 'Sin encargado'} {c.nit ? `• NIT: ${c.nit}` : ''}</span>
                          </div>
                        ))}
                        {filteredCompanies.length === 0 && (
                          <div style={{ padding: '10px 14px', fontSize: 12, color: '#64748b' }}>
                            No se encontraron empresas con "{companySearchSubmitted.trim()}"
                          </div>
                        )}
                        <div
                          className="quote-mobile-company-drop-item"
                          style={{ color: '#0f4c81', fontWeight: 800, background: '#e8f1fb' }}
                          onClick={() => {
                            setShowCompanyResults(false);
                            openCreateCompanyModal();
                          }}
                        >
                          + Registrar nueva empresa "{companySearchSubmitted.trim()}"
                        </div>
                      </div>
                    )}
                  </div>

                  {selectedQuoteCompany ? (
                    <div style={{ fontSize: 12, color: '#166534', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f0fdf4', padding: '6px 10px', borderRadius: 6, border: '1px solid #bbf7d0' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <Check size={14} strokeWidth={2.5} />
                        <span>Vinculada: <strong>{selectedQuoteCompany.name}</strong></span>
                      </div>
                      <button
                        type="button"
                        onClick={handleUnlinkCompany}
                        style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontSize: 11, fontWeight: 700, textDecoration: 'underline', padding: '2px 4px' }}
                        title="Desvincular institución de esta cotización"
                      >
                        Desvincular
                      </button>
                    </div>
                  ) : quote.companyName ? (
                    <div style={{ fontSize: 12, color: '#b45309', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#fffbeb', padding: '6px 10px', borderRadius: 6, border: '1px solid #fde68a' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <AlertTriangle size={14} strokeWidth={2.2} />
                        <span>Asignada: <strong>{quote.companyName}</strong> (No en catálogo)</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleUnlinkCompany}
                        style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontSize: 11, fontWeight: 700, textDecoration: 'underline', padding: '2px 4px' }}
                        title="Desvincular institución de esta cotización"
                      >
                        Desvincular
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Tarjeta 2: Contacto y Encargado */}
                <div className="quote-mobile-card">
                  <div className="quote-mobile-card-header">
                    <div>
                      <div className="quote-mobile-card-eyebrow">Contacto Principal</div>
                      <h3 className="quote-mobile-card-title">Encargado de la Empresa</h3>
                    </div>
                  </div>

                  {selectedQuoteCompany && Array.isArray(selectedQuoteCompany.managers) && selectedQuoteCompany.managers.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>Seleccionar de catálogo</span>
                        <button
                          type="button"
                          onClick={() => {
                            setQuickManagerDraft({ name: '', phone: '', email: '', address: '' });
                            setShowQuickManagerModal(true);
                          }}
                          style={{ background: 'none', border: 'none', color: '#0f4c81', fontSize: 11, fontWeight: 800, cursor: 'pointer', padding: 0 }}
                        >
                          + Agregar contacto
                        </button>
                      </div>
                      <select
                        className="quote-mobile-pill-select"
                        style={{ width: '100%', height: 40, minHeight: 40, fontSize: 13 }}
                        value={
                          selectedQuoteCompany.managers.some(m => String(m.id || '') === String(quote.managerId || ''))
                            ? String(quote.managerId)
                            : selectedQuoteCompany.managers.some(m => String(m.name || '').trim().toLowerCase() === String(quote.contact || quote.managerName || '').trim().toLowerCase())
                            ? (selectedQuoteCompany.managers.find(m => String(m.name || '').trim().toLowerCase() === String(quote.contact || quote.managerName || '').trim().toLowerCase())?.id || '')
                            : (quote.contact ? '__current_custom__' : (selectedQuoteCompany.managers[0]?.id || ''))
                        }
                        onChange={e => {
                          if (e.target.value === '__current_custom__') return;
                          applyCompanyManager(selectedQuoteCompany, e.target.value);
                        }}
                      >
                        {quote.contact && !selectedQuoteCompany.managers.some(m => String(m.name || '').trim().toLowerCase() === String(quote.contact).trim().toLowerCase()) && (
                          <option value="__current_custom__">👤 {quote.contact} (Contacto asignado)</option>
                        )}
                        {selectedQuoteCompany.managers.map(manager => (
                          <option key={manager.id || manager.name} value={manager.id || manager.name}>
                            {manager.name} {manager.phone ? `(${manager.phone})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Nombre del Contacto</span>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 40, minHeight: 40 }}
                      value={quote.contact || ''}
                      onChange={e => {
                        const val = e.target.value;
                        setQuote(p => ({ ...p, contact: val, managerName: val }));
                      }}
                      placeholder="Ej: Lic. Mario Estrada"
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Teléfono</span>
                      <input
                        type="text"
                        className="quote-mobile-search-input"
                        style={{ height: 40, minHeight: 40 }}
                        value={quote.phone || ''}
                        onChange={e => setQuote(p => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))}
                        placeholder="Ej: 55554444"
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Correo</span>
                      <input
                        type="email"
                        className="quote-mobile-search-input"
                        style={{ height: 40, minHeight: 40 }}
                        value={quote.email || ''}
                        onChange={e => setQuote(p => ({ ...p, email: e.target.value }))}
                        placeholder="correo@empresa.com"
                      />
                    </div>
                  </div>
                </div>

                {/* Tarjeta 3: Facturación Fiscal */}
                <div className="quote-mobile-card">
                  <div className="quote-mobile-card-header">
                    <div>
                      <div className="quote-mobile-card-eyebrow">Datos Fiscales</div>
                      <h3 className="quote-mobile-card-title">Facturación</h3>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Facturar A (Razón Social)</span>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 40, minHeight: 40 }}
                      value={quote.billTo || ''}
                      onChange={e => setQuote(p => ({ ...p, billTo: e.target.value }))}
                      placeholder="Nombre o razón social para factura"
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>NIT</span>
                      <input
                        type="text"
                        className="quote-mobile-search-input"
                        style={{ height: 40, minHeight: 40 }}
                        value={quote.nit || ''}
                        onChange={e => setQuote(p => ({ ...p, nit: e.target.value }))}
                        placeholder="NIT o CF"
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Dirección Fiscal</span>
                      <input
                        type="text"
                        className="quote-mobile-search-input"
                        style={{ height: 40, minHeight: 40 }}
                        value={quote.address || ''}
                        onChange={e => setQuote(p => ({ ...p, address: e.target.value }))}
                        placeholder="Ciudad o dirección"
                      />
                    </div>
                  </div>
                </div>

                {/* Tarjeta 4: Detalles del Evento */}
                <div className="quote-mobile-card">
                  <div className="quote-mobile-card-header">
                    <div>
                      <div className="quote-mobile-card-eyebrow">Parámetros</div>
                      <h3 className="quote-mobile-card-title">Detalles del Evento</h3>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Tipo de Evento</span>
                      <input
                        type="text"
                        className="quote-mobile-search-input"
                        style={{ height: 40, minHeight: 40, background: '#f1f5f9', cursor: 'not-allowed' }}
                        value={quote.eventType || 'Social'}
                        readOnly
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Salón / Espacio</span>
                      <input
                        type="text"
                        className="quote-mobile-search-input"
                        style={{ height: 40, minHeight: 40 }}
                        value={quote.venue || ''}
                        onChange={e => setQuote(p => ({ ...p, venue: e.target.value }))}
                        placeholder="Salón asignado"
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Comensales (PAX)</span>
                      <input
                        type="number"
                        className="quote-mobile-search-input"
                        style={{ height: 40, minHeight: 40 }}
                        value={quote.people || ''}
                        onChange={e => setQuote(p => ({ ...p, people: e.target.value.replace(/\D/g, '') }))}
                        placeholder="Ej: 150"
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>No. Folio</span>
                      <input
                        type="text"
                        className="quote-mobile-search-input"
                        style={{ height: 40, minHeight: 40 }}
                        value={quote.folio || ''}
                        onChange={e => setQuote(p => ({ ...p, folio: e.target.value }))}
                        placeholder="Ej: FOL-001"
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Observaciones de la Cotización</span>
                    <textarea
                      className="quote-mobile-search-input"
                      style={{ height: 60, minHeight: 60, padding: '8px 12px' }}
                      value={quote.notes || ''}
                      onChange={e => setQuote(p => ({ ...p, notes: e.target.value }))}
                      placeholder="Notas especiales, requerimientos del cliente..."
                    />
                  </div>
                </div>
              </div>

              <footer className="quote-mobile-modal-footer">
                <button
                  type="button"
                  className="quote-mobile-btn-save-cta"
                  onClick={() => setShowDocPanel(false)}
                >
                  <Check size={18} strokeWidth={2.4} />
                  <span>Aplicar y Guardar Datos</span>
                </button>
              </footer>
            </div>
          )}
        </div>
  );
}
