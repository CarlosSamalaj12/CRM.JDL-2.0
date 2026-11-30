import { AlertTriangle, Building2, Check, CheckCircle2, Copy, FileDown, Pencil, Plus, RotateCcw, Save, ShoppingCart, UploadCloud, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { fieldInput, fieldLabel, fieldSelect, moneyGT } from './quoteModalUtils';
import { QuoteAdvancesContent, QuotePreviewVoucherModal } from './QuoteAdvancesPanel';

export default function QuoteSubModals({ abonosTotal, advanceEditingId, advanceEvidenceFile, advanceEvidenceInputKey, advanceLogRows, advanceRows, catalogServices, companies, companyDraft, companyDraftActive, companyDraftId, companyManagersDraft, copyQuoteJsonBackup, creatingCompany, crmUsers, downloadQuoteJsonBackup, editingManagerId, event, eventData, formasPago, handleAddOrUpdateManagerDraft, handleApplyJsonBackup, handleCreateCompany, handleDeleteAdvanceEntry, handleEditManagerDraft, handleEditServiceDraft, handleExportStatementPdf, handleJsonFileChange, handleRemoveManagerDraft, handleSaveAdvanceEntry, handleSaveQuickManager, handleSaveServiceDraft, handleStartEditAdvance, handleToggleServiceActive, isMobileView, managerDraft, newAdvance, onClose, parsedJsonBackup, previewVoucher, quickManagerDraft, quote, registeredServiceSearch, resetAdvanceForm, resetCreateCompanyModal, resetServiceDraft, restoreFileInputRef, restoreJsonText, saldoAFavor, saldoPendiente, savingQuickManager, selectedQuoteCompany, serviceCategories, serviceDraft, serviceModalTab, serviceSubcategories, setAdvanceEvidenceFile, setAdvanceEvidenceInputKey, setCompanyDraft, setCompanyDraftActive, setManagerDraft, setNewAdvance, setPreviewVoucher, setQuickManagerDraft, setRegisteredServiceSearch, setRestoreJsonText, setServiceDraft, setServiceModalTab, setShowAdvanceForm, setShowAdvancesModal, setShowCreateServiceModal, setShowJsonBackupModal, setShowQuickManagerModal, setShowTraceabilityLogs, showAdvanceForm, showAdvancesModal, showCreateCompanyModal, showCreateServiceModal, showJsonBackupModal, showQuickManagerModal, showTraceabilityLogs }) {
  return (
    <>
      {/* ── Modal: Nueva / Editar empresa ── */}
      {showCreateCompanyModal && (
        isMobileView ? (
          <div className="quote-mobile-modal-overlay">
            <header className="quote-mobile-modal-header">
              <div className="quote-mobile-modal-title-block">
                <span className="quote-mobile-brand-tag">Catálogo de Empresas</span>
                <h2 className="quote-mobile-modal-title">
                  <Building2 size={18} strokeWidth={2.2} style={{ color: '#0f4c81' }} />
                  <span>{companyDraftId ? 'Editar Empresa' : 'Nueva Empresa'}</span>
                </h2>
                <span className="quote-mobile-modal-subtitle">
                  {companyDraftId
                    ? `Editando: ${companies.find(c => String(c.id) === String(companyDraftId))?.name || ''}`
                    : 'Registra una nueva empresa para usarla en cotizaciones'}
                </span>
              </div>
              <button
                type="button"
                className="qp-close-btn"
                onClick={resetCreateCompanyModal}
                style={{ width: 36, height: 36, minHeight: 36, maxHeight: 36, minWidth: 36, maxWidth: 36, padding: 0, borderRadius: 8, background: '#ffffff', border: '1px solid #cbd5e1', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={18} strokeWidth={2.4} />
              </button>
            </header>

            <div className="quote-mobile-modal-body">
              {/* Tarjeta 1: Datos Generales */}
              <div className="quote-mobile-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 8, borderBottom: '1px solid #f1f5f9' }}>
                  <span style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>Datos de la Organización</span>
                  <label className="quote-mobile-switch">
                    <span className={`quote-mobile-switch-label ${companyDraftActive ? 'is-active' : ''}`}>
                      {companyDraftActive ? 'Empresa activa' : 'Inactiva'}
                    </span>
                    <div className={`quote-mobile-switch-track ${companyDraftActive ? 'is-active' : ''}`}>
                      <input
                        type="checkbox"
                        checked={companyDraftActive}
                        onChange={e => setCompanyDraftActive(e.target.checked)}
                      />
                      <div className="quote-mobile-switch-thumb" />
                    </div>
                  </label>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Nombre de la Organización *</span>
                  <input
                    type="text"
                    className="quote-mobile-search-input"
                    style={{ height: 42, minHeight: 42 }}
                    value={companyDraft.name}
                    onChange={e => setCompanyDraft(p => ({ ...p, name: e.target.value }))}
                    placeholder="Ej: Eventos del Lago, S.A."
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Encargado Principal</span>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 42, minHeight: 42 }}
                      value={companyDraft.owner}
                      onChange={e => setCompanyDraft(p => ({ ...p, owner: e.target.value }))}
                      placeholder="Nombre completo"
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Tipo de Evento</span>
                    <select
                      className="quote-mobile-pill-select"
                      style={{ width: '100%', height: 42, minHeight: 42, fontSize: 12.5 }}
                      value={companyDraft.eventType}
                      onChange={e => setCompanyDraft(p => ({ ...p, eventType: e.target.value }))}
                    >
                      <option value="Social">Social</option>
                      <option value="Corporativo">Corporativo</option>
                      <option value="Individual">Individual</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Tarjeta 2: Facturación & Contacto */}
              <div className="quote-mobile-card">
                <div className="quote-mobile-card-header">
                  <div>
                    <div className="quote-mobile-card-eyebrow">Datos Fiscales</div>
                    <h3 className="quote-mobile-card-title">Facturación y Contacto</h3>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Facturar A (Razón Social)</span>
                  <input
                    type="text"
                    className="quote-mobile-search-input"
                    style={{ height: 40, minHeight: 40 }}
                    value={companyDraft.businessName}
                    onChange={e => setCompanyDraft(p => ({ ...p, businessName: e.target.value }))}
                    placeholder="Nombre para facturación"
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>NIT</span>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 40, minHeight: 40 }}
                      value={companyDraft.nit}
                      onChange={e => setCompanyDraft(p => ({ ...p, nit: e.target.value }))}
                      placeholder="NIT"
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Teléfono</span>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 40, minHeight: 40 }}
                      value={companyDraft.phone}
                      onChange={e => setCompanyDraft(p => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))}
                      placeholder="Teléfono"
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Correo</span>
                    <input
                      type="email"
                      className="quote-mobile-search-input"
                      style={{ height: 40, minHeight: 40 }}
                      value={companyDraft.email}
                      onChange={e => setCompanyDraft(p => ({ ...p, email: e.target.value }))}
                      placeholder="correo@empresa.com"
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Dirección</span>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 40, minHeight: 40 }}
                      value={companyDraft.address}
                      onChange={e => setCompanyDraft(p => ({ ...p, address: e.target.value }))}
                      placeholder="Dirección sede"
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Observación</span>
                  <textarea
                    className="quote-mobile-search-input"
                    style={{ height: 50, minHeight: 50, padding: '8px 12px' }}
                    value={companyDraft.notes}
                    onChange={e => setCompanyDraft(p => ({ ...p, notes: e.target.value }))}
                    placeholder="Notas sobre la empresa..."
                  />
                </div>
              </div>

              {/* Tarjeta 3: Encargados Adicionales */}
              <div className="quote-mobile-card">
                <div className="quote-mobile-card-header">
                  <div>
                    <div className="quote-mobile-card-eyebrow">Contactos</div>
                    <h3 className="quote-mobile-card-title">Encargados de la Empresa</h3>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '8px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                  <input
                    type="text"
                    className="quote-mobile-search-input"
                    style={{ height: 38, minHeight: 38 }}
                    value={managerDraft.name}
                    onChange={e => setManagerDraft(p => ({ ...p, name: e.target.value }))}
                    placeholder="Nombre del nuevo encargado *"
                  />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 38, minHeight: 38 }}
                      value={managerDraft.phone}
                      onChange={e => setManagerDraft(p => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))}
                      placeholder="Teléfono"
                    />
                    <input
                      type="email"
                      className="quote-mobile-search-input"
                      style={{ height: 38, minHeight: 38 }}
                      value={managerDraft.email}
                      onChange={e => setManagerDraft(p => ({ ...p, email: e.target.value }))}
                      placeholder="Correo"
                    />
                  </div>
                  <button
                    type="button"
                    className="quote-mobile-header-pill-btn"
                    style={{ height: 36, minHeight: 36, background: '#e8f1fb', color: '#0f4c81', borderColor: '#c7d8ea', justifyContent: 'center' }}
                    onClick={handleAddOrUpdateManagerDraft}
                  >
                    {editingManagerId ? '✓ Actualizar Encargado' : '+ Agregar Encargado'}
                  </button>
                </div>

                {/* Lista de Encargados Registrados */}
                {companyManagersDraft.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                    {companyManagersDraft.map(manager => (
                      <div key={manager.id || manager.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 10px', background: '#ffffff', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                        <div>
                          <div style={{ fontSize: 12.5, fontWeight: 800, color: '#0f172a' }}>{manager.name}</div>
                          <div style={{ fontSize: 11, color: '#64748b' }}>{manager.phone || '-'} • {manager.email || '-'}</div>
                        </div>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button
                            type="button"
                            className="quote-mobile-header-pill-btn"
                            style={{ height: 28, minHeight: 28, padding: '0 8px' }}
                            onClick={() => handleEditManagerDraft(manager)}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className="quote-mobile-header-pill-btn"
                            style={{ height: 28, minHeight: 28, padding: '0 8px', color: '#dc2626', borderColor: '#fecaca', background: '#fff1f2' }}
                            onClick={() => handleRemoveManagerDraft(manager.id)}
                          >
                            Quitar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <footer className="quote-mobile-modal-footer">
              <button
                type="button"
                className="quote-mobile-sub-pill-btn"
                style={{ flex: 1 }}
                onClick={resetCreateCompanyModal}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="quote-mobile-btn-save-cta"
                style={{ flex: 1 }}
                disabled={creatingCompany || !companyDraft.name.trim()}
                onClick={handleCreateCompany}
              >
                <Save size={16} strokeWidth={2.4} />
                <span>{creatingCompany ? 'Guardando...' : 'Guardar Empresa'}</span>
              </button>
            </footer>
          </div>
        ) : (
        <div id="companyCreateBackdrop" onClick={e => e.preventDefault()} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 1000000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, overflow: 'auto' }}>
          <div onClick={e => e.stopPropagation()} style={{ background: '#f6f9fd', borderRadius: 16, border: '1px solid #bcd0e8', boxShadow: '0 24px 60px rgba(15,23,42,.28)', width: 'min(1180px, 98vw)', maxHeight: '92vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <div style={{ padding: '14px 20px', borderBottom: '1px solid #cbdced', background: '#ffffff', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 34, height: 34, borderRadius: 8, background: companyDraftId ? '#f1f5f9' : '#eff6ff', color: companyDraftId ? '#475569' : '#2563eb' }}>
                    {companyDraftId ? <Pencil size={17} strokeWidth={2} /> : <Plus size={18} strokeWidth={2.2} />}
                  </span>
                  <div>
                    <div style={{ fontSize: 20, fontWeight: 900, color: '#0f172a' }}>{companyDraftId ? 'Editar empresa' : 'Nueva empresa'}</div>
                    <div style={{ fontSize: 12, color: '#475569', marginTop: 3 }}>
                      {companyDraftId
                        ? `Editando: ${companies.find(c => String(c.id) === String(companyDraftId))?.name || ''}`
                        : 'Registra una nueva empresa para usarla en la cotización'}
                    </div>
                  </div>
                </div>
                <button className="qp-close-btn" type="button" onClick={resetCreateCompanyModal} aria-label="Cerrar">
                  <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" width="16" height="16">
                    <path d="M4 4l10 10M14 4l-10 10" />
                  </svg>
                </button>
              </div>

              <div style={{ padding: 18, overflow: 'auto' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(280px, 1fr))', gap: '10px 24px' }}>
                  {companyDraftId && (
                    <label style={{ ...fieldLabel, gridColumn: '1 / -1', fontSize: 12, color: '#64748b', fontStyle: 'italic' }}>
                      Editando: {companies.find(c => String(c.id) === String(companyDraftId))?.name || ''} — los cambios se guardarán sobre esta empresa.
                    </label>
                  )}
                <div style={fieldLabel}>Estado
                  <label className="qp-switch-inline" style={{ color: '#334155', fontSize: 12, fontWeight: 800, textTransform: 'none', letterSpacing: 0 }}>
                    <input type="checkbox" checked={companyDraftActive} onChange={e => setCompanyDraftActive(e.target.checked)} />
                    <span>Empresa activa</span>
                  </label>
                </div>
                <label style={fieldLabel}>Nombre de la Organizacion<input style={fieldInput} value={companyDraft.name} onChange={e => setCompanyDraft(p => ({ ...p, name: e.target.value }))} placeholder="Ej: Eventos del Lago" /></label>
                <label style={fieldLabel}>Encargado de la Organizacion<input style={fieldInput} value={companyDraft.owner} onChange={e => setCompanyDraft(p => ({ ...p, owner: e.target.value }))} placeholder="Nombre del encargado principal" /></label>
                <label style={fieldLabel}>Correo<input style={fieldInput} type="email" value={companyDraft.email} onChange={e => setCompanyDraft(p => ({ ...p, email: e.target.value }))} placeholder="correo@empresa.com" /></label>
                <label style={fieldLabel}>NIT<input style={fieldInput} value={companyDraft.nit} onChange={e => setCompanyDraft(p => ({ ...p, nit: e.target.value }))} placeholder="NIT" /></label>
                <label style={fieldLabel}>Facturar A<input style={fieldInput} value={companyDraft.businessName} onChange={e => setCompanyDraft(p => ({ ...p, businessName: e.target.value }))} placeholder="Nombre para facturacion" /></label>
                <label style={fieldLabel}>Tipo Evento
                  <select style={fieldSelect} value={companyDraft.eventType} onChange={e => setCompanyDraft(p => ({ ...p, eventType: e.target.value }))}>
                    <option value="">Selecciona tipo</option>
                    <option value="Social">Social</option>
                    <option value="Corporativo">Corporativo</option>
                    <option value="Individual">Individual</option>
                  </select>
                </label>
                <label style={fieldLabel}>Direccion<input style={fieldInput} value={companyDraft.address} onChange={e => setCompanyDraft(p => ({ ...p, address: e.target.value }))} placeholder="Direccion" /></label>
                <label style={fieldLabel}>Telefono<input style={fieldInput} value={companyDraft.phone} onChange={e => setCompanyDraft(p => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))} placeholder="Telefono" /></label>
                <label style={{ ...fieldLabel, gridColumn: '1 / -1' }}>Observacion<textarea style={{ ...fieldInput, height: 58, paddingTop: 10, resize: 'vertical' }} value={companyDraft.notes} onChange={e => setCompanyDraft(p => ({ ...p, notes: e.target.value }))} placeholder="Alguna observacion" /></label>
              </div>

              <div style={{ marginTop: 12 }}>
                <label style={fieldLabel}>Record de la empresa</label>
                <div className="quoteTableWrap" style={{ maxHeight: 90 }}>
                  <table className="quoteTable">
                    <thead><tr><th>Codigo</th><th>Versiones</th><th>Fecha</th><th>Evento</th><th>Estado</th><th>Total</th></tr></thead>
                    <tbody><tr><td colSpan={6}>Sin movimientos registrados para esta empresa.</td></tr></tbody>
                  </table>
                </div>
              </div>

              <div style={{ marginTop: 12 }}>
                <label style={fieldLabel}>Encargados de la empresa</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(220px, 1fr))', gap: 8 }}>
                  <input style={fieldInput} value={managerDraft.name} onChange={e => setManagerDraft(p => ({ ...p, name: e.target.value }))} placeholder="Nombre del encargado" />
                  <input style={fieldInput} value={managerDraft.phone} onChange={e => setManagerDraft(p => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))} placeholder="Telefono" />
                  <input style={fieldInput} type="email" value={managerDraft.email} onChange={e => setManagerDraft(p => ({ ...p, email: e.target.value }))} placeholder="Correo" />
                  <input style={fieldInput} value={managerDraft.address} onChange={e => setManagerDraft(p => ({ ...p, address: e.target.value }))} placeholder="Direccion (opcional)" />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                  <button className="qp-btn" type="button" onClick={handleAddOrUpdateManagerDraft}>{editingManagerId ? 'Actualizar encargado' : '+ Encargado'}</button>
                </div>
                <div className="quoteTableWrap" style={{ marginTop: 8, maxHeight: 180 }}>
                  <table className="quoteTable">
                    <thead><tr><th>Nombre</th><th>Telefono</th><th>Correo</th><th>Direccion</th><th></th></tr></thead>
                    <tbody>
                      {!companyManagersDraft.length && <tr><td colSpan={5}>Sin encargados agregados.</td></tr>}
                      {companyManagersDraft.map(manager => (
                        <tr key={manager.id || manager.name}>
                          <td>{manager.name}</td>
                          <td>{manager.phone}</td>
                          <td>{manager.email}</td>
                          <td>{manager.address}</td>
                          <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                            <button className="qp-btn" type="button" style={{ minHeight: 28, padding: '0 8px', marginRight: 4 }} onClick={() => handleEditManagerDraft(manager)}>Editar</button>
                            <button className="qp-btn" type="button" style={{ minHeight: 28, padding: '0 8px', color: '#b91c1c', borderColor: '#fecaca', background: '#fff1f2' }} onClick={() => handleRemoveManagerDraft(manager.id)}>Quitar</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div style={{ padding: '14px 18px', borderTop: '1px solid #cbdced', background: '#f8fbff', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <button className="qp-btn" type="button" disabled={!companyDraftId} onClick={() => setCompanyDraftActive(prev => !prev)}>{companyDraftActive ? 'Inhabilitar' : 'Reactivar'}</button>
              <button className="qp-btn-primary" type="button" disabled={creatingCompany} onClick={handleCreateCompany}>{creatingCompany ? 'Guardando...' : 'Guardar empresa'}</button>
            </div>
          </div>
        </div>
        )
      )}


      {/* ── Modal Rápido: + Agregar Encargado a Empresa Existente ── */}
      {showQuickManagerModal && selectedQuoteCompany && (
        <div id="quickManagerBackdrop" onClick={e => e.preventDefault()} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 1000001, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div onClick={e => e.stopPropagation()} style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #cbd5e1', boxShadow: '0 20px 50px rgba(0,0,0,0.3)', width: 'min(500px, 96vw)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>+ Agregar Encargado</h3>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>Empresa: <strong style={{ color: '#0f172a' }}>{selectedQuoteCompany.name}</strong></p>
              </div>
              <button className="qp-close-btn" type="button" onClick={() => setShowQuickManagerModal(false)} aria-label="Cerrar">✕</button>
            </div>
            <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={fieldLabel}>Nombre completo del encargado / contacto *</label>
                <input
                  style={fieldInput}
                  value={quickManagerDraft.name}
                  onChange={e => setQuickManagerDraft(p => ({ ...p, name: e.target.value }))}
                  placeholder="Ej: Lic. Carlos Hernández"
                  autoFocus
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={fieldLabel}>Teléfono</label>
                  <input
                    style={fieldInput}
                    value={quickManagerDraft.phone}
                    onChange={e => setQuickManagerDraft(p => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))}
                    placeholder="Número directo"
                  />
                </div>
                <div>
                  <label style={fieldLabel}>Correo electrónico</label>
                  <input
                    style={fieldInput}
                    type="email"
                    value={quickManagerDraft.email}
                    onChange={e => setQuickManagerDraft(p => ({ ...p, email: e.target.value }))}
                    placeholder="correo@ejemplo.com"
                  />
                </div>
              </div>
              <div>
                <label style={fieldLabel}>Dirección / Departamento (opcional)</label>
                <input
                  style={fieldInput}
                  value={quickManagerDraft.address}
                  onChange={e => setQuickManagerDraft(p => ({ ...p, address: e.target.value }))}
                  placeholder="Ciudad o sede"
                />
              </div>
            </div>
            <div style={{ padding: '12px 20px', borderTop: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button className="qp-btn" type="button" onClick={() => setShowQuickManagerModal(false)}>Cancelar</button>
              <button
                className="qp-btn-primary"
                type="button"
                disabled={savingQuickManager || !quickManagerDraft.name.trim()}
                onClick={handleSaveQuickManager}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                {savingQuickManager ? 'Guardando...' : (
                  <>
                    <Check size={14} strokeWidth={2.5} />
                    <span>Guardar y asignar</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Crear servicio */}
      {showCreateServiceModal && (
        isMobileView ? (
          <div className="quote-mobile-modal-overlay">
            <header className="quote-mobile-modal-header">
              <div className="quote-mobile-modal-title-block">
                <span className="quote-mobile-brand-tag">Catálogo de Servicios</span>
                <h2 className="quote-mobile-modal-title">
                  <Plus size={18} strokeWidth={2.2} style={{ color: '#0f4c81' }} />
                  <span>{serviceDraft.id ? 'Editar Servicio' : 'Nuevo Servicio'}</span>
                </h2>
                <span className="quote-mobile-modal-subtitle">
                  {serviceDraft.id ? `Editando: ${serviceDraft.name}` : 'Se agregará al catálogo de cotización'}
                </span>
              </div>
              <button
                type="button"
                className="qp-close-btn"
                onClick={() => { setShowCreateServiceModal(false); resetServiceDraft(); }}
                style={{ width: 36, height: 36, minHeight: 36, maxHeight: 36, minWidth: 36, maxWidth: 36, padding: 0, borderRadius: 8, background: '#ffffff', border: '1px solid #cbd5e1', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={18} strokeWidth={2.4} />
              </button>
            </header>

            {/* Pestañas Segmentadas: Formulario vs Servicios Registrados */}
            <div style={{ padding: '10px 14px 0 14px', background: '#ffffff', borderBottom: '1px solid #e2e8f0' }}>
              <div className="quote-mobile-subtabs">
                <button
                  type="button"
                  className={`quote-mobile-subtab-btn ${serviceModalTab === 'nuevo' ? 'is-active' : ''}`}
                  onClick={() => setServiceModalTab('nuevo')}
                >
                  <Plus size={13} strokeWidth={2.4} />
                  <span>{serviceDraft.id ? 'Editar Servicio' : 'Nuevo Servicio'}</span>
                </button>
                <button
                  type="button"
                  className={`quote-mobile-subtab-btn ${serviceModalTab === 'registrados' ? 'is-active' : ''}`}
                  onClick={() => setServiceModalTab('registrados')}
                >
                  <ShoppingCart size={13} strokeWidth={2.2} />
                  <span>Registrados ({catalogServices.length})</span>
                </button>
              </div>
            </div>

            <div className="quote-mobile-modal-body">
              {serviceModalTab === 'nuevo' ? (
                <div className="quote-mobile-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 8, borderBottom: '1px solid #f1f5f9' }}>
                    <span style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>Parámetros del Servicio</span>
                    <label className="quote-mobile-switch">
                      <span className={`quote-mobile-switch-label ${serviceDraft.active ? 'is-active' : ''}`}>
                        {serviceDraft.active ? 'Activo' : 'Inactivo'}
                      </span>
                      <div className={`quote-mobile-switch-track ${serviceDraft.active ? 'is-active' : ''}`}>
                        <input
                          type="checkbox"
                          checked={serviceDraft.active}
                          onChange={e => setServiceDraft(p => ({ ...p, active: e.target.checked }))}
                        />
                        <div className="quote-mobile-switch-thumb" />
                      </div>
                    </label>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Nombre del Servicio *</span>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 42, minHeight: 42 }}
                      value={serviceDraft.name}
                      onChange={e => setServiceDraft(p => ({ ...p, name: e.target.value }))}
                      placeholder="Ej: Banquete 3 Tiempos Gourmet"
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Precio Base ({quote.currency === 'USD' ? '$' : 'Q'}) *</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="quote-mobile-search-input"
                        style={{ height: 42, minHeight: 42 }}
                        value={serviceDraft.price}
                        onChange={e => setServiceDraft(p => ({ ...p, price: e.target.value }))}
                        placeholder="Ej: 150.00"
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Modo Cantidad</span>
                      <select
                        className="quote-mobile-pill-select"
                        style={{ width: '100%', height: 42, minHeight: 42, fontSize: 12.5 }}
                        value={serviceDraft.quantityMode}
                        onChange={e => setServiceDraft(p => ({ ...p, quantityMode: e.target.value }))}
                      >
                        <option value="MANUAL">MANUAL (Editable)</option>
                        <option value="PAX">PAX (Por comensales)</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Categoría</span>
                    <input
                      list="quoteServiceCategories"
                      className="quote-mobile-search-input"
                      style={{ height: 40, minHeight: 40 }}
                      value={serviceDraft.category}
                      onChange={e => setServiceDraft(p => ({ ...p, category: e.target.value, subcategory: '' }))}
                      placeholder="Ej: Alimentos & Bebidas"
                    />
                    <datalist id="quoteServiceCategories">
                      {serviceCategories.map(category => <option key={category} value={category} />)}
                    </datalist>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Subcategoría</span>
                    <input
                      list="quoteServiceSubcategories"
                      className="quote-mobile-search-input"
                      style={{ height: 40, minHeight: 40 }}
                      value={serviceDraft.subcategory}
                      onChange={e => setServiceDraft(p => ({ ...p, subcategory: e.target.value }))}
                      placeholder="Seleccione o escriba subcategoría"
                    />
                    <datalist id="quoteServiceSubcategories">
                      {serviceSubcategories.map(subcategory => <option key={subcategory} value={subcategory} />)}
                    </datalist>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Descripción</span>
                    <textarea
                      className="quote-mobile-search-input"
                      style={{ height: 60, minHeight: 60, padding: '8px 12px' }}
                      value={serviceDraft.description}
                      onChange={e => setServiceDraft(p => ({ ...p, description: e.target.value }))}
                      placeholder="Detalle o especificación técnica del servicio..."
                    />
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {/* Buscador de Servicios Registrados */}
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 42, minHeight: 42, paddingLeft: 12 }}
                      value={registeredServiceSearch}
                      onChange={e => setRegisteredServiceSearch(e.target.value)}
                      placeholder="Buscar entre servicios registrados..."
                    />
                  </div>

                  {/* Listado de Tarjetas */}
                  {catalogServices
                    .filter(s => {
                      if (!registeredServiceSearch.trim()) return true;
                      const q = registeredServiceSearch.toLowerCase();
                      return (
                        s.name?.toLowerCase().includes(q) ||
                        s.category?.toLowerCase().includes(q) ||
                        s.subcategory?.toLowerCase().includes(q)
                      );
                    })
                    .map(service => (
                      <div key={service.id} className="quote-mobile-service-item-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                          <span style={{ fontSize: 13, fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>{service.name}</span>
                          <span style={{
                            fontSize: 10, fontWeight: 800, padding: '2px 7px', borderRadius: 4,
                            background: service.active === false ? '#fee2e2' : '#dcfce7',
                            color: service.active === false ? '#991b1b' : '#166534'
                          }}>
                            {service.active === false ? 'Inactivo' : 'Activo'}
                          </span>
                        </div>

                        <div style={{ fontSize: 11, color: '#64748b' }}>
                          {service.category || 'Sin categoría'} {service.subcategory ? `• ${service.subcategory}` : ''}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, paddingTop: 6, borderTop: '1px solid #f1f5f9' }}>
                          <span style={{ fontSize: 14, fontWeight: 900, color: '#0f4c81' }}>
                            {moneyGT(service.price, quote.currency)}
                          </span>
                          <button
                            type="button"
                            className="quote-mobile-header-pill-btn"
                            style={{ height: 30, minHeight: 30, padding: '0 10px', background: '#e8f1fb', color: '#0f4c81', borderColor: '#c7d8ea' }}
                            onClick={() => {
                              handleEditServiceDraft(service);
                              setServiceModalTab('nuevo');
                            }}
                          >
                            <Pencil size={11} strokeWidth={2} />
                            <span>Editar</span>
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <footer className="quote-mobile-modal-footer">
              {serviceModalTab === 'nuevo' ? (
                <>
                  {serviceDraft.id && (
                    <button
                      type="button"
                      className="quote-mobile-sub-pill-btn"
                      style={{ flex: 1, borderColor: serviceDraft.active ? '#fecaca' : '#bbf7d0', color: serviceDraft.active ? '#dc2626' : '#16a34a' }}
                      onClick={handleToggleServiceActive}
                    >
                      {serviceDraft.active ? 'Inhabilitar' : 'Reactivar'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="quote-mobile-sub-pill-btn"
                    style={{ flex: 1 }}
                    onClick={() => { setShowCreateServiceModal(false); resetServiceDraft(); }}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="quote-mobile-btn-save-cta"
                    style={{ flex: 1 }}
                    onClick={handleSaveServiceDraft}
                  >
                    <Save size={16} strokeWidth={2.4} />
                    <span>Guardar</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="quote-mobile-btn-save-cta"
                  onClick={() => {
                    resetServiceDraft();
                    setServiceModalTab('nuevo');
                  }}
                >
                  <Plus size={16} strokeWidth={2.4} />
                  <span>+ Crear Nuevo Servicio</span>
                </button>
              )}
            </footer>
          </div>
        ) : (
        <div id="serviceCreateBackdrop" onClick={e => e.preventDefault()} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 1000000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, overflow: 'auto' }}>
          <div onClick={e => e.stopPropagation()} style={{ background: '#f6f9fd', borderRadius: 16, border: '1px solid #bcd0e8', boxShadow: '0 24px 60px rgba(15,23,42,.28)', width: 'min(900px, 96vw)', maxHeight: '92vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '14px 20px', borderBottom: '1px solid #cbdced', background: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div><div style={{ fontSize: 20, fontWeight: 900, color: '#0f172a' }}>Nuevo servicio</div><div style={{ fontSize: 12, color: '#475569', marginTop: 3 }}>Se agregara al catalogo de cotizacion</div></div>
              <button className="qp-close-btn" type="button" onClick={() => { setShowCreateServiceModal(false); resetServiceDraft(); }} aria-label="Cerrar">
                <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" width="16" height="16">
                  <path d="M4 4l10 10M14 4l-10 10" />
                </svg>
              </button>
            </div>
            <div style={{ padding: 18, overflow: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(240px, 1fr))', gap: '10px 14px' }}>
                <label style={fieldLabel}>Servicio existente<select style={fieldSelect} value={serviceDraft.id} onChange={e => { const service = catalogServices.find(item => String(item.id || '') === String(e.target.value || '')); if (service) handleEditServiceDraft(service); else resetServiceDraft(); }}><option value="">Crear nuevo servicio</option>{catalogServices.map(service => <option key={service.id} value={service.id}>{service.name}</option>)}</select></label>
                <div style={fieldLabel}>Estado<label className="qp-switch-inline" style={{ color: '#334155', fontSize: 12, fontWeight: 800, textTransform: 'none', letterSpacing: 0 }}><input type="checkbox" checked={serviceDraft.active} onChange={e => setServiceDraft(p => ({ ...p, active: e.target.checked }))} /><span>Servicio activo</span></label></div>
                <label style={fieldLabel}>Nombre del servicio<input style={fieldInput} value={serviceDraft.name} onChange={e => setServiceDraft(p => ({ ...p, name: e.target.value }))} placeholder="Ej: Catering premium" /></label>
                <label style={fieldLabel}>Precio base<input style={fieldInput} type="number" min="0" step="0.01" value={serviceDraft.price} onChange={e => setServiceDraft(p => ({ ...p, price: e.target.value }))} placeholder="Ej: 150.00" /></label>
                <label style={fieldLabel}>Categoria<input list="quoteServiceCategories" style={fieldInput} value={serviceDraft.category} onChange={e => setServiceDraft(p => ({ ...p, category: e.target.value, subcategory: '' }))} placeholder="Ej: Alimentos & Bebidas" /><datalist id="quoteServiceCategories">{serviceCategories.map(category => <option key={category} value={category} />)}</datalist></label>
                <label style={fieldLabel}>Subcategoria<input list="quoteServiceSubcategories" style={fieldInput} value={serviceDraft.subcategory} onChange={e => setServiceDraft(p => ({ ...p, subcategory: e.target.value }))} placeholder="Seleccione subcategoria" /><datalist id="quoteServiceSubcategories">{serviceSubcategories.map(subcategory => <option key={subcategory} value={subcategory} />)}</datalist></label>
                <label style={{ ...fieldLabel, gridColumn: '1 / -1' }}>Modo de cantidad<select style={fieldSelect} value={serviceDraft.quantityMode} onChange={e => setServiceDraft(p => ({ ...p, quantityMode: e.target.value }))}><option value="MANUAL">MANUAL (cantidad editable)</option><option value="PAX">PAX (calculado por no. de personas)</option></select></label>
                <label style={{ ...fieldLabel, gridColumn: '1 / -1' }}>Descripcion<textarea style={{ ...fieldInput, height: 58, paddingTop: 10, resize: 'vertical' }} value={serviceDraft.description} onChange={e => setServiceDraft(p => ({ ...p, description: e.target.value }))} placeholder="Descripcion del servicio" /></label>
              </div>
              <div style={{ marginTop: 12 }}><label style={fieldLabel}>Servicios registrados</label><div className="quoteTableWrap" style={{ maxHeight: 260 }}><table className="quoteTable"><thead><tr><th>Servicio</th><th>Categoria</th><th>Subcategoria</th><th>Precio</th><th>Estado</th><th></th></tr></thead><tbody>{catalogServices.map(service => (<tr key={service.id}><td>{service.name}</td><td>{service.category || '-'}</td><td>{service.subcategory || '-'}</td><td>{Number(service.price || 0).toFixed(2)}</td><td>{service.active === false ? 'Inactivo' : 'Activo'}</td><td style={{ textAlign: 'right' }}><button className="qp-btn" type="button" style={{ minHeight: 28, padding: '0 10px' }} onClick={() => handleEditServiceDraft(service)}>Editar</button></td></tr>))}{!catalogServices.length && <tr><td colSpan={6}>Sin servicios registrados.</td></tr>}</tbody></table></div></div>
            </div>
            <div style={{ padding: '14px 18px', borderTop: '1px solid #cbdced', background: '#f8fbff', display: 'flex', justifyContent: 'space-between', gap: 8 }}><button className="qp-btn" type="button" disabled={!serviceDraft.id} onClick={handleToggleServiceActive}>{serviceDraft.active ? 'Inhabilitar' : 'Reactivar'}</button><div style={{ display: 'flex', gap: 8 }}><button className="qp-btn" type="button" onClick={() => { setShowCreateServiceModal(false); resetServiceDraft(); }}>Cancelar</button><button className="qp-btn-primary" type="button" onClick={handleSaveServiceDraft}>Guardar servicio</button></div></div>
          </div>
        </div>
        )
      )}


      {/* ── Modal: Gestión Ejecutiva de Anticipos ── */}
      {showAdvancesModal && createPortal(
        <div
          className="qav-modal-backdrop"
          id="quoteAdvanceBackdrop"
        >
          <div
            className="qav-modal-container"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quoteAdvanceTitle"
            onClick={e => e.stopPropagation()}
          >
            <QuoteAdvancesContent isInline={false} abonosTotal={abonosTotal} advanceEditingId={advanceEditingId} advanceEvidenceFile={advanceEvidenceFile} advanceEvidenceInputKey={advanceEvidenceInputKey} advanceLogRows={advanceLogRows} advanceRows={advanceRows} crmUsers={crmUsers} event={event} eventData={eventData} formasPago={formasPago} handleDeleteAdvanceEntry={handleDeleteAdvanceEntry} handleExportStatementPdf={handleExportStatementPdf} handleSaveAdvanceEntry={handleSaveAdvanceEntry} handleStartEditAdvance={handleStartEditAdvance} newAdvance={newAdvance} onClose={onClose} quote={quote} resetAdvanceForm={resetAdvanceForm} saldoAFavor={saldoAFavor} saldoPendiente={saldoPendiente} setAdvanceEvidenceFile={setAdvanceEvidenceFile} setAdvanceEvidenceInputKey={setAdvanceEvidenceInputKey} setNewAdvance={setNewAdvance} setPreviewVoucher={setPreviewVoucher} setShowAdvanceForm={setShowAdvanceForm} setShowAdvancesModal={setShowAdvancesModal} setShowTraceabilityLogs={setShowTraceabilityLogs} showAdvanceForm={showAdvanceForm} showTraceabilityLogs={showTraceabilityLogs} />
          </div>
        </div>,
        document.body
      )}
      <QuotePreviewVoucherModal previewVoucher={previewVoucher} quote={quote} setPreviewVoucher={setPreviewVoucher} />

      {/* ── Modal: Respaldo y Restauración JSON de Emergencia ── */}
      {showJsonBackupModal && createPortal(
        <div
          id="quoteJsonBackupBackdrop"
          onClick={() => setShowJsonBackupModal(false)}
        >
          <div
            className="qjb-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quoteJsonBackupTitle"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="qjb-header">
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#2563eb' }}>
                  Protección de Cotización
                </div>
                <h3 id="quoteJsonBackupTitle" style={{ margin: '2px 0 0', fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
                  Respaldo y Restauración JSON
                </h3>
              </div>
              <button
                type="button"
                className="qjb-btn is-close"
                aria-label="Cerrar"
                onClick={() => setShowJsonBackupModal(false)}
              >
                <X size={16} strokeWidth={2.2} />
              </button>
            </div>

            <div className="qjb-body">
              <div className="qjb-card">
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                  1. Exportar respaldo actual
                </div>
                <div style={{ fontSize: 12, color: '#475569', lineHeight: 1.45 }}>
                  Guarda una copia exacta de tu carrito ({(quote.items || []).length} servicio{(quote.items || []).length === 1 ? '' : 's'}), descuentos, propina y datos de cliente en caso de pérdida de red.
                </div>
                <div className="qjb-btn-row">
                  <button
                    type="button"
                    className="qjb-btn is-emerald"
                    onClick={() => {
                      if (downloadQuoteJsonBackup(quote)) {
                        toast.success('Archivo .json descargado.');
                      } else {
                        toast.error('No se pudo descargar el archivo .json.');
                      }
                    }}
                  >
                    <FileDown size={14} strokeWidth={2.2} />
                    <span>Descargar archivo (.json)</span>
                  </button>
                  <button
                    type="button"
                    className="qjb-btn"
                    onClick={async () => {
                      try {
                        await copyQuoteJsonBackup(quote);
                        toast.success('Respaldo JSON copiado al portapapeles.');
                      } catch (_) {
                        toast.error('No se pudo copiar al portapapeles.');
                      }
                    }}
                  >
                    <Copy size={14} strokeWidth={2.1} />
                    <span>Copiar al portapapeles</span>
                  </button>
                </div>
              </div>

              <div className="qjb-card" style={{ background: '#ffffff' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                    2. Restaurar desde archivo o texto JSON
                  </div>
                  <button
                    type="button"
                    className="qjb-btn"
                    style={{ minHeight: 30, padding: '4px 10px', fontSize: 12 }}
                    onClick={() => restoreFileInputRef.current?.click()}
                  >
                    <UploadCloud size={14} strokeWidth={2.1} />
                    <span>Subir archivo .json</span>
                  </button>
                  <input
                    ref={restoreFileInputRef}
                    type="file"
                    accept=".json,application/json"
                    style={{ display: 'none' }}
                    onChange={handleJsonFileChange}
                  />
                </div>

                <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.4 }}>
                  Pega aquí el respaldo JSON que copiaste o sube el archivo <code>.json</code>. Se restaurarán servicios, cantidades, descuentos, propina, moneda, notas y cliente; el <strong>código de cotización, abonos reales e historial</strong> de esta reserva se mantienen protegidos.
                </div>

                <textarea
                  className="qjb-textarea"
                  placeholder='Pega aquí tu respaldo JSON (ej. { "items": [...] })...'
                  value={restoreJsonText ?? ''}
                  onChange={(e) => setRestoreJsonText(e.target.value)}
                />

                {parsedJsonBackup.error && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 10px', borderRadius: 8, background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: 12, fontWeight: 600 }}>
                    <AlertTriangle size={14} strokeWidth={2.2} style={{ flexShrink: 0 }} />
                    <span>{parsedJsonBackup.error}</span>
                  </div>
                )}

                {parsedJsonBackup.summary && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '9px 11px', borderRadius: 9, background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', fontSize: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                      <CheckCircle2 size={14} strokeWidth={2.2} />
                      <span>Respaldo listo para restaurar</span>
                    </div>
                    <div>
                      <strong>{parsedJsonBackup.summary.itemCount}</strong> servicio{parsedJsonBackup.summary.itemCount === 1 ? '' : 's'}
                      {' · '}Subtotal estimado: <strong>{moneyGT(parsedJsonBackup.summary.subtotalEst, parsedJsonBackup.summary.currency)}</strong>
                      {' · '}Cliente: <strong>{parsedJsonBackup.summary.companyName}</strong>
                      {parsedJsonBackup.summary.sourceCode ? ` · Origen: ${parsedJsonBackup.summary.sourceCode}` : ''}
                    </div>
                  </div>
                )}

                <div className="qjb-btn-row" style={{ justifyContent: 'flex-end', marginTop: 2 }}>
                  <button
                    type="button"
                    className="qjb-btn"
                    onClick={() => {
                      setRestoreJsonText('');
                      setShowJsonBackupModal(false);
                    }}
                  >
                    <span>Cancelar</span>
                  </button>
                  <button
                    type="button"
                    className="qjb-btn is-primary"
                    disabled={!parsedJsonBackup.candidate}
                    onClick={handleApplyJsonBackup}
                  >
                    <RotateCcw size={14} strokeWidth={2.2} />
                    <span>Restaurar al carrito</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
