import { Building2, Printer, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { withAuthTokenUrl } from '../../../services/api';
import { formatMoney } from './contabilidadUtils';

export default function ContabilidadSubModals({ activeStatementAccount, previewVoucher, printCompanyStatement, setActiveEventStatementRow, setActiveStatementCompanyId, setPreviewVoucher }) {
  return (
    <>
      {previewVoucher && createPortal(
        <div
          onClick={() => setPreviewVoucher(null)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.85)',
            backdropFilter: 'blur(6px)', zIndex: 10000, display: 'flex',
            alignItems: 'center', justifyContent: 'center', padding: '20px'
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: '#ffffff', borderRadius: '12px', maxWidth: '650px', width: '100%',
              overflow: 'hidden', boxShadow: '0 25px 60px rgba(0,0,0,0.5)', display: 'flex', flexDirection: 'column'
            }}
          >
            <div style={{
              background: '#0f172a', color: '#ffffff', padding: '12px 18px',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between'
            }}>
              <div>
                <div style={{ fontSize: '13px', fontWeight: 800 }}>
                  Boleta de Pago / Comprobante
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                  No. {previewVoucher.voucherNumber || 'S/N'} • Q {Number(previewVoucher.amount || 0).toFixed(2)} ({previewVoucher.paymentType})
                </div>
              </div>
              <button
                type="button"
                className="acct-modal-close-btn"
                onClick={() => setPreviewVoucher(null)}
                style={{
                  background: '#ffffff', color: '#0f172a', border: '1.5px solid #cbd5e1',
                  borderRadius: '8px', padding: '0 10px', height: '30px', minHeight: '30px',
                  display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11.5px',
                  fontWeight: 800, cursor: 'pointer', boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
                  boxSizing: 'border-box', flexShrink: 0
                }}
                title="Cerrar (Esc)"
                aria-label="Cerrar"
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
                <X size={14} strokeWidth={2.5} style={{ display: 'block', flexShrink: 0 }} />
                <span>Cerrar</span>
              </button>
            </div>

            <div style={{ padding: '16px', maxHeight: '75vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', background: '#f8fafc' }}>
              {previewVoucher.evidenceDataUrl ? (
                previewVoucher.evidenceType?.includes('pdf') ? (
                  <iframe src={withAuthTokenUrl(previewVoucher.evidenceDataUrl)} style={{ width: '100%', height: '450px', border: 'none' }} title="PDF Comprobante" />
                ) : (
                  <img
                    src={withAuthTokenUrl(previewVoucher.evidenceDataUrl)}
                    alt="Boleta de pago"
                    style={{ maxWidth: '100%', maxHeight: '550px', borderRadius: '8px', objectFit: 'contain', border: '1px solid #cbd5e1' }}
                  />
                )
              ) : (
                <div style={{ padding: '30px', color: '#94a3b8' }}>No hay imagen adjunta para este abono.</div>
              )}
            </div>

            <div style={{ padding: '10px 18px', background: '#ffffff', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: '#64748b' }}>
              <span>Concepto: {previewVoucher.description || 'Sin notas'}</span>
              <button
                type="button"
                onClick={() => setPreviewVoucher(null)}
                style={{
                  background: '#0f172a', color: '#ffffff', border: 'none',
                  borderRadius: '6px', padding: '5px 14px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer'
                }}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── MODAL: ESTADO DE CUENTA DE EMPRESA (CONSOLIDADO) ── */}
      {activeStatementAccount && createPortal(
        <div
          onClick={() => setActiveStatementCompanyId(null)}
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
            <div style={{
              background: '#0f172a', color: '#ffffff', padding: '14px 20px',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              borderBottom: '1px solid #334155'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Building2 size={18} color="#38bdf8" />
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 800 }}>
                    Estado de Cuenta Corporativo — {activeStatementAccount.companyName}
                  </div>
                  <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                    {activeStatementAccount.rows?.length} evento(s) registrados
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => printCompanyStatement(activeStatementAccount)}
                  style={{
                    background: '#0284c7', color: '#ffffff', border: 'none', borderRadius: '6px',
                    padding: '6px 12px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer',
                    display: 'inline-flex', alignItems: 'center', gap: '6px'
                  }}
                >
                  <Printer size={13} />
                  <span>Imprimir</span>
                </button>

                <button
                  type="button"
                  className="acct-modal-close-btn"
                  onClick={() => setActiveStatementCompanyId(null)}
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

            <div style={{ padding: '24px 28px', overflowY: 'auto', flex: 1, background: '#f8fafc' }}>
              <div style={{
                background: '#ffffff', padding: '24px', borderRadius: '12px',
                border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px', borderBottom: '2px solid #0f172a', paddingBottom: '14px' }}>
                  <div>
                    <h2 style={{ fontSize: '16px', fontWeight: 900, color: '#0f172a' }}>{activeStatementAccount.companyName}</h2>
                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                      Teléfono: {activeStatementAccount.contactPhone || 'S/N'} • Ejecutivo: {activeStatementAccount.primarySeller}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '14px', fontWeight: 900, color: '#0284c7' }}>ESTADO DE CUENTA</div>
                    <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                      Fecha: {new Date().toLocaleDateString('es-GT')}
                    </div>
                  </div>
                </div>

                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px', marginBottom: '18px' }}>
                  <thead>
                    <tr style={{ background: '#f1f5f9', color: '#475569', fontWeight: 700 }}>
                      <th style={{ padding: '7px 10px', textAlign: 'left' }}>Fecha</th>
                      <th style={{ padding: '7px 10px', textAlign: 'left' }}>Folio / Ref</th>
                      <th style={{ padding: '7px 10px', textAlign: 'left' }}>Evento</th>
                      <th style={{ padding: '7px 10px', textAlign: 'left' }}>Salón</th>
                      <th style={{ padding: '7px 10px', textAlign: 'right' }}>Total</th>
                      <th style={{ padding: '7px 10px', textAlign: 'right' }}>Cobrado</th>
                      <th style={{ padding: '7px 10px', textAlign: 'right' }}>Saldo Pendiente</th>
                      <th style={{ padding: '7px 10px', textAlign: 'center' }}>Hoja Evento</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeStatementAccount.rows.map(r => (
                      <tr key={r.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '7px 10px' }}>{r.eventDate}</td>
                        <td style={{ padding: '7px 10px', fontWeight: 800, color: '#0284c7' }}>{r.folio || r.refId}</td>
                        <td style={{ padding: '7px 10px', fontWeight: 600 }}>{r.name}</td>
                        <td style={{ padding: '7px 10px', color: '#64748b' }}>{r.salon}</td>
                        <td style={{ padding: '7px 10px', textAlign: 'right', fontWeight: 700 }}>{formatMoney(r.total)}</td>
                        <td style={{ padding: '7px 10px', textAlign: 'right', color: '#16a34a', fontWeight: 700 }}>{formatMoney(r.advancesTotal)}</td>
                        <td style={{ padding: '7px 10px', textAlign: 'right', fontWeight: 800, color: r.balancePending > 0 ? '#dc2626' : '#16a34a' }}>
                          {formatMoney(r.balancePending)}
                        </td>
                        <td style={{ padding: '7px 10px', textAlign: 'center' }}>
                          <button
                            type="button"
                            onClick={() => { setActiveStatementCompanyId(null); setActiveEventStatementRow(r); }}
                            style={{
                              background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe',
                              borderRadius: '4px', padding: '3px 8px', fontSize: '10.5px', fontWeight: 700, cursor: 'pointer'
                            }}
                          >
                            Hoja Evento
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div style={{
                  display: 'flex', justifyContent: 'flex-end', gap: '20px',
                  borderTop: '2px solid #0f172a', paddingTop: '12px'
                }}>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 700 }}>TOTAL CONTRATADO</div>
                    <div style={{ fontSize: '15px', fontWeight: 900, color: '#0f172a' }}>{formatMoney(activeStatementAccount.netAmount)}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '10px', color: '#16a34a', fontWeight: 700 }}>TOTAL COBRADO</div>
                    <div style={{ fontSize: '15px', fontWeight: 900, color: '#16a34a' }}>{formatMoney(activeStatementAccount.collectedAmount)}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '10px', color: '#dc2626', fontWeight: 700 }}>SALDO PENDIENTE</div>
                    <div style={{ fontSize: '15px', fontWeight: 900, color: '#dc2626' }}>{formatMoney(activeStatementAccount.pendingAmount)}</div>
                  </div>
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
