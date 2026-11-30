import { AlertTriangle, Calendar, Check, FileText, Plus, PlusCircle, Search, ShoppingCart, Sparkles, Trash2, X } from 'lucide-react';
import QuoteDiscountAuthControl from './QuoteDiscountAuthControl';
import authService from '../../../../services/authService';
import { card, fieldInput, fieldLabel, fieldSelect, moneyGT } from './quoteModalUtils';
import toast from 'react-hot-toast';

export default function QuoteCatalogAndCartGrid({ abonosTotal, addServiceItem, allCartDates, authLoading, availableServiceDates, discountAuth, event, filteredServices, handleApplyTemplate, handleSelectAllDayToggle, handleSelectRowToggle, highlightedRowIds, menuMontajeSummary, mobileTab, quickTemplates, quote, removeServiceItem, saldoAFavor, saldoPendiente, selectedCatalogService, selectedItemIds, selectedServiceDate, serviceQty, serviceSearch, setAuthLoading, setDiscountAuth, setMobileTab, setQuote, setSelectedCatalogService, setSelectedServiceDate, setServiceQty, setServiceSearch, setShowCreateServiceModal, tipConfig, totals }) {
  return (
        <div id="qp-body" style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: '14px 18px 24px' }}>

          {/* Selector de pestañas móvil */}
          <div className="qp-mobile-tabs">
            <button
              type="button"
              className={`qp-mobile-tab-btn ${mobileTab === 'carrito' ? 'active' : ''}`}
              onClick={() => setMobileTab('carrito')}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
            >
              <ShoppingCart size={13} strokeWidth={2} />
              <span>Carrito ({quote.items?.length || 0}) • {moneyGT(totals.total, quote.currency)}</span>
            </button>
            <button
              type="button"
              className={`qp-mobile-tab-btn ${mobileTab === 'agregar' ? 'active' : ''}`}
              onClick={() => setMobileTab('agregar')}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
            >
              <Plus size={13} strokeWidth={2.2} />
              <span>Catálogo / Plantillas</span>
            </button>
          </div>

          {/* ── Grid principal: izquierda (agregar servicios) + derecha (tabla) ── */}
          <div className="qp-main-grid" style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 12, alignItems: 'start' }}>

            {/* ════ PANEL IZQUIERDO ════ */}
            <div
              className={`qp-sticky-left-panel ${mobileTab !== 'agregar' ? 'qp-mobile-hidden' : ''}`}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                position: 'sticky',
                top: '10px',
                maxHeight: 'calc(100vh - 120px)',
                minWidth: 0,
                overflowY: 'auto',
                overflowX: 'hidden',
                scrollbarWidth: 'thin'
              }}
            >

              {!quote.templateIds?.length ? (
                <div style={{ ...card, textAlign: 'center', padding: '36px 16px' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: 10, background: '#f1f5f9', color: '#64748b', margin: '0 auto 10px' }}>
                    <FileText size={22} strokeWidth={1.8} />
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#475569', marginBottom: 6 }}>Selecciona un contrato</div>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>Elige Servihosp o Jardines en la barra superior para comenzar a agregar servicios.</div>
                </div>
              ) : (
              <>
              {/* Buscar servicio */}
              <div style={card}>
                <div className="eyebrow">Catálogo</div>
                <div className="section-title">Agregar servicio</div>
                <div style={{ position: 'relative', marginBottom: 8 }}>
                  <Search size={14} strokeWidth={2} color="#94a3b8" style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  <input
                    id="quoteServiceSearchInput"
                    style={{ ...fieldInput, paddingLeft: '28px', paddingRight: selectedCatalogService ? '30px' : '9px' }}
                    value={serviceSearch}
                    onChange={e => {
                      setServiceSearch(e.target.value);
                      if (selectedCatalogService && selectedCatalogService.name !== e.target.value) {
                        setSelectedCatalogService(null);
                      }
                    }}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (selectedCatalogService) {
                          addServiceItem(selectedCatalogService);
                        }
                      }
                    }}
                    placeholder="Buscar servicio..."
                  />
                  {selectedCatalogService && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCatalogService(null);
                        setServiceSearch('');
                      }}
                      style={{
                        position: 'absolute',
                        right: 8,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'none',
                        border: 'none',
                        color: '#94a3b8',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 2
                      }}
                      title="Limpiar búsqueda"
                    >
                      <X size={13} strokeWidth={2.2} />
                    </button>
                  )}
                  {filteredServices.length > 0 && (
                    <div className="qp-search-drop" style={{ position: 'absolute', top: 'calc(100% + 2px)', left: 0, right: 0, zIndex: 200, background: '#fff', border: '1px solid #cbd5e1', borderRadius: 7, maxHeight: 180, overflowY: 'auto', boxShadow: '0 6px 18px rgba(0,0,0,.1)' }}>
                      {filteredServices.map(s => (
                        <div
                          key={s.id}
                          onMouseDown={e => {
                            e.preventDefault();
                            setSelectedCatalogService(s);
                            setServiceSearch(s.name);
                            setTimeout(() => {
                              document.getElementById('quoteServiceQtyInput')?.focus();
                            }, 50);
                          }}
                          style={{ padding: '7px 11px', fontSize: 12, cursor: 'pointer', borderBottom: '1px solid #f1f5f9', color: '#334155' }}
                        >
                          <div style={{ fontWeight: 600 }}>{s.name}</div>
                          <div style={{ fontSize: 10, color: '#94a3b8' }}>{s.category} — {moneyGT(s.price, quote.currency)}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
                  <div style={{ flex: '0 0 76px', minWidth: 0 }}>
                    <label style={fieldLabel}>Cantidad</label>
                    <input
                      id="quoteServiceQtyInput"
                      style={{ ...fieldInput, width: '100%' }}
                      type="number"
                      min="1"
                      value={serviceQty}
                      onChange={e => {
                        const raw = e.target.value;
                        setServiceQty(raw === '' ? '' : parseInt(raw) || 1);
                      }}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (selectedCatalogService) {
                            addServiceItem(selectedCatalogService);
                          }
                        }
                      }}
                    />
                  </div>
                  <div style={{ flex: '1 1 0%', minWidth: 0 }}>
                    <label style={fieldLabel}>Fecha servicio</label>
                    <select style={{ ...fieldSelect, width: '100%' }} value={selectedServiceDate} onChange={e => setSelectedServiceDate(e.target.value)}>
                      {availableServiceDates.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                  <button 
                    className="qp-btn" 
                    style={{ 
                      width: '100%',
                      minWidth: 0,
                      background: selectedCatalogService ? '#10b981' : '#cbd5e1', 
                      color: selectedCatalogService ? '#fff' : '#64748b', 
                      cursor: selectedCatalogService ? 'pointer' : 'not-allowed',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5
                    }} 
                    type="button" 
                    disabled={!selectedCatalogService}
                    onClick={() => addServiceItem(selectedCatalogService)}
                  >
                    <Plus size={13} strokeWidth={2.2} />
                    <span>Agregar servicio</span>
                  </button>
                  <button 
                    className="qp-btn" 
                    style={{ 
                      width: '100%',
                      minWidth: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5
                    }} 
                    type="button" 
                    onClick={() => setShowCreateServiceModal(true)}
                  >
                    <Plus size={13} strokeWidth={2.2} />
                    <span>Crear nuevo servicio</span>
                  </button>
                </div>
              </div>
              </>
              )}
              <div style={card}>
                <div className="eyebrow">Plantillas rápidas</div>
                <div className="section-title">Aplicar plantilla</div>
                <select style={{ ...fieldSelect, marginBottom: 8 }} value={quote.templateId} onChange={e => setQuote(p => ({ ...p, templateId: e.target.value }))}>
                  <option value="">— Seleccionar —</option>
                  {quickTemplates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <button 
                  className="qp-btn" 
                  style={{ 
                    width: '100%',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 5
                  }} 
                  type="button" 
                  onClick={handleApplyTemplate}
                >
                  <Sparkles size={13} strokeWidth={2} />
                  <span>Aplicar plantilla</span>
                </button>
              </div>

              {/* Resumen rápido */}
              <div style={{ ...card, background: '#f8fafc' }}>
                <div className="eyebrow">Resumen</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {[
                    { label: 'Subtotal', val: totals.subtotal },
                    ...(totals.discountAmount > 0 ? [{ label: 'Descuento', val: totals.discountAmount }] : []),
                    ...(totals.proposedDiscountAmount > 0 && !totals.isDiscountApproved ? [{ label: 'Desc. propuesto (pend.)', val: totals.proposedDiscountAmount }] : []),
                  ].map(r => (
                    <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: r.label.includes('propuesto') ? '#b45309' : '#64748b' }}>
                      <span>{r.label}</span><strong>{moneyGT(r.val, quote.currency)}</strong>
                    </div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 900, color: '#0f172a', paddingTop: 4, borderTop: '1px solid #e2e8f0', marginTop: 2 }}>
                    <span>Total</span><strong>{moneyGT(totals.total, quote.currency)}</strong>
                  </div>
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
                    isMobile={false}
                  />
                    </div>
                  </div>
                </div>

            {/* fin panel izquierdo */}

            {/* ════ ZONA TABLA ════ */}
            <div className={`qp-right-table-panel ${mobileTab !== 'carrito' ? 'qp-mobile-hidden' : ''}`} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>

              {/* Tabla de servicios */}
              <div style={card}>
                <div className="qp-cart-sticky-header" style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  flexWrap: 'wrap',
                  gap: 12,
                  marginBottom: 16
                }}>
                  <div>
                    <div className="eyebrow" style={{ fontSize: 10, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 2 }}>CARRITO OPERATIVO</div>
                    <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: 0 }}>Servicios y productos agregados</div>
                    <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>Control cronológico, cantidades, precios y cómputo de subtotales.</div>
                  </div>
                </div>

                {menuMontajeSummary.count > 0 && (
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 1fr) auto',
                    alignItems: 'center',
                    gap: 12,
                    marginBottom: 12,
                    padding: '10px 12px',
                    borderRadius: 9,
                    border: '1px solid #bfdbfe',
                    background: '#eff6ff'
                  }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: '#1d4ed8', marginBottom: 2 }}>
                        Menu & Montaje guardado
                      </div>
                      <div style={{ fontSize: 12, color: '#334155', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        V{menuMontajeSummary.version} - {menuMontajeSummary.count} registro(s) - {menuMontajeSummary.datesLabel} - {menuMontajeSummary.salonsLabel}
                      </div>
                    </div>

                  </div>
                )}

                <div className="qp-cart-items-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingRight: 4, paddingBottom: 4 }}>
                  {!quote.templateIds?.length ? (
                    <div style={{ ...card, padding: '36px 16px', textAlign: 'center', background: '#ffffff', flexShrink: 0 }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: 10, background: '#f1f5f9', color: '#64748b', margin: '0 auto 10px' }}>
                        <FileText size={22} strokeWidth={1.8} />
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: '#475569', marginBottom: 4 }}>Selecciona un contrato</div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>Para agregar servicios, primero elige Servihosp o Jardines en la barra superior.</div>
                    </div>
                  ) : (allCartDates.length === 0 && quote.items.length === 0) ? (
                    <div style={{ ...card, padding: '36px 16px', textAlign: 'center', background: '#ffffff', flexShrink: 0 }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: 10, background: '#f1f5f9', color: '#94a3b8', margin: '0 auto 10px' }}>
                        <ShoppingCart size={22} strokeWidth={1.8} />
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: '#94a3b8', marginBottom: 4 }}>Tu carrito aún está vacío</div>
                      <div style={{ fontSize: 11, color: '#cbd5e1' }}>Busca un servicio en el panel izquierdo</div>
                    </div>
                  ) : (
                    allCartDates.map(date => {
                      const norm = (s) => String(s || '').trim().slice(0, 10);
                      const fallbackDate = availableServiceDates[0] || norm(quote.eventDate) || 'sin-fecha';
                      const dayItems = quote.items.filter(item => (norm(item.serviceDate || item.date || item.eventDate) || fallbackDate) === date);
                      const isAllDaySelected = dayItems.length > 0 && dayItems.every(i => selectedItemIds.has(i.rowId));
                      const daySubtotal = dayItems.reduce((sum, item) => sum + (Number(item.qty || 0) * Number(item.price || 0)), 0);
                      const isOutOfEvent = !availableServiceDates.includes(date);

                      return (
                        <div key={date} style={{
                          flexShrink: 0,
                          border: isOutOfEvent ? '1.5px solid #f59e0b' : '1px solid #e2e8f0',
                          borderRadius: 8,
                          overflow: 'hidden',
                          background: isOutOfEvent ? '#fffdfa' : '#ffffff',
                          boxShadow: isOutOfEvent ? '0 2px 8px rgba(245, 158, 11, 0.12)' : 'none'
                        }}>
                          <div style={{ 
                            background: isOutOfEvent ? '#fffbeb' : '#ffffff', 
                            padding: '10px 14px', 
                            borderBottom: '1px solid #f1f5f9', 
                            display: 'flex', 
                            justifyContent: 'space-between', 
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 8
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                              <span style={{ fontSize: 13, fontWeight: 800, color: isOutOfEvent ? '#b45309' : '#0f172a', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                <Calendar size={14} strokeWidth={2} style={{ color: isOutOfEvent ? '#b45309' : '#64748b' }} />
                                <span>{date}</span>
                              </span>
                              {isOutOfEvent && (
                                <span style={{
                                  background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a',
                                  fontSize: 10, fontWeight: 800, padding: '2px 8px', borderRadius: 999,
                                  display: 'inline-flex', alignItems: 'center', gap: 4
                                }}>
                                  <AlertTriangle size={11} strokeWidth={2.2} />
                                  <span>Fecha fuera del evento actual</span>
                                </span>
                              )}
                              <span style={{
                                background: dayItems.length > 0 ? '#dcfce7' : '#f1f5f9',
                                color: dayItems.length > 0 ? '#15803d' : '#64748b',
                                fontSize: 10.5,
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: 999
                              }}>
                                {dayItems.length} {dayItems.length === 1 ? 'servicio' : 'servicios'}
                              </span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                              {isOutOfEvent && dayItems.length > 0 && availableServiceDates.length > 0 && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <span style={{ fontSize: 11, color: '#92400e', fontWeight: 700 }}>Mover día a:</span>
                                  <select
                                    style={{
                                      fontSize: 11, fontWeight: 800, padding: '4px 8px', borderRadius: 6,
                                      border: '1.5px solid #d97706', background: '#ffffff', color: '#0f172a',
                                      cursor: 'pointer', outline: 'none'
                                    }}
                                    defaultValue=""
                                    onChange={(e) => {
                                      const targetDate = e.target.value;
                                      if (!targetDate) return;
                                      setQuote(prev => ({
                                        ...prev,
                                        items: prev.items.map(it => {
                                          const itDate = norm(it.serviceDate || it.date || it.eventDate);
                                          return itDate === date ? { ...it, serviceDate: targetDate } : it;
                                        })
                                      }));
                                      toast.success(`Servicios movidos a ${targetDate}`);
                                    }}
                                  >
                                    <option value="" disabled>Seleccionar fecha...</option>
                                    {availableServiceDates.map(d => (
                                      <option key={d} value={d}>{d}</option>
                                    ))}
                                  </select>
                                </div>
                              )}
                              <div style={{ fontSize: 12, color: isOutOfEvent ? '#b45309' : '#475569', fontWeight: 600 }}>
                                Subtotal día: <strong style={{ color: isOutOfEvent ? '#b45309' : '#0f172a', fontWeight: 800 }}>{moneyGT(daySubtotal, quote.currency)}</strong>
                              </div>
                            </div>
                          </div>
                          
                          {dayItems.length === 0 ? (
                            <div style={{ padding: '28px 16px', textAlign: 'center', background: '#ffffff' }}>
                              <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 32, borderRadius: '50%', background: '#f1f5f9', color: '#64748b', margin: '0 auto 8px' }}>
                                <PlusCircle size={18} strokeWidth={2} />
                              </div>
                              <div style={{ fontSize: 12, color: '#64748b', fontWeight: 500, marginBottom: 6 }}>
                                Sin servicios asignados a este día.
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedServiceDate(date);
                                  const searchInp = document.getElementById('quoteServiceSearchInput');
                                  if (searchInp) searchInp.focus();
                                }}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: '#0f766e',
                                  fontSize: 12,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  textDecoration: 'underline'
                                }}
                              >
                                + Agregar servicio a este día
                              </button>
                            </div>
                          ) : (
                            <div style={{ overflowX: 'auto' }}>
                              <table className="qp-tbl">
                                <thead>
                                  <tr>
                                    <th style={{ width: 36, textAlign: 'center' }}>
                                      <label className={`qp-checkbox-control ${isAllDaySelected ? 'is-checked' : ''}`}>
                                        <input
                                          type="checkbox"
                                          className="qp-checkbox"
                                          checked={isAllDaySelected}
                                          onChange={() => handleSelectAllDayToggle(date)}
                                          aria-label={`Seleccionar todos los servicios del ${date}`}
                                        />
                                        <span className="qp-checkbox-indicator" aria-hidden="true">
                                          {isAllDaySelected && <Check className="qp-checkbox-check" size={14} strokeWidth={3} />}
                                        </span>
                                      </label>
                                    </th>
                                    <th style={{ width: 135 }}>Fecha</th>
                                    <th style={{ width: 65, textAlign: 'center' }}>Cant.</th>
                                    <th style={{ minWidth: 200 }}>Servicio / Concepto</th>
                                    <th style={{ width: 110, textAlign: 'right' }}>Precio unitario</th>
                                    <th style={{ width: 105, textAlign: 'right' }}>Total</th>
                                    <th style={{ width: 64, textAlign: 'center' }}>Acciones</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {dayItems.map((item, itemIdx) => {
                                    const lineTotal = Number(item.qty || 0) * Number(item.price || 0);
                                    const currentItemDate = norm(item.serviceDate || item.date || item.eventDate || date);
                                    const itemOutOfEvent = !availableServiceDates.includes(currentItemDate);
                                    const isRowHighlighted = highlightedRowIds.has(item.rowId);
                                    return (
                                      <tr
                                        key={item.rowId || `item_${date}_${itemIdx}`}
                                        id={`quote-row-${item.rowId}`}
                                        className={`${selectedItemIds.has(item.rowId) ? 'sel' : ''} ${isRowHighlighted ? 'qp-row-highlight-pulse' : ''}`}
                                        style={{ background: itemOutOfEvent ? '#fffbeb20' : undefined }}
                                        aria-selected={selectedItemIds.has(item.rowId)}
                                      >
                                        <td style={{ textAlign: 'center', width: 36 }}>
                                          <label className={`qp-checkbox-control ${selectedItemIds.has(item.rowId) ? 'is-checked' : ''}`}>
                                            <input
                                              type="checkbox"
                                              className="qp-checkbox"
                                              checked={selectedItemIds.has(item.rowId)}
                                              onChange={() => handleSelectRowToggle(item.rowId)}
                                              aria-label={`Seleccionar servicio ${item.name || `fila ${itemIdx + 1}`}`}
                                            />
                                            <span className="qp-checkbox-indicator" aria-hidden="true">
                                              {selectedItemIds.has(item.rowId) && <Check className="qp-checkbox-check" size={14} strokeWidth={3} />}
                                            </span>
                                          </label>
                                        </td>
                                        <td style={{ width: 135 }}>
                                          <select
                                            className="qp-select-date"
                                            value={currentItemDate}
                                            onChange={e => setQuote(p => ({ ...p, items: p.items.map(i => i.rowId === item.rowId ? { ...i, serviceDate: e.target.value } : i) }))}
                                            style={{
                                              border: itemOutOfEvent ? '1.5px solid #f59e0b' : '1px solid #cbd5e1',
                                              background: itemOutOfEvent ? '#fef3c7' : '#ffffff',
                                              color: itemOutOfEvent ? '#92400e' : '#0f172a',
                                              fontWeight: itemOutOfEvent ? 700 : 500,
                                              padding: '4px 6px',
                                              borderRadius: 6
                                            }}
                                          >
                                            {itemOutOfEvent && (
                                              <option value={currentItemDate}>{currentItemDate} (Fuera del evento)</option>
                                            )}
                                            {availableServiceDates.map(d => <option key={d} value={d}>{d}</option>)}
                                          </select>
                                        </td>
                                        <td style={{ width: 65, textAlign: 'center' }}>
                                          <input type="number" className="qp-input-qty" value={item.qty} onChange={e => {
                                            const raw = e.target.value;
                                            setQuote(p => ({ ...p, items: p.items.map(i => i.rowId === item.rowId ? { ...i, qty: raw === '' ? '' : parseInt(raw) || 1 } : i) }));
                                          }} />
                                        </td>
                                        <td>
                                          <input type="text" className="qp-input-service" value={item.name} onChange={e => setQuote(p => ({ ...p, items: p.items.map(i => i.rowId === item.rowId ? { ...i, name: e.target.value } : i) }))} />
                                        </td>
                                        <td style={{ width: 110, textAlign: 'right' }}>
                                          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
                                            <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700 }}>{quote.currency === 'USD' ? '$' : 'Q'}</span>
                                            <input type="number" className="qp-input-price" value={item.price} onChange={e => {
                                              const raw = e.target.value;
                                              setQuote(p => ({ ...p, items: p.items.map(i => i.rowId === item.rowId ? { ...i, price: raw === '' ? '' : parseFloat(raw) || 0 } : i) }));
                                            }} />
                                          </div>
                                        </td>
                                        <td style={{ width: 105, textAlign: 'right', fontWeight: 800, color: '#0f4c81', whiteSpace: 'nowrap' }}>{moneyGT(lineTotal, quote.currency)}</td>
                                        <td style={{ textAlign: 'center', width: 64, whiteSpace: 'nowrap' }}>
                                          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                                            <button
                                              type="button"
                                              className="qp-row-action-btn btn-del"
                                              onClick={() => removeServiceItem(item.rowId)}
                                              title="Eliminar servicio"
                                              aria-label={`Eliminar servicio ${item.name || `fila ${itemIdx + 1}`}`}
                                            >
                                              <Trash2 className="qp-delete-icon" size={16} strokeWidth={2.4} aria-hidden="true" />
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
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Totales / descuento / propina */}
                <div className="qp-totals" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginTop: 16, paddingTop: 16, borderTop: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                    {/* Descuento Comercial */}
                    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
                      <div>
                        <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', display: 'block', marginBottom: 4 }}>Tipo Descuento</label>
                        <select style={{ ...fieldSelect, width: 130, height: 38 }} value={String(quote.discountType || '').trim().toUpperCase() === 'PERCENT' ? 'PERCENT' : 'AMOUNT'} onChange={e => setQuote(p => ({ ...p, discountType: e.target.value }))}>
                          <option value="AMOUNT">Monto fijo ({quote.currency === 'USD' ? '$' : 'Q'})</option>
                          <option value="PERCENT">Porcentaje (%)</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', display: 'block', marginBottom: 4 }}>Valor Descuento</label>
                        <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                          <span style={{ position: 'absolute', left: 10, fontSize: 12, color: '#64748b', fontWeight: 700 }}>
                            {quote.discountType === 'PERCENT' ? '%' : (quote.currency === 'USD' ? '$' : 'Q')}
                          </span>
                          <input
                            style={{ ...fieldInput, width: 110, height: 38, paddingLeft: 26, fontSize: 13, fontWeight: 700 }}
                            type="number"
                            value={quote.discountValue}
                            onChange={e => {
                              const raw = e.target.value;
                              setQuote(p => ({ ...p, discountValue: raw === '' ? '' : parseFloat(raw) || 0 }));
                            }}
                            min="0"
                            step="0.01"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Propina */}
                    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', paddingLeft: 14, borderLeft: '1px dashed #cbd5e1' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                          <label style={{ fontSize: 11, fontWeight: 700, color: '#0369a1', margin: 0 }}>Propina</label>
                          {quote.tipValue > 0 && (
                            <span style={{ fontSize: 10, padding: '1px 6px', background: '#e0f2fe', color: '#0284c7', borderRadius: 999, fontWeight: 800 }}>Activa</span>
                          )}
                        </div>
                        <select style={{ ...fieldSelect, width: 130, height: 38, borderColor: quote.tipValue > 0 ? '#38bdf8' : undefined }} value={quote.tipType} onChange={e => setQuote(p => ({ ...p, tipType: e.target.value }))}>
                          <option value="PERCENT">Porcentaje (%)</option>
                          <option value="AMOUNT">Monto fijo ({quote.currency === 'USD' ? '$' : 'Q'})</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: 11, fontWeight: 700, color: '#0369a1', display: 'block', marginBottom: 4 }}>Valor Propina</label>
                        <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                          <span style={{ position: 'absolute', left: 10, fontSize: 12, color: '#0284c7', fontWeight: 700 }}>
                            {quote.tipType === 'PERCENT' ? '%' : (quote.currency === 'USD' ? '$' : 'Q')}
                          </span>
                          <input
                            style={{ ...fieldInput, width: 105, height: 38, paddingLeft: 26, fontSize: 13, fontWeight: 700, borderColor: quote.tipValue > 0 ? '#38bdf8' : undefined }}
                            type="number"
                            value={quote.tipValue}
                            onChange={e => {
                              const raw = e.target.value;
                              setQuote(p => ({ ...p, tipValue: raw === '' ? '' : parseFloat(raw) || 0 }));
                            }}
                            min="0"
                            step="0.01"
                          />
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          title={`Aplicar ${tipConfig.defaultPercent || 10}% sugerido`}
                          onClick={() => setQuote(p => ({ ...p, tipType: 'PERCENT', tipValue: tipConfig.defaultPercent || 10 }))}
                          style={{ height: 38, padding: '0 9px', fontSize: 11, fontWeight: 700, background: '#f0f9ff', color: '#0284c7', border: '1px solid #bae6fd', borderRadius: 6, cursor: 'pointer', whiteSpace: 'nowrap' }}
                        >
                          {tipConfig.defaultPercent || 10}% Sugerido
                        </button>
                        {quote.tipValue > 0 && (
                          <button
                            type="button"
                            title="Quitar propina"
                            onClick={() => setQuote(p => ({ ...p, tipValue: 0 }))}
                            style={{ height: 38, padding: '0 8px', fontSize: 11, fontWeight: 700, background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 6, cursor: 'pointer' }}
                          >
                            Quitar
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-end' }}>
                    <div style={{ fontSize: 12, color: '#64748b' }}>
                      Subtotal: <strong style={{ color: '#0f172a', marginLeft: 6 }}>{moneyGT(totals.subtotal, quote.currency)}</strong>
                    </div>
                    {totals.discountAmount > 0 && (
                      <div style={{ fontSize: 12, color: '#dc2626', fontWeight: 600 }}>
                        Descuento aplicado: <strong style={{ color: '#dc2626', marginLeft: 6 }}>- {moneyGT(totals.discountAmount, quote.currency)}</strong>
                      </div>
                    )}
                    {totals.proposedDiscountAmount > 0 && !totals.isDiscountApproved && (
                      <div style={{ fontSize: 11, color: '#b45309', background: '#fffbeb', border: '1px solid #fef3c7', padding: '4px 10px', borderRadius: 6, maxWidth: 360, textAlign: 'right', lineHeight: '1.3' }}>
                        <div>Descuento propuesto: <strong style={{ color: '#d97706' }}>- {moneyGT(totals.proposedDiscountAmount, quote.currency)}</strong></div>
                        <div style={{ fontSize: 10, color: '#92400e', marginTop: 2 }}>{totals.discountPendingNotice}</div>
                      </div>
                    )}
                    <div style={{ width: '100%', maxWidth: 320 }}>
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
                        isMobile={false}
                      />
                    </div>
                    {totals.tipAmount > 0 && (
                      <div style={{ fontSize: 12, color: '#0284c7', fontWeight: 600 }}>
                        Propina ({quote.tipType === 'PERCENT' ? `${Number(quote.tipValue).toFixed(0)}%` : 'fija'}): <strong style={{ color: '#0284c7', marginLeft: 6 }}>+ {moneyGT(totals.tipAmount, quote.currency)}</strong>
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 4 }}>
                      <span style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>Total cotización:</span>
                      <span style={{ fontSize: 24, fontWeight: 900, color: '#005954' }}>{moneyGT(totals.total, quote.currency)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Estado de cuenta / Control Financiero */}
              <div className="qp-financial" style={{ ...card, background: '#ffffff', border: '1px solid #e2e8f0', padding: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                  <div>
                    <div className="eyebrow" style={{ fontSize: 10, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 2 }}>CONTROL FINANCIERO</div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', margin: 0 }}>Estado de cuenta</div>
                  </div>
                  <div>
                    {saldoPendiente > 0 ? (
                      <span style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', fontSize: 11, fontWeight: 700, padding: '4px 12px', borderRadius: 999 }}>
                        Pago pendiente
                      </span>
                    ) : saldoAFavor > 0 ? (
                      <span style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', fontSize: 11, fontWeight: 700, padding: '4px 12px', borderRadius: 999 }}>
                        Saldo a favor
                      </span>
                    ) : (
                      <span style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', fontSize: 11, fontWeight: 700, padding: '4px 12px', borderRadius: 999, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Check size={12} strokeWidth={2.5} /> Pagado
                      </span>
                    )}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '12px 14px' }}>
                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, marginBottom: 4 }}>Total Cotizado</div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: '#0f172a' }}>{moneyGT(totals.total, quote.currency)}</div>
                  </div>

                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '12px 14px' }}>
                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, marginBottom: 4 }}>Total Abonado</div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: '#059669' }}>{moneyGT(abonosTotal, quote.currency)}</div>
                  </div>

                  <div style={{
                    background: saldoPendiente > 0 ? '#fffdfd' : '#f0fdf4',
                    border: `1.5px solid ${saldoPendiente > 0 ? '#fee2e2' : '#bbf7d0'}`,
                    borderRadius: 8,
                    padding: '12px 14px'
                  }}>
                    <div style={{ fontSize: 11, color: saldoPendiente > 0 ? '#b91c1c' : '#166534', fontWeight: 700, marginBottom: 4 }}>
                      {saldoAFavor > 0 ? 'Saldo a Favor' : 'Saldo Pendiente'}
                    </div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: saldoPendiente > 0 ? '#dc2626' : saldoAFavor > 0 ? '#059669' : '#16a34a' }}>
                      {saldoAFavor > 0 ? moneyGT(saldoAFavor, quote.currency) : moneyGT(saldoPendiente, quote.currency)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Notas internas */}
              <div style={card}>
                <label style={fieldLabel}>Notas internas</label>
                <textarea
                  value={quote.internalNotes}
                  onChange={e => setQuote(p => ({ ...p, internalNotes: e.target.value }))}
                  rows={2}
                  placeholder="Observaciones internas..."
                  style={{ ...fieldInput, resize: 'vertical', fontFamily: 'inherit' }}
                />
              </div>

            </div>
            {/* fin zona tabla */}

          </div>
          {/* fin grid principal */}

        </div>
  );
}
