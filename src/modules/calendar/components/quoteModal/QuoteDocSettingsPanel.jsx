import { AlertTriangle, Building2, Check, Info, Pencil, Plus, Search, X } from 'lucide-react';
import { calculateDueDate, fieldInput, fieldLabel, fieldSelect } from './quoteModalUtils';

export default function QuoteDocSettingsPanel({ applyCompanyManager, companySearchQuery, companySearchSubmitted, executeCompanySearch, filteredCompanies, formasPago, handleClearCompanySearch, handleCompanySearchKeyDown, handleCompanySelect, handleUnlinkCompany, institutionFieldRef, openCreateCompanyModal, openEditCompanyModal, quote, selectedQuoteCompany, setCompanySearchQuery, setQuickManagerDraft, setQuote, setShowCompanyResults, setShowDocPanel, setShowQuickManagerModal, showCompanyResults, showDocPanel }) {
  return (
    <>
        {showDocPanel && (
          <div style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            backdropFilter: 'blur(4px)',
            zIndex: 1000000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16
          }} onClick={() => setShowDocPanel(false)}>
            <div 
              style={{
                width: '1050px',
                maxWidth: '95vw',
                maxHeight: '90vh',
                background: '#ffffff',
                borderRadius: '16px',
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden'
              }}
              onClick={e => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '16px 24px',
                borderBottom: '1px solid #e2e8f0',
                background: '#f8fafc'
              }}>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Building2 size={18} strokeWidth={2} style={{ color: '#2563eb' }} />
                  <span>Datos de la Cotización / Empresa</span>
                </div>
                <button 
                  type="button" 
                  className="qp-close-btn" 
                  onClick={() => setShowDocPanel(false)}
                  style={{
                    border: 'none',
                    background: 'none',
                    cursor: 'pointer',
                    color: '#64748b',
                    padding: 4,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" width="16" height="16">
                    <path d="M4 4l10 10M14 4l-10 10" />
                  </svg>
                </button>
              </div>

              {/* Modal Body (Scrollable) */}
              <div style={{
                padding: '24px',
                overflowY: 'auto',
                flex: 1
              }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px 24px' }}>
                  {/* col 1 */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {/* ── Campo Institución con dropdown ── */}
                    <div ref={institutionFieldRef}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                        <label style={{ ...fieldLabel, marginBottom: 0 }}>Institución</label>
                        <div style={{ display: 'flex', gap: 4 }}>
                          {selectedQuoteCompany && (
                            <button
                              type="button"
                              onClick={() => openEditCompanyModal(selectedQuoteCompany)}
                              style={{ 
                                minHeight: 28, 
                                padding: '0 10px', 
                                fontSize: 11, 
                                fontWeight: 800, 
                                background: '#f1f5f9', 
                                color: '#334155', 
                                borderRadius: '6px', 
                                border: '1px solid #cbd5e1', 
                                boxShadow: '0 1px 2px rgba(0,0,0,0.05)', 
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                transition: 'all .12s'
                              }}
                              onMouseEnter={e => { e.currentTarget.style.background = '#f1f5f9'; e.currentTarget.style.borderColor = '#94a3b8'; }}
                              onMouseLeave={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                              title="Editar datos de la empresa en el catálogo"
                            >
                              <Pencil size={12} strokeWidth={2} />
                              <span>Editar</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openCreateCompanyModal()}
                            style={{ 
                              minHeight: 28, 
                              padding: '0 12px', 
                              fontSize: 11, 
                              fontWeight: 900, 
                              background: '#2563eb', 
                              color: '#ffffff', 
                              borderRadius: '6px', 
                              border: 'none', 
                              boxShadow: '0 2px 4px rgba(37,99,235,0.2)', 
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              transition: 'background .12s'
                            }}
                            onMouseEnter={e => e.currentTarget.style.background = '#1d4ed8'}
                            onMouseLeave={e => e.currentTarget.style.background = '#2563eb'}
                            title="Crear una nueva empresa única en el catálogo"
                          >
                            <Plus size={12} strokeWidth={2.2} />
                            <span>Nueva</span>
                          </button>
                        </div>
                      </div>
                      <div style={{ position: 'relative' }}>
                        <input
                          style={{ ...fieldInput, paddingRight: companySearchQuery ? 64 : 36 }}
                          value={companySearchQuery}
                          onChange={e => {
                            setCompanySearchQuery(e.target.value);
                            if (showCompanyResults) setShowCompanyResults(false);
                          }}
                          onKeyDown={handleCompanySearchKeyDown}
                          onBlur={() => setTimeout(() => setShowCompanyResults(false), 200)}
                          placeholder="Buscar institución (Presiona Enter)..."
                        />
                        <div style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center', gap: 4 }}>
                          {companySearchQuery && (
                            <button
                              type="button"
                              onMouseDown={e => e.preventDefault()}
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
                              <X size={14} strokeWidth={2.4} />
                            </button>
                          )}
                          <button
                            type="button"
                            onMouseDown={e => e.preventDefault()}
                            onClick={() => executeCompanySearch()}
                            style={{
                              background: '#2563eb',
                              border: 'none',
                              color: '#ffffff',
                              cursor: 'pointer',
                              padding: '5px 7px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              borderRadius: 5
                            }}
                            title="Buscar en catálogo (Enter)"
                          >
                            <Search size={13} strokeWidth={2.5} />
                          </button>
                        </div>
                        {showCompanyResults && companySearchSubmitted.trim() && (
                          <div className="qp-company-drop">
                            {filteredCompanies.map(c => (
                              <div
                                key={c.id}
                                onMouseDown={e => e.preventDefault()}
                                onClick={e => { e.stopPropagation(); handleCompanySelect(c); }}
                                style={{ cursor: 'pointer' }}
                              >
                                {c.name}
                              </div>
                            ))}
                            {filteredCompanies.length === 0 && (
                              <div style={{ padding: '10px 14px', fontSize: 12, color: '#64748b' }}>
                                No se encontraron empresas con "{companySearchSubmitted.trim()}"
                              </div>
                            )}
                            <div
                              onMouseDown={e => {
                                e.preventDefault();
                                openCreateCompanyModal();
                              }}
                              style={{ padding: '10px 14px', cursor: 'pointer', color: '#2563eb', fontWeight: 700, fontSize: 13, borderTop: filteredCompanies.length > 0 ? '1px solid #e2e8f0' : 'none', display: 'flex', alignItems: 'center', gap: 6 }}
                            >
                              <Plus size={13} strokeWidth={2.2} />
                              <span>Crear nueva empresa "{companySearchSubmitted.trim()}"</span>
                            </div>
                          </div>
                        )}
                      </div>
                      {selectedQuoteCompany ? (
                        <div style={{ marginTop: 4, fontSize: 11.5, color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 700 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <Check size={12} strokeWidth={2.5} />
                            <span>Vinculada a:</span>
                            <span style={{ color: '#0f172a' }}>{selectedQuoteCompany.name}</span>
                          </div>
                          <button
                            type="button"
                            onClick={handleUnlinkCompany}
                            style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontSize: 11, fontWeight: 700, textDecoration: 'underline', padding: 0 }}
                            title="Desvincular institución de esta cotización"
                          >
                            (Desvincular)
                          </button>
                        </div>
                      ) : quote.companyName ? (
                        <div style={{ marginTop: 4, fontSize: 11.5, color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 700 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <AlertTriangle size={12} strokeWidth={2.2} />
                            <span>Asignada:</span>
                            <span style={{ color: '#0f172a' }}>{quote.companyName}</span>
                            <button
                              type="button"
                              onClick={() => openCreateCompanyModal()}
                              style={{ background: 'none', border: 'none', color: '#2563eb', textDecoration: 'underline', cursor: 'pointer', fontSize: 11, padding: 0 }}
                            >
                              (Registrar en catálogo)
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={handleUnlinkCompany}
                            style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontSize: 11, fontWeight: 700, textDecoration: 'underline', padding: 0 }}
                            title="Desvincular institución de esta cotización"
                          >
                            (Desvincular)
                          </button>
                        </div>
                      ) : null}
                    </div>

                    {selectedQuoteCompany && Array.isArray(selectedQuoteCompany.managers) && selectedQuoteCompany.managers.length > 0 ? (
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                          <label style={{ ...fieldLabel, marginBottom: 0 }}>Encargado de la empresa</label>
                          <button
                            type="button"
                            onClick={() => {
                              setQuickManagerDraft({ name: '', phone: '', email: '', address: '' });
                              setShowQuickManagerModal(true);
                            }}
                            style={{
                              minHeight: 24, 
                              padding: '0 8px', 
                              fontSize: 11, 
                              fontWeight: 700, 
                              background: '#ecfdf5', 
                              color: '#059669', 
                              borderRadius: '6px', 
                              border: '1px solid #a7f3d0', 
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              transition: 'all .12s'
                            }}
                            onMouseEnter={e => { e.currentTarget.style.background = '#d1fae5'; }}
                            onMouseLeave={e => { e.currentTarget.style.background = '#ecfdf5'; }}
                            title="Agregar un nuevo contacto a esta empresa"
                          >
                            + Agregar encargado
                          </button>
                        </div>
                        <select
                          style={fieldSelect}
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
                            <option value="__current_custom__">
                              👤 {quote.contact} (Contacto asignado)
                            </option>
                          )}
                          {selectedQuoteCompany.managers.map(manager => (
                            <option key={manager.id || manager.name} value={manager.id || manager.name}>
                              {manager.name || 'Encargado'}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : selectedQuoteCompany ? (
                      <div style={{
                        background: '#fffbeb',
                        border: '1px solid #fde68a',
                        borderRadius: 8,
                        padding: '10px 12px',
                        fontSize: 12,
                        color: '#92400e',
                        lineHeight: 1.5,
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 8
                      }}>
                        <Info size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: 1 }} />
                        <div style={{ flex: 1 }}>
                          Esta empresa no tiene encargados registrados. Escribe el nombre del encargado directamente en el campo <strong>Contacto</strong> debajo.
                          <button
                            type="button"
                            onClick={() => {
                              setQuickManagerDraft({ name: quote.contact || quote.managerName || '', phone: quote.phone || '', email: quote.email || '', address: quote.address || '' });
                              setShowQuickManagerModal(true);
                            }}
                            style={{
                              marginTop: 6,
                              background: '#ffffff',
                              border: '1px solid #d97706',
                              color: '#92400e',
                              fontSize: 11.5,
                              fontWeight: 700,
                              padding: '4px 10px',
                              borderRadius: 6,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4
                            }}
                          >
                            <Plus size={12} strokeWidth={2.2} />
                            <span>Agregar encargado a {selectedQuoteCompany.name}</span>
                          </button>
                        </div>
                      </div>
                    ) : null}

                    {[
                      { label: 'Contacto (Encargado de la empresa)', key: 'contact', type: 'text' },
                      { label: 'Email', key: 'email', type: 'email' },
                      { label: 'Teléfono', key: 'phone', type: 'text' },
                      { label: 'NIT', key: 'nit', type: 'text' },
                      { label: 'Facturar a', key: 'billTo', type: 'text' },
                      { label: 'Dirección', key: 'address', type: 'text' },
                    ].map(f => (
                      <div key={f.key}>
                        <label style={fieldLabel}>{f.label}</label>
                        <input 
                          style={fieldInput} 
                          type={f.type} 
                          value={quote[f.key] || ''} 
                          onChange={e => {
                            let val = e.target.value;
                            if (f.key === 'phone') {
                              val = val.replace(/\D/g, '');
                            }
                            setQuote(p => {
                              const next = { ...p, [f.key]: val };
                              // Sincronizar siempre managerName si se edita el contacto
                              if (f.key === 'contact') {
                                next.managerName = val;
                              }
                              return next;
                            });
                          }} 
                        />
                      </div>
                    ))}
                  </div>

                  {/* col 2 */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {/* Tipo de evento - Solo lectura */}
                    <div>
                      <label style={fieldLabel}>Tipo de evento</label>
                      <input 
                        style={{ ...fieldInput, background: '#f1f5f9', cursor: 'not-allowed' }} 
                        type="text" 
                        value={quote.eventType || ''} 
                        readOnly
                      />
                    </div>
                    
                    {/* Salón / Venue */}
                    <div>
                      <label style={fieldLabel}>Salón / Venue</label>
                      <input 
                        style={fieldInput} 
                        type="text" 
                        value={quote.venue || ''} 
                        onChange={e => setQuote(p => ({ ...p, venue: e.target.value }))}
                      />
                    </div>
                    
                    {/* Horario */}
                    <div>
                      <label style={fieldLabel}>Horario</label>
                      <input 
                        style={fieldInput} 
                        type="text" 
                        value={quote.schedule || ''} 
                        onChange={e => setQuote(p => ({ ...p, schedule: e.target.value }))}
                      />
                    </div>
                    
                    {/* Código - Solo lectura */}
                    <div>
                      <label style={fieldLabel}>Código</label>
                      <input 
                        style={{ ...fieldInput, background: '#f1f5f9', cursor: 'not-allowed' }} 
                        type="text" 
                        value={quote.code || ''} 
                        readOnly
                      />
                    </div>
                    
                    {/* Número de Folio */}
                    <div>
                      <label style={fieldLabel}>No. Folio</label>
                      <input 
                        style={fieldInput} 
                        type="text" 
                        value={quote.folio || ''} 
                        onChange={e => setQuote(p => ({ ...p, folio: e.target.value }))}
                        placeholder="Ej: FOL-001"
                      />
                    </div>
                    
                    {/* Fecha documento */}
                    <div>
                      <label style={fieldLabel}>Fecha documento</label>
                      <input 
                        style={fieldInput} 
                        type="date" 
                        value={quote.docDate || ''} 
                        onChange={e => setQuote(p => ({ ...p, docDate: e.target.value }))}
                      />
                    </div>
                    
                    {/* No. personas */}
                    <div>
                      <label style={fieldLabel}>No. personas</label>
                      <input 
                        style={fieldInput} 
                        type="number" 
                        value={quote.people || ''} 
                        onChange={e => {
                          const val = e.target.value.replace(/\D/g, '');
                          setQuote(p => ({ ...p, people: val }));
                        }}
                      />
                    </div>
                    
                    {/* Fecha evento */}
                    <div>
                      <label style={fieldLabel}>Fecha evento</label>
                      <input
                        style={fieldInput}
                        type="date"
                        value={quote.eventDate || ''}
                        onChange={e => {
                          const val = e.target.value;
                          setQuote(p => {
                            const norm = (s) => String(s || '').slice(0, 10);
                            const oldStart = norm(p.eventDate);
                            const newStart = norm(val);
                            const next = { ...p, eventDate: val };
                            if (val && (p.companyId || p.companyName)) {
                              next.dueDate = calculateDueDate(val);
                            }
                            // Mover los servicios junto con la fecha del evento:
                            // solo se desplazan los ítems cuya fecha estaba dentro
                            // del rango ANTERIOR del evento (los que "siguen" al
                            // evento). Los ítems que ya tenían su propia fecha no
                            // se tocan, y NUNCA se eliminan ítems al cambiar la
                            // fecha — el carrito debe conservarse tal cual.
                            if (Array.isArray(next.items)) {
                              const oldEnd = norm(p.endDate || p.eventDate) || oldStart;
                              const safeOldEnd = oldEnd && oldEnd < oldStart ? oldStart : oldEnd;
                              let dayDiff = 0;
                              if (oldStart && newStart) {
                                const diffMs = Date.parse(newStart) - Date.parse(oldStart);
                                if (!Number.isNaN(diffMs)) dayDiff = Math.round(diffMs / 86_400_000);
                              }
                              if (dayDiff !== 0) {
                                next.items = next.items.map(it => {
                                  const sd = norm(it?.serviceDate || it?.date || it?.eventDate);
                                  if (sd.length !== 10) return it;
                                  if (oldStart && sd < oldStart) return it;
                                  if (safeOldEnd && sd > safeOldEnd) return it;
                                  const shifted = new Date(Date.parse(sd) + dayDiff * 86_400_000);
                                  if (Number.isNaN(shifted.getTime())) return it;
                                  return { ...it, serviceDate: shifted.toISOString().slice(0, 10) };
                                });
                              }
                            }
                            return next;
                          });
                        }}
                      />
                    </div>
                    {/* Fecha fin */}
                    <div>
                      <label style={fieldLabel}>Fecha fin</label>
                      <input
                        style={fieldInput}
                        type="date"
                        value={quote.endDate || ''}
                        onChange={e => {
                          const val = e.target.value;
                          setQuote(p => {
                            const norm = (s) => String(s || '').slice(0, 10);
                            const oldEnd = norm(p.endDate || p.eventDate);
                            const rawNewEnd = norm(val || p.eventDate);
                            const next = { ...p, endDate: val };
                            // Al extender la fecha fin, también desplazamos los
                            // items que estuvieran justo en el viejo fin para
                            // que acompañen la nueva extensión. NO se elimina
                            // ningún ítem al cambiar la fecha.
                            if (Array.isArray(next.items)) {
                              let dayDiff = 0;
                              if (oldEnd && rawNewEnd) {
                                const diffMs = Date.parse(rawNewEnd) - Date.parse(oldEnd);
                                if (!Number.isNaN(diffMs)) dayDiff = Math.round(diffMs / 86_400_000);
                              }
                              if (dayDiff !== 0) {
                                next.items = next.items.map(it => {
                                  const sd = norm(it?.serviceDate || it?.date || it?.eventDate);
                                  if (sd.length !== 10) return it;
                                  if (sd !== oldEnd) return it;
                                  const shifted = new Date(Date.parse(sd) + dayDiff * 86_400_000);
                                  if (Number.isNaN(shifted.getTime())) return it;
                                  return { ...it, serviceDate: shifted.toISOString().slice(0, 10) };
                                });
                              }
                            }
                            return next;
                          });
                        }}
                      />
                    </div>
                    
                    {/* Fecha límite pago */}
                    <div>
                      <label style={fieldLabel}>Fecha límite pago</label>
                      <input 
                        style={fieldInput} 
                        type="date" 
                        value={quote.dueDate || ''} 
                        onChange={e => setQuote(p => ({ ...p, dueDate: e.target.value }))}
                      />
                    </div>
                    
                    {/* Forma de pago - Selección múltiple */}
                    <div>
                      <label style={fieldLabel}>Forma de pago</label>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
                        {(quote.paymentTypes || []).map((type, idx) => (
                          <span 
                            key={idx}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '4px 10px',
                              background: '#e0f2fe',
                              color: '#0369a1',
                              borderRadius: '6px',
                              fontSize: '12px',
                              fontWeight: 600,
                            }}
                          >
                            {type}
                            <button
                              type="button"
                              onClick={() => {
                                const newTypes = (quote.paymentTypes || []).filter((_, i) => i !== idx);
                                setQuote(p => ({ ...p, paymentTypes: newTypes, paymentType: newTypes.join(', ') }));
                              }}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: '#0369a1',
                                cursor: 'pointer',
                                padding: '0',
                                fontSize: '14px',
                                lineHeight: 1,
                                fontWeight: 700,
                              }}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                      <select 
                        style={fieldInput}
                        value=""
                        onChange={e => {
                          if (e.target.value) {
                            const newType = e.target.value;
                            const currentTypes = quote.paymentTypes || [];
                            if (!currentTypes.includes(newType)) {
                              const newTypes = [...currentTypes, newType];
                              setQuote(p => ({ ...p, paymentTypes: newTypes, paymentType: newTypes.join(', ') }));
                            }
                            e.target.value = '';
                          }
                        }}
                      >
                        <option value="">Seleccionar forma de pago...</option>
                        {formasPago.map(fp => (
                          <option key={fp.id} value={fp.nombre}>{fp.nombre}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div style={{
                display: 'flex',
                justifyContent: 'flex-end',
                padding: '16px 24px',
                borderTop: '1px solid #e2e8f0',
                background: '#f8fafc'
              }}>
                <button 
                  type="button" 
                  className="qp-btn-primary" 
                  onClick={() => setShowDocPanel(false)}
                  style={{ minHeight: 38, padding: '0 20px', borderRadius: 8, fontWeight: 700 }}
                >
                  Aceptar
                </button>
              </div>
            </div>
          </div>
        )}
    </>
  );
}
