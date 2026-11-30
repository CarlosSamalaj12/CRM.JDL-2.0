import { Building2, Check, Coins, CreditCard, Edit2, Eye, FileText, Plus, Printer, Trash2, User, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { getQuoteFinancialAmounts } from '../components/eventSeriesUtils';
import { categorizeQuoteItems, formatMoney } from './contabilidadUtils';

export default function ContabilidadEventStatementModal({ activeEventStatementRow, advanceEditingId, advanceEvidenceFile, advanceEvidenceInputKey, advanceForm, advanceFormRef, handleDeleteAdvanceInModal, handleFillPendingBalance, handleSaveAdvanceInModal, handleStartEditAdvance, printEventStatement, resetAdvanceForm, savingAdvance, setActiveEventStatementRow, setAdvanceEvidenceFile, setAdvanceEvidenceInputKey, setAdvanceForm, setPreviewVoucher, setShowAdvanceForm, showAdvanceForm, uniqueSellers, users }) {
  return (
    <>
      {activeEventStatementRow && createPortal(
        <div
          onClick={() => setActiveEventStatementRow(null)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(5px)', zIndex: 9999, display: 'flex',
            alignItems: 'center', justifyContent: 'center', padding: '16px'
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: '#ffffff', borderRadius: '14px', maxWidth: '980px', width: '100%',
              maxHeight: '92vh', display: 'flex', flexDirection: 'column',
              boxShadow: '0 25px 60px rgba(0,0,0,0.3)', overflow: 'hidden'
            }}
          >
            {/* Header del Modal */}
            <div style={{
              background: '#0f172a', color: '#ffffff', padding: '14px 20px',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              borderBottom: '1px solid #334155'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FileText size={18} color="#38bdf8" />
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 800 }}>
                    Estado de Cuenta Formal del Evento
                  </div>
                  <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                    Folio: {activeEventStatementRow.folio || activeEventStatementRow.refId} • {activeEventStatementRow.name}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => printEventStatement(activeEventStatementRow)}
                  style={{
                    background: '#0284c7', color: '#ffffff', border: 'none', borderRadius: '6px',
                    padding: '6px 12px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer',
                    display: 'inline-flex', alignItems: 'center', gap: '6px'
                  }}
                >
                  <Printer size={13} />
                  <span>Imprimir / Guardar PDF</span>
                </button>

                <button
                  type="button"
                  className="acct-modal-close-btn"
                  onClick={() => setActiveEventStatementRow(null)}
                  style={{
                    background: '#ffffff', color: '#0f172a', border: '1.5px solid #cbd5e1',
                    borderRadius: '8px', padding: '0 12px', height: '34px', minHeight: '34px',
                    display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px',
                    fontWeight: 800, cursor: 'pointer', boxShadow: '0 1px 3px rgba(0,0,0,0.12)',
                    boxSizing: 'border-box', flexShrink: 0
                  }}
                  title="Cerrar (Esc)"
                  aria-label="Cerrar ventana"
                  onMouseEnter={e => {
                    e.currentTarget.style.background = '#fee2e2';
                    e.currentTarget.style.color = '#dc2626';
                    e.currentTarget.style.borderColor = '#fca5a5';
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.background = '#ffffff';
                    e.currentTarget.style.color = '#0f172a';
                    e.currentTarget.style.borderColor = '#cbd5e1';
                  }}
                >
                  <X size={16} strokeWidth={2.5} style={{ display: 'block', flexShrink: 0 }} />
                  <span>Cerrar</span>
                </button>
              </div>
            </div>

            {/* Cuerpo del Modal: Hoja Formal Membretada */}
            {(() => {
              const modalFin = getQuoteFinancialAmounts(activeEventStatementRow.quote, activeEventStatementRow.exchangeRate);
              const effectiveTotal = Number(activeEventStatementRow.total) > 0 ? Number(activeEventStatementRow.total) : modalFin.totalGtq;
              const effectiveAdvTotal = Number(activeEventStatementRow.advancesTotal) || 0;
              const effectiveDelta = effectiveTotal - effectiveAdvTotal;
              const effectivePending = Math.max(0, effectiveDelta);
              const effectiveCredit = Math.max(0, -effectiveDelta);
              const effectivePaidPct = effectiveTotal > 0 ? ((effectiveAdvTotal / effectiveTotal) * 100).toFixed(1) : (effectiveAdvTotal > 0 ? '100.0' : '0.0');
              const rawUsdTotal = Number(activeEventStatementRow.rawTotal || modalFin.rawTotal || 0);

              return (
                <>
                  <div style={{ padding: '24px 28px', overflowY: 'auto', flex: 1, background: '#f8fafc' }}>
              <div style={{
                background: '#ffffff', padding: '32px', borderRadius: '12px',
                border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
              }}>
                {/* Membrete JDL */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', paddingBottom: '16px', borderBottom: '2px solid #0f172a', marginBottom: '20px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <img src="/Oficial_JDL_acua.png" alt="JDL" style={{ height: '52px' }} onError={e => { e.currentTarget.style.display = 'none'; }} />
                    <div>
                      <div style={{ fontSize: '18px', fontWeight: 900, color: '#0f172a', letterSpacing: '-0.02em' }}>JARDINES DEL LAGO</div>
                      <div style={{ fontSize: '10.5px', color: '#64748b', fontWeight: 600 }}>Departamento de Contabilidad y Control de Cobranza</div>
                      <div style={{ fontSize: '11px', fontWeight: 800, color: '#0284c7', marginTop: '2px' }}>ESTADO DE CUENTA DE EVENTO</div>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '15px', fontWeight: 900, color: '#0284c7' }}>
                      FOLIO: {activeEventStatementRow.folio || activeEventStatementRow.refId}
                    </div>
                    <div style={{ fontSize: '10.5px', color: '#64748b', marginTop: '2px' }}>
                      Fecha de emisión: {new Date().toLocaleDateString('es-GT', { year: 'numeric', month: 'long', day: 'numeric' })}
                    </div>
                  </div>
                </div>

                {/* Grid de Metadatos del Evento */}
                <div style={{
                  display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '16px',
                  background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px',
                  padding: '14px 18px', marginBottom: '20px', fontSize: '12px'
                }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b', fontWeight: 600 }}>Institución / Cliente:</span>
                      <strong style={{ color: '#0f172a' }}>{activeEventStatementRow.companyName || activeEventStatementRow.clientName}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b', fontWeight: 600 }}>Nombre del Evento:</span>
                      <strong style={{ color: '#0f172a' }}>{activeEventStatementRow.name}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b', fontWeight: 600 }}>Salón Asignado:</span>
                      <strong style={{ color: '#0f172a' }}>{activeEventStatementRow.salonesLabel || activeEventStatementRow.salon}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b', fontWeight: 600 }}>Asistentes (PAX):</span>
                      <strong style={{ color: '#0f172a' }}>{activeEventStatementRow.pax} personas</strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b', fontWeight: 600 }}>Fecha del Evento:</span>
                      <strong style={{ color: '#0f172a' }}>{activeEventStatementRow.eventDate}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b', fontWeight: 600 }}>Horario:</span>
                      <strong style={{ color: '#0f172a' }}>{activeEventStatementRow.startTime} a {activeEventStatementRow.endTime}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b', fontWeight: 600 }}>Ejecutivo Responsable:</span>
                      <strong style={{ color: '#0f172a' }}>{activeEventStatementRow.userName}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b', fontWeight: 600 }}>Teléfono de Contacto:</span>
                      <strong style={{ color: '#0f172a' }}>{activeEventStatementRow.managerPhone || 'S/N'}</strong>
                    </div>
                  </div>
                </div>

                {/* Desglose de Ítems por Categoría */}
                {(() => {
                  const categorized = categorizeQuoteItems(activeEventStatementRow.quote?.items || []);
                  const hasAnyItems = Object.values(categorized).some(s => s.items.length > 0);

                  if (!hasAnyItems) {
                    return (
                      <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontStyle: 'italic', background: '#f8fafc', borderRadius: '8px', marginBottom: '20px' }}>
                        No hay ítems desglosados en esta cotización. El monto global contratado es {formatMoney(effectiveTotal)}.
                      </div>
                    );
                  }

                  return Object.entries(categorized).map(([k, sec]) => {
                    if (!sec.items.length) return null;
                    const SecIcon = sec.Icon;
                    return (
                      <div key={k} style={{ marginBottom: '18px' }}>
                        <div style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                          background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px',
                          padding: '8px 12px', marginBottom: '8px'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '12px', color: '#0f172a' }}>
                            <SecIcon size={14} color={sec.color} />
                            <span>{sec.title}</span>
                          </div>
                          <span style={{ fontSize: '12px', fontWeight: 800, color: sec.color }}>
                            Subtotal: Q {Number(sec.subtotal).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>

                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px', marginBottom: '8px' }}>
                          <thead>
                            <tr style={{ background: '#f1f5f9', color: '#475569', fontWeight: 700 }}>
                              <th style={{ padding: '6px 10px', textAlign: 'left' }}>Descripción del Servicio</th>
                              <th style={{ padding: '6px 10px', textAlign: 'center', width: '70px' }}>Cant.</th>
                              <th style={{ padding: '6px 10px', textAlign: 'right', width: '110px' }}>Precio Unit.</th>
                              <th style={{ padding: '6px 10px', textAlign: 'right', width: '120px' }}>Subtotal</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sec.items.map((it, idx) => (
                              <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                <td style={{ padding: '6px 10px' }}>
                                  <strong>{it.name || it.description || 'Servicio'}</strong>
                                  {it.notes && <div style={{ fontSize: '10px', color: '#64748b' }}>{it.notes}</div>}
                                </td>
                                <td style={{ padding: '6px 10px', textAlign: 'center' }}>{it.qty}</td>
                                <td style={{ padding: '6px 10px', textAlign: 'right', color: '#64748b' }}>
                                  Q {Number(it.price || 0).toLocaleString('es-GT', { minimumFractionDigits: 2 })}
                                </td>
                                <td style={{ padding: '6px 10px', textAlign: 'right', fontWeight: 700 }}>
                                  Q {Number(it.total || (it.qty * it.price)).toLocaleString('es-GT', { minimumFractionDigits: 2 })}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  });
                })()}

                {/* Resumen Financiero en 4 Bloques */}
                <div style={{
                  display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px',
                  background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px',
                  padding: '14px', margin: '20px 0'
                }}>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>Total Contratado</div>
                    <div style={{ fontSize: '16px', fontWeight: 900, color: '#0f172a', marginTop: '2px' }}>
                      {formatMoney(effectiveTotal)}
                    </div>
                    {activeEventStatementRow.isUsd && (
                      <div style={{ fontSize: '9.5px', color: '#0284c7', fontWeight: 700 }}>
                        ${rawUsdTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
                      </div>
                    )}
                    {modalFin.hasTip && modalFin.tipGtq > 0 && (
                      <div style={{ fontSize: '9.5px', color: '#059669', fontWeight: 700, marginTop: '2px' }}>
                        + Propina: {formatMoney(modalFin.tipGtq)}
                      </div>
                    )}
                  </div>

                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '10px', color: '#16a34a', fontWeight: 700, textTransform: 'uppercase' }}>Total Abonado</div>
                    <div style={{ fontSize: '16px', fontWeight: 900, color: '#16a34a', marginTop: '2px' }}>
                      {formatMoney(effectiveAdvTotal)}
                    </div>
                    <div style={{ fontSize: '9.5px', color: '#16a34a', fontWeight: 700 }}>
                      {effectivePaidPct}% pagado
                    </div>
                  </div>

                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '10px', color: '#dc2626', fontWeight: 700, textTransform: 'uppercase' }}>Saldo Pendiente</div>
                    <div style={{ fontSize: '16px', fontWeight: 900, color: effectivePending > 0 ? '#dc2626' : '#16a34a', marginTop: '2px' }}>
                      {formatMoney(effectivePending)}
                    </div>
                    <div style={{ fontSize: '9.5px', color: effectivePending > 0 ? '#dc2626' : '#16a34a', fontWeight: 700 }}>
                      {effectivePending > 0 ? 'Por cancelar' : 'Al día'}
                    </div>
                  </div>

                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '10px', color: '#7c3aed', fontWeight: 700, textTransform: 'uppercase' }}>Saldo a Favor</div>
                    <div style={{ fontSize: '16px', fontWeight: 900, color: '#7c3aed', marginTop: '2px' }}>
                      {formatMoney(effectiveCredit)}
                    </div>
                    <div style={{ fontSize: '9.5px', color: '#7c3aed', fontWeight: 700 }}>
                      Disponible
                    </div>
                  </div>
                </div>

                {/* Observación de Propina */}
                {modalFin.hasTip && modalFin.tipGtq > 0 && (
                  <div style={{
                    background: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    borderRadius: '8px',
                    padding: '9px 14px',
                    margin: '-6px 0 20px',
                    fontSize: '11.5px',
                    color: '#065f46',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '8px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontWeight: 800 }}>⭐ Propina:</span>
                      <strong style={{ color: '#047857' }}>{formatMoney(modalFin.tipGtq)}</strong>
                      <span style={{ fontSize: '10.5px', color: '#059669' }}>
                        (Total a liquidar por cliente: {formatMoney(modalFin.clientTotalGtq)})
                      </span>
                    </div>
                    <div style={{ fontSize: '10.5px', color: '#059669', fontWeight: 600 }}>
                      ✓ Asignado a colaboradores (no computable en metas ni ingresos de la empresa)
                    </div>
                  </div>
                )}

                {/* Tabla Cronológica de Abonos y Formulario de Aplicación de Pagos */}
                <div style={{ marginBottom: '20px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                    <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <CreditCard size={15} color="#16a34a" />
                      <span>Historial Cronológico de Abonos / Anticipos ({activeEventStatementRow.advances.length})</span>
                    </div>

                    <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {effectivePending > 0 && (
                        <span style={{
                          background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca',
                          borderRadius: '6px', padding: '3px 8px', fontSize: '10.5px', fontWeight: 800
                        }}>
                          Pendiente: {formatMoney(effectivePending)}
                        </span>
                      )}

                      <button
                        type="button"
                        className={`acct-btn-toggle-form ${showAdvanceForm && !advanceEditingId ? 'is-open' : 'is-closed'}`}
                        onClick={() => {
                          if (showAdvanceForm && !advanceEditingId) {
                            setShowAdvanceForm(false);
                            resetAdvanceForm();
                          } else {
                            resetAdvanceForm();
                            setShowAdvanceForm(true);
                            setTimeout(() => {
                              advanceFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            }, 100);
                          }
                        }}
                      >
                        {showAdvanceForm && !advanceEditingId ? (
                          <>
                            <X size={14} />
                            <span>Ocultar Formulario</span>
                          </>
                        ) : (
                          <>
                            <Plus size={14} />
                            <span>Aplicar / Registrar Pago</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* ── FORMULARIO INTERACTIVO PARA APLICAR PAGOS AL EVENTO ── */}
                  {showAdvanceForm && (
                    <div
                      ref={advanceFormRef}
                      className="no-print"
                      style={{
                        background: '#f8fafc', border: '1.5px solid #93c5fd', borderRadius: '10px',
                        padding: '16px 18px', marginBottom: '16px', boxShadow: '0 4px 14px rgba(2, 132, 199, 0.08)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Coins size={16} color="#0284c7" />
                          <strong style={{ fontSize: '12.5px', color: '#0f172a' }}>
                            {advanceEditingId ? '✏️ Editando Abono Registrado' : '💳 Registrar Pago / Abono al Evento'}
                          </strong>
                          {advanceEditingId && (
                            <span style={{ fontSize: '10.5px', background: '#fef3c7', color: '#92400e', border: '1px solid #fde68a', padding: '2px 8px', borderRadius: '4px', fontWeight: 800 }}>
                              Modo Edición
                            </span>
                          )}
                          {activeEventStatementRow.isUsd && (
                            <span style={{ fontSize: '10px', background: '#e0f2fe', color: '#0369a1', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                              Cotización en USD (TC: Q {activeEventStatementRow.exchangeRate || 1})
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          {effectivePending > 0 && !advanceEditingId && (
                            <button
                              type="button"
                              className="acct-btn-saldar"
                              onClick={handleFillPendingBalance}
                              title="Llenar con el monto exacto pendiente por cancelar"
                            >
                              <span>⚡ Saldar Pendiente: {formatMoney(effectivePending)}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            className="acct-btn-cancel-form"
                            onClick={() => { resetAdvanceForm(); setShowAdvanceForm(false); }}
                          >
                            <X size={13} />
                            <span>{advanceEditingId ? 'Cancelar Edición' : 'Cancelar'}</span>
                          </button>
                        </div>
                      </div>

                      {/* Campos del Formulario */}
                      <div className="reports-mobile-filter-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '12px' }}>
                        {/* Monto */}
                        <div>
                          <label style={{ display: 'block', fontSize: '10.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                            Monto {activeEventStatementRow.isUsd ? '(USD $)' : '(GTQ Q)'} *
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            placeholder="0.00"
                            value={advanceForm.amount}
                            onChange={e => setAdvanceForm(prev => ({ ...prev, amount: e.target.value }))}
                            style={{
                              width: '100%', height: '36px', padding: '0 10px', borderRadius: '6px',
                              border: '1px solid #cbd5e1', fontSize: '12px', fontWeight: 700, color: '#0f172a', background: '#ffffff',
                              boxSizing: 'border-box'
                            }}
                          />
                        </div>

                        {/* Fecha */}
                        <div>
                          <label style={{ display: 'block', fontSize: '10.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                            Fecha del Abono *
                          </label>
                          <input
                            type="date"
                            value={advanceForm.date}
                            onChange={e => setAdvanceForm(prev => ({ ...prev, date: e.target.value }))}
                            style={{
                              width: '100%', height: '36px', padding: '0 10px', borderRadius: '6px',
                              border: '1px solid #cbd5e1', fontSize: '11.5px', color: '#0f172a', background: '#ffffff',
                              boxSizing: 'border-box'
                            }}
                          />
                        </div>

                        {/* Forma de Pago */}
                        <div>
                          <label style={{ display: 'block', fontSize: '10.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                            Forma de Pago *
                          </label>
                          <select
                            value={advanceForm.paymentType}
                            onChange={e => setAdvanceForm(prev => ({ ...prev, paymentType: e.target.value }))}
                            style={{
                              width: '100%', height: '36px', padding: '0 10px', borderRadius: '6px',
                              border: '1px solid #cbd5e1', fontSize: '11.5px', fontWeight: 600, color: '#0f172a', background: '#ffffff',
                              boxSizing: 'border-box'
                            }}
                          >
                            <option value="Transferencia">Transferencia Bancaria</option>
                            <option value="Depósito">Depósito Bancario</option>
                            <option value="Cheque">Cheque</option>
                            <option value="Tarjeta">Tarjeta de Crédito / Débito</option>
                            <option value="Efectivo">Efectivo</option>
                          </select>
                        </div>

                        {/* No. Boleta / Referencia */}
                        <div>
                          <label style={{ display: 'block', fontSize: '10.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                            No. Boleta / Ref. {advanceForm.paymentType !== 'Efectivo' ? '*' : '(opcional)'}
                          </label>
                          <input
                            type="text"
                            placeholder="Ej. TRANSF-98234, DEP-1200"
                            value={advanceForm.voucherNumber}
                            onChange={e => setAdvanceForm(prev => ({ ...prev, voucherNumber: e.target.value }))}
                            style={{
                              width: '100%', height: '36px', padding: '0 10px', borderRadius: '6px',
                              border: '1px solid #cbd5e1', fontSize: '11.5px', color: '#0f172a', background: '#ffffff',
                              boxSizing: 'border-box'
                            }}
                          />
                        </div>
                      </div>

                      {/* Fila Secundaria: Concepto, Usuario/Vendedor, Comprobante y Botón Guardar */}
                      <div className="reports-mobile-filter-grid" style={{ display: 'grid', gridTemplateColumns: '1.8fr 1.4fr 1.4fr 1fr', gap: '12px', alignItems: 'flex-end' }}>
                        {/* Concepto */}
                        <div>
                          <label style={{ display: 'block', fontSize: '10.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                            Concepto / Descripción del Pago *
                          </label>
                          <input
                            type="text"
                            placeholder="Ej. Anticipo reserva, cancelación de saldo, finiquito..."
                            value={advanceForm.description}
                            onChange={e => setAdvanceForm(prev => ({ ...prev, description: e.target.value }))}
                            style={{
                              width: '100%', height: '36px', padding: '0 10px', borderRadius: '6px',
                              border: '1px solid #cbd5e1', fontSize: '11.5px', color: '#0f172a', background: '#ffffff',
                              boxSizing: 'border-box'
                            }}
                          />
                        </div>

                        {/* Usuario que aplica el pago */}
                        <div>
                          <label style={{ display: 'block', fontSize: '10.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                            Usuario *
                          </label>
                          <select
                            value={advanceForm.userId}
                            onChange={e => {
                              const selectedId = e.target.value;
                              const matchedUser = (users || []).find(u => String(u.id) === String(selectedId)) ||
                                                  (uniqueSellers || []).find(u => String(u.id) === String(selectedId));
                              const selectedName = matchedUser?.fullName || matchedUser?.name || e.target.selectedOptions?.[0]?.text || '';
                              setAdvanceForm(prev => ({
                                ...prev,
                                userId: selectedId,
                                userName: selectedName
                              }));
                            }}
                            style={{
                              width: '100%', height: '36px', padding: '0 10px', borderRadius: '6px',
                              border: '1px solid #cbd5e1', fontSize: '11.5px', fontWeight: 600, color: '#0f172a', background: '#ffffff',
                              boxSizing: 'border-box'
                            }}
                          >
                            {advanceForm.userId && !users?.some(u => String(u.id) === String(advanceForm.userId)) && (
                              <option value={advanceForm.userId}>{advanceForm.userName || 'Usuario Actual'}</option>
                            )}
                            {users && users.length > 0 ? (
                              users.map(u => (
                                <option key={u.id} value={u.id}>
                                  {u.fullName || u.name} {u.role ? `(${u.role})` : ''}
                                </option>
                              ))
                            ) : (
                              <option value={advanceForm.userId || '1'}>{advanceForm.userName || 'Usuario'}</option>
                            )}
                          </select>
                        </div>

                        {/* Comprobante */}
                        <div>
                          <label style={{ display: 'block', fontSize: '10.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                            Comprobante / Boleta (Imagen o PDF)
                          </label>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <input
                              key={advanceEvidenceInputKey}
                              type="file"
                              accept="image/*,.pdf"
                              onChange={e => {
                                const file = e.target.files?.[0] || null;
                                setAdvanceEvidenceFile(file);
                              }}
                              style={{
                                width: '100%', height: '36px', fontSize: '10.5px', color: '#475569',
                                border: '1px solid #cbd5e1', borderRadius: '6px', padding: '5px 8px', background: '#ffffff',
                                boxSizing: 'border-box'
                              }}
                            />
                            {(advanceEvidenceFile || advanceForm.evidenceName) && (
                              <button
                                type="button"
                                className="acct-btn-clear-file"
                                onClick={() => {
                                  setAdvanceEvidenceFile(null);
                                  setAdvanceEvidenceInputKey(k => k + 1);
                                  setAdvanceForm(prev => ({ ...prev, evidenceName: '' }));
                                }}
                                title="Quitar archivo seleccionado"
                              >
                                <X size={16} />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Botón Guardar */}
                        <div>
                          <button
                            type="button"
                            disabled={savingAdvance}
                            onClick={handleSaveAdvanceInModal}
                            className={`acct-btn-submit-advance ${advanceEditingId ? 'is-edit' : 'is-create'}`}
                            style={{ width: '100%' }}
                          >
                            <Check size={15} strokeWidth={2.5} />
                            <span>{savingAdvance ? 'Guardando...' : (advanceEditingId ? 'Actualizar Abono' : 'Guardar Pago')}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px' }}>
                    <thead>
                      <tr style={{ background: '#f1f5f9', color: '#475569', fontWeight: 700 }}>
                        <th style={{ padding: '7px 10px', textAlign: 'left', width: '30px' }}>#</th>
                        <th style={{ padding: '7px 10px', textAlign: 'left', width: '85px' }}>Fecha</th>
                        <th style={{ padding: '7px 10px', textAlign: 'left', width: '110px' }}>Forma Pago</th>
                        <th style={{ padding: '7px 10px', textAlign: 'left', width: '120px' }}>No. Boleta / Ref</th>
                        <th style={{ padding: '7px 10px', textAlign: 'left' }}>Concepto</th>
                        <th style={{ padding: '7px 10px', textAlign: 'left', width: '135px' }}>Usuario</th>
                        <th style={{ padding: '7px 10px', textAlign: 'right', width: '110px' }}>Monto</th>
                        <th style={{ padding: '7px 10px', textAlign: 'center', width: '90px' }}>Comprobante</th>
                        <th className="no-print" style={{ padding: '7px 10px', textAlign: 'center', width: '120px' }}>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeEventStatementRow.advances.length === 0 ? (
                        <tr>
                          <td colSpan={9} style={{ padding: '20px', textAlign: 'center', color: '#94a3b8' }}>
                            No hay abonos registrados para este evento.
                          </td>
                        </tr>
                      ) : (
                        activeEventStatementRow.advances.map((adv, idx) => {
                          const appliedByName = adv.createdByName || adv.userName || (adv.createdByUserId && users?.find(u => String(u.id) === String(adv.createdByUserId))?.name) || activeEventStatementRow.userName || 'Sistema';
                          return (
                            <tr key={adv.id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '7px 10px', color: '#64748b' }}>{idx + 1}</td>
                              <td style={{ padding: '7px 10px', fontWeight: 600 }}>{adv.date || '-'}</td>
                              <td style={{ padding: '7px 10px', fontWeight: 600, color: '#0f172a' }}>{adv.paymentType}</td>
                              <td style={{ padding: '7px 10px', fontWeight: 800, color: '#0284c7' }}>
                                {adv.voucherNumber || 'S/N'}
                              </td>
                              <td style={{ padding: '7px 10px', color: '#475569' }}>{adv.description || '-'}</td>
                              <td style={{ padding: '7px 10px', color: '#0f172a' }}>
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', background: '#f1f5f9', padding: '2px 8px', borderRadius: '4px', border: '1px solid #e2e8f0' }}>
                                  <User size={12} color="#0284c7" />
                                  <span style={{ fontWeight: 600, fontSize: '11px', color: '#1e293b' }}>
                                    {appliedByName}
                                  </span>
                                </div>
                              </td>
                              <td style={{ padding: '7px 10px', textAlign: 'right', fontWeight: 800, color: '#16a34a' }}>
                                Q {Number(adv.amount || 0).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </td>
                              <td style={{ padding: '7px 10px', textAlign: 'center' }}>
                                {adv.evidenceDataUrl ? (
                                  <button
                                    type="button"
                                    className="acct-btn-row-action is-voucher"
                                    onClick={() => setPreviewVoucher(adv)}
                                    title="Ver imagen o archivo de la boleta de pago"
                                  >
                                    <Eye size={12} />
                                    <span>Ver Boleta</span>
                                  </button>
                                ) : (
                                  <span style={{ color: '#cbd5e1', fontSize: '10px' }}>Sin adjunto</span>
                                )}
                              </td>
                              <td className="no-print" style={{ padding: '7px 10px', textAlign: 'center' }}>
                                <div style={{ display: 'inline-flex', gap: '5px' }}>
                                  <button
                                    type="button"
                                    className="acct-btn-row-action is-edit"
                                    onClick={() => handleStartEditAdvance(adv)}
                                    title="Editar este pago"
                                  >
                                    <Edit2 size={11} />
                                    <span>Editar</span>
                                  </button>

                                  <button
                                    type="button"
                                    className="acct-btn-row-action is-delete"
                                    onClick={() => handleDeleteAdvanceInModal(adv.id)}
                                    title="Eliminar este abono"
                                  >
                                    <Trash2 size={11} />
                                    <span>Eliminar</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Cuentas Bancarias Autorizadas */}
                <div style={{
                  background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '8px',
                  padding: '12px 16px', fontSize: '11px', color: '#0369a1', lineHeight: 1.6, marginBottom: '24px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 800, marginBottom: '4px' }}>
                    <Building2 size={14} />
                    <span>CUENTAS BANCARIAS AUTORIZADAS PARA PAGOS / TRANSFERENCIAS:</span>
                  </div>
                  <div><strong>Banco Industrial (Monetaria GTQ):</strong> No. 004-002345-1 a nombre de <em>Jardines del Lago S.A.</em></div>
                  <div><strong>BAC Credomatic (Monetaria GTQ):</strong> No. 90-123456-7 a nombre de <em>Jardines del Lago S.A.</em></div>
                  <div style={{ fontSize: '10px', color: '#0284c7', marginTop: '4px' }}>
                    * Favor de enviar copia de la boleta de pago o transferencia indicando el Folio / Código de cotización.
                  </div>
                </div>

                {/* Bloque de Firmas */}
                <div className="acct-signatures-block" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '40px', marginTop: '30px' }}>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ borderBottom: '1px solid #0f172a', height: '40px', marginBottom: '8px' }}></div>
                    <div style={{ fontSize: '11px', fontWeight: 800, color: '#0f172a' }}>DEPARTAMENTO DE CONTABILIDAD</div>
                    <div style={{ fontSize: '10px', color: '#64748b' }}>Jardines del Lago S.A.</div>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ borderBottom: '1px solid #0f172a', height: '40px', marginBottom: '8px' }}></div>
                    <div style={{ fontSize: '11px', fontWeight: 800, color: '#0f172a' }}>{activeEventStatementRow.companyName || 'CLIENTE / INSTITUCIÓN'}</div>
                    <div style={{ fontSize: '10px', color: '#64748b' }}>Firma y Sello de Conformidad</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer de Acciones Rápidas (no-print) */}
            <div className="no-print" style={{
              background: '#f8fafc', borderTop: '1px solid #e2e8f0', padding: '12px 24px',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center'
            }}>
              <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                {effectivePending > 0 ? (
                  <span style={{ color: '#dc2626', fontWeight: 700 }}>
                    ⚠️ Saldo pendiente: {formatMoney(effectivePending)}
                  </span>
                ) : (
                  <span style={{ color: '#16a34a', fontWeight: 700 }}>
                    ✓ Evento totalmente al día / cancelado
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="acct-btn-print"
                  onClick={() => printEventStatement(activeEventStatementRow)}
                >
                  <Printer size={13} />
                  <span>Imprimir Estado</span>
                </button>

                <button
                  type="button"
                  className="acct-modal-close-btn"
                  onClick={() => setActiveEventStatementRow(null)}
                >
                  <X size={16} />
                  <span>Cerrar</span>
                </button>
              </div>
            </div>
          </>
        );
      })()}
    </div>
  </div>,
        document.body
      )}
    </>
  );
}
