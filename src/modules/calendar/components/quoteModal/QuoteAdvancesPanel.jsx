import { AlertCircle, Building2, Check, CheckCircle, ChevronDown, ChevronUp, Clock, Coins, CreditCard, FileDown, FileText, Image as ImageIcon, Pencil, Plus, RotateCcw, Trash2, UploadCloud, Wallet, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { withAuthTokenUrl } from '../../../../services/api';
import { moneyGT } from './quoteModalUtils';

  const renderPaymentTypePill = (paymentType) => {
    const pt = String(paymentType || '').toLowerCase();
    if (pt.includes('transferencia')) {
      return (
        <span className="qav-payment-pill is-transfer">
          <CreditCard size={11} />
          <span>{paymentType || 'Transferencia'}</span>
        </span>
      );
    }
    if (pt.includes('efectivo')) {
      return (
        <span className="qav-payment-pill is-cash">
          <Coins size={11} />
          <span>{paymentType || 'Efectivo en Caja'}</span>
        </span>
      );
    }
    if (pt.includes('depósito') || pt.includes('deposito')) {
      return (
        <span className="qav-payment-pill is-deposit">
          <Building2 size={11} />
          <span>{paymentType || 'Depósito'}</span>
        </span>
      );
    }
    if (pt.includes('tarjeta')) {
      return (
        <span className="qav-payment-pill is-card">
          <CreditCard size={11} />
          <span>{paymentType || 'Tarjeta'}</span>
        </span>
      );
    }
    return (
      <span className="qav-payment-pill is-check">
        <FileText size={11} />
        <span>{paymentType || 'Cheque / Otro'}</span>
      </span>
    );
  };

export function QuotePreviewVoucherModal({ previewVoucher, quote, setPreviewVoucher }) {
    if (!previewVoucher) return null;
    return createPortal(
      <div
        onClick={() => setPreviewVoucher(null)}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15, 23, 42, 0.85)',
          backdropFilter: 'blur(6px)',
          zIndex: 10000002,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px'
        }}
      >
        <div
          onClick={e => e.stopPropagation()}
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            maxWidth: '680px',
            width: '100%',
            overflow: 'hidden',
            boxShadow: '0 25px 60px rgba(0,0,0,0.5)',
            display: 'flex',
            flexDirection: 'column'
          }}
        >
          <div
            style={{
              background: '#0f172a',
              color: '#ffffff',
              padding: '12px 18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <div>
              <div style={{ fontSize: '13px', fontWeight: 800 }}>
                Comprobante / Boleta de Pago
              </div>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                No. {previewVoucher.voucherNumber || 'S/N'} • {moneyGT(previewVoucher.amount || 0, quote.currency)} ({previewVoucher.paymentType})
              </div>
            </div>
            <button
              type="button"
              className="qav-lightbox-close-btn"
              onClick={() => setPreviewVoucher(null)}
              title="Cerrar comprobante (Esc)"
            >
              <X size={15} strokeWidth={2.5} />
              <span>Cerrar</span>
            </button>
          </div>

          <div
            style={{
              padding: '16px',
              maxHeight: '75vh',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '12px',
              background: '#f8fafc'
            }}
          >
            {previewVoucher.evidenceDataUrl ? (
              previewVoucher.evidenceType?.includes('pdf') || String(previewVoucher.evidenceDataUrl).includes('application/pdf') || String(previewVoucher.evidenceName || '').endsWith('.pdf') ? (
                <iframe
                  src={withAuthTokenUrl(previewVoucher.evidenceDataUrl)}
                  style={{ width: '100%', height: '480px', border: 'none', borderRadius: '8px' }}
                  title="PDF Comprobante"
                />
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

          <div
            style={{
              padding: '12px 18px',
              background: '#ffffff',
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '11px',
              color: '#64748b'
            }}
          >
            <span>Concepto: {previewVoucher.description || 'Sin notas'}</span>
            <div style={{ display: 'flex', gap: '8px' }}>
              {previewVoucher.evidenceDataUrl && (
                <a
                  href={withAuthTokenUrl(previewVoucher.evidenceDataUrl)}
                  download={previewVoucher.evidenceName || `comprobante_${previewVoucher.id || 'pago'}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    background: '#ffffff',
                    color: '#0f172a',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    padding: '6px 14px',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <FileDown size={13} />
                  Descargar
                </a>
              )}
              <button
                type="button"
                className="qav-lightbox-close-btn is-bottom"
                onClick={() => setPreviewVoucher(null)}
                title="Cerrar comprobante (Esc)"
              >
                <X size={15} strokeWidth={2.5} />
                <span>Cerrar</span>
              </button>
            </div>
          </div>
        </div>
      </div>,
      document.body
    );
  };

export function QuoteAdvancesContent({ isInline = false, abonosTotal, advanceEditingId, advanceEvidenceFile, advanceEvidenceInputKey, advanceLogRows, advanceRows, crmUsers, event, eventData, formasPago, handleDeleteAdvanceEntry, handleExportStatementPdf, handleSaveAdvanceEntry, handleStartEditAdvance, newAdvance, onClose, quote, resetAdvanceForm, saldoAFavor, saldoPendiente, setAdvanceEvidenceFile, setAdvanceEvidenceInputKey, setNewAdvance, setPreviewVoucher, setShowAdvanceForm, setShowAdvancesModal, setShowTraceabilityLogs, showAdvanceForm, showTraceabilityLogs }) {
    const totalAbonado = abonosTotal;
    const evDateStr = String(quote.eventDate || quote.docDate || event?.date || event?.slotStartDate || '').slice(0, 10);
    let dueNotice = 'Vence 7 días antes del evento';
    if (evDateStr && !isNaN(new Date(evDateStr).getTime())) {
      const evDate = new Date(`${evDateStr}T12:00:00`);
      const today = new Date();
      today.setHours(12, 0, 0, 0);
      const diffDays = Math.round((evDate - today) / (1000 * 60 * 60 * 24));
      if (diffDays < 0) {
        dueNotice = `Evento pasado hace ${Math.abs(diffDays)} día${Math.abs(diffDays) === 1 ? '' : 's'}`;
      } else if (diffDays === 0) {
        dueNotice = 'Vence hoy (fecha del evento)';
      } else if (diffDays <= 7) {
        dueNotice = `Vence en ${diffDays} día${diffDays === 1 ? '' : 's'}`;
      } else {
        dueNotice = 'Vence 7 días antes del evento';
      }
    }

    const eventDisplayName = event?.name || eventData?.name || quote.companyName || 'Evento';
    const eventCodeOrId = event?.id || quote.code || 'EV';

    return (
      <div className={isInline ? "qav-inline-card" : "qav-modal-card"}>
        {/* Header */}
        <div className="qav-modal-header">
          <div className="qav-header-left">
            <div className="qav-header-icon-box">
              <Wallet size={22} strokeWidth={2.2} />
            </div>
            <div>
              <div className="qav-header-title-row">
                <h3 className="qav-header-title">Gestión de Anticipos</h3>
                <span className="qav-header-event-pill" title={`${eventDisplayName} #${eventCodeOrId}`}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#0284c7', display: 'inline-block' }} />
                  <span>Evento: {eventDisplayName} #{eventCodeOrId}</span>
                </span>
              </div>
              <div className="qav-header-subtitle">
                Registra pagos anticipados para amortizar el saldo consolidado del evento en Jardines del Lago.
              </div>
            </div>
          </div>
          {!isInline && (
            <button
              type="button"
              className="qav-close-btn"
              title="Cerrar (Esc)"
              onClick={() => {
                resetAdvanceForm();
                setShowAdvancesModal(false);
              }}
            >
              <X size={18} strokeWidth={2.5} />
            </button>
          )}
        </div>

        {/* Modal Body */}
        <div className="qav-modal-body">
          {/* KPI Cards Grid */}
          <div className="qav-kpi-grid">
            {/* KPI 1: TOTAL ANTICIPOS */}
            <div className="qav-kpi-card">
              <div>
                <div className="qav-kpi-label">TOTAL ANTICIPOS</div>
                <div className="qav-kpi-value">{moneyGT(totalAbonado, quote.currency)}</div>
                <div className="qav-kpi-sub">✓ {advanceRows.length} aporte{advanceRows.length === 1 ? '' : 's'} registrado{advanceRows.length === 1 ? '' : 's'}</div>
              </div>
              <div className="qav-kpi-icon-wrap is-neutral">
                <FileText size={18} />
              </div>
            </div>

            {/* KPI 2: SALDO PENDIENTE */}
            <div className={`qav-kpi-card ${saldoPendiente > 0 ? 'is-pending' : ''}`}>
              <div>
                <div className="qav-kpi-label-row">
                  <span className="qav-kpi-label">SALDO PENDIENTE</span>
                  {saldoPendiente > 0 && <span className="qav-kpi-badge is-pending">Por Pagar</span>}
                </div>
                <div className={`qav-kpi-value ${saldoPendiente > 0 ? 'is-pending' : ''}`}>
                  {moneyGT(saldoPendiente, quote.currency)}
                </div>
                <div className="qav-kpi-sub">{saldoPendiente > 0 ? dueNotice : 'Totalmente saldado ✓'}</div>
              </div>
              <div className={`qav-kpi-icon-wrap ${saldoPendiente > 0 ? 'is-pending' : 'is-neutral'}`}>
                <AlertCircle size={18} />
              </div>
            </div>

            {/* KPI 3: SALDO A FAVOR */}
            <div className="qav-kpi-card">
              <div>
                <div className="qav-kpi-label">SALDO A FAVOR</div>
                <div className={`qav-kpi-value ${saldoAFavor > 0 ? 'is-credit' : ''}`}>
                  {moneyGT(saldoAFavor, quote.currency)}
                </div>
                <div className="qav-kpi-sub">
                  {saldoAFavor > 0 ? 'Sobrepago disponible para acreditar' : 'No hay sobrepagos acreditados'}
                </div>
              </div>
              <div className="qav-kpi-icon-wrap is-credit">
                <CheckCircle size={18} />
              </div>
            </div>
          </div>

          {/* Formulario: NUEVO REGISTRO / EDITAR ANTICIPO */}
          <div className="qav-card" id="qavFormContainer">
            <div
              className="qav-card-header"
              style={{ cursor: 'pointer', userSelect: 'none' }}
              onClick={() => setShowAdvanceForm(prev => !prev)}
            >
              <div className="qav-card-title">
                {advanceEditingId ? (
                  <>
                    <Pencil size={13} color="#059669" />
                    <span>EDITANDO ANTICIPO REGISTRADO</span>
                  </>
                ) : (
                  <>
                    <Plus size={13} color="#0284c7" />
                    <span>NUEVO REGISTRO DE ANTICIPO</span>
                  </>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="qav-card-hint" style={{ display: showAdvanceForm ? 'inline' : 'none' }}>
                  Campos obligatorios marcados con *
                </span>
                <button
                  type="button"
                  className="qav-btn-clean"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAdvanceForm(prev => !prev);
                  }}
                  style={{ height: '26px', minHeight: '26px', padding: '0 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  title={showAdvanceForm ? "Minimizar formulario para ver más anticipos" : "Mostrar formulario de registro"}
                >
                  {showAdvanceForm ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  <span>{showAdvanceForm ? 'Minimizar' : '+ Formulario'}</span>
                </button>
              </div>
            </div>

            {showAdvanceForm && (
              <>
            {/* Fila 1: Monto, Forma de Pago, Fecha, No. Boleta */}
            <div className="qav-form-row is-cols-4">
              <div className="qav-field-group">
                <label className="qav-field-label">Monto a abonar *</label>
                <div className="qav-monto-prefix-wrap">
                  <span className="qav-monto-prefix">{quote.currency === 'USD' ? '$' : 'Q'}</span>
                  <input
                    id="quoteAdvanceAmount"
                    type="number"
                    min="0"
                    step="0.01"
                    className="qav-monto-input"
                    value={newAdvance.amount}
                    onChange={e => setNewAdvance(p => ({ ...p, amount: e.target.value }))}
                    placeholder="0.00"
                  />
                </div>
              </div>

              <div className="qav-field-group">
                <label className="qav-field-label">Forma de pago *</label>
                <select
                  className="qav-select"
                  value={newAdvance.paymentType}
                  onChange={e => setNewAdvance(p => ({ ...p, paymentType: e.target.value }))}
                >
                  <option value="Transferencia Bancaria">Transferencia Bancaria</option>
                  <option value="Efectivo en Caja">Efectivo en Caja</option>
                  <option value="Depósito Bancario">Depósito Bancario</option>
                  <option value="Tarjeta de Crédito / Débito">Tarjeta de Crédito / Débito</option>
                  <option value="Cheque">Cheque</option>
                  {formasPago.filter(fp => !['Transferencia Bancaria', 'Efectivo en Caja', 'Depósito Bancario', 'Tarjeta de Crédito / Débito', 'Cheque'].includes(fp.nombre)).map(fp => (
                    <option key={fp.id} value={fp.nombre}>{fp.nombre}</option>
                  ))}
                </select>
              </div>

              <div className="qav-field-group">
                <label className="qav-field-label">Fecha de pago *</label>
                <input
                  type="date"
                  className="qav-input"
                  value={newAdvance.date}
                  onChange={e => setNewAdvance(p => ({ ...p, date: e.target.value }))}
                />
              </div>

              <div className="qav-field-group">
                <label className="qav-field-label">No. Boleta / Referencia</label>
                <input
                  type="text"
                  className="qav-input"
                  value={newAdvance.voucherNumber}
                  onChange={e => setNewAdvance(p => ({ ...p, voucherNumber: e.target.value }))}
                  placeholder="Ej: BOL-009182 / Transf 4891"
                />
              </div>
            </div>

            {/* Fila 2: Descripción y Evidencia */}
            <div className="qav-form-row is-cols-2">
              <div className="qav-field-group">
                <label className="qav-field-label">Descripción / Concepto *</label>
                <input
                  type="text"
                  className="qav-input"
                  value={newAdvance.description}
                  onChange={e => setNewAdvance(p => ({ ...p, description: e.target.value }))}
                  placeholder="Ej: Anticipo del 50% correspondiente a reserva del salón principal..."
                />
              </div>

              <div className="qav-field-group">
                <label className="qav-field-label">Evidencia o Comprobante (Voucher)</label>
                <div className="qav-upload-box">
                  <div className="qav-upload-info" title={advanceEvidenceFile ? advanceEvidenceFile.name : (newAdvance.evidenceName || 'Sin comprobante')}>
                    <UploadCloud size={16} color="#0284c7" />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '240px' }}>
                      {advanceEvidenceFile
                        ? advanceEvidenceFile.name
                        : (newAdvance.evidenceName ? newAdvance.evidenceName : 'Adjuntar comprobante (PDF, JPG, PNG)')}
                    </span>
                    {(advanceEvidenceFile || newAdvance.evidenceName) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setAdvanceEvidenceFile(null);
                          setNewAdvance(p => ({ ...p, evidenceName: '', evidenceDataUrl: '' }));
                          setAdvanceEvidenceInputKey(k => k + 1);
                        }}
                        style={{ border: 'none', background: 'none', color: '#dc2626', cursor: 'pointer', padding: 0, display: 'flex' }}
                        title="Quitar comprobante"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                  <label className="qav-upload-btn" style={{ margin: 0, cursor: 'pointer' }}>
                    Explorar
                    <input
                      key={advanceEvidenceInputKey}
                      type="file"
                      accept="image/*,application/pdf"
                      style={{ display: 'none' }}
                      onChange={e => {
                        const file = e.target.files?.[0] || null;
                        setAdvanceEvidenceFile(file);
                        setNewAdvance(p => ({ ...p, evidenceName: file?.name || p.evidenceName }));
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Fila 3: Responsable / Asesor que aplica el pago */}
            <div className="qav-form-row is-cols-2" style={{ alignItems: 'flex-end', marginBottom: 0 }}>
              <div className="qav-field-group">
                <label className="qav-field-label">Responsable / Asesor que aplica el pago</label>
                <select
                  className="qav-select"
                  value={newAdvance.userId}
                  onChange={e => {
                    const selId = e.target.value;
                    const uObj = crmUsers.find(u => String(u.id) === String(selId));
                    setNewAdvance(p => ({
                      ...p,
                      userId: selId,
                      userName: uObj ? (uObj.name || uObj.fullName) : p.userName
                    }));
                  }}
                >
                  {crmUsers.length > 0 ? (
                    crmUsers.filter(u => u.active !== false).map(u => (
                      <option key={u.id} value={u.id}>{u.name || u.fullName || u.email}</option>
                    ))
                  ) : (
                    <option value={newAdvance.userId || 'system'}>{newAdvance.userName || 'Usuario Actual'}</option>
                  )}
                </select>
              </div>

              {/* Botones de acción del formulario */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="qav-btn-clean" onClick={resetAdvanceForm}>
                  <RotateCcw size={12} />
                  <span>Limpiar formulario</span>
                </button>
                {advanceEditingId && (
                  <button
                    type="button"
                    className="qav-btn-clean"
                    onClick={resetAdvanceForm}
                    style={{ borderColor: '#fca5a5', color: '#dc2626' }}
                  >
                    Cancelar edición
                  </button>
                )}
                <button
                  type="button"
                  className={`qav-btn-submit ${advanceEditingId ? 'is-edit' : ''}`}
                  onClick={handleSaveAdvanceEntry}
                >
                  <Check size={14} strokeWidth={2.5} />
                  <span>{advanceEditingId ? 'Guardar Cambios' : 'Registrar Anticipo'}</span>
                </button>
              </div>
            </div>
            </>
          )}
        </div>

          {/* Tabla: ANTICIPOS APLICADOS AL EVENTO */}
          <div className="qav-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="qav-card-header" style={{ padding: '12px 18px', margin: 0 }}>
              <div className="qav-card-title">
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#16a34a', display: 'inline-block' }} />
                <span>ANTICIPOS APLICADOS AL EVENTO</span>
              </div>
              <div className="qav-card-hint">
                Mostrando {advanceRows.length} registro{advanceRows.length === 1 ? '' : 's'}
              </div>
            </div>

            <div className="qav-table-wrap" style={{ maxHeight: showAdvanceForm ? '280px' : '520px', overflowY: 'auto' }}>
              <table className="qav-table">
                <thead>
                  <tr>
                    <th style={{ width: '120px' }}>FECHA</th>
                    <th style={{ width: '130px' }}>TIPO / FORMA</th>
                    <th style={{ width: '130px' }}>NO. BOLETA / REF</th>
                    <th>DESCRIPCIÓN</th>
                    <th style={{ textAlign: 'right', width: '110px' }}>MONTO</th>
                    <th style={{ textAlign: 'center', width: '70px' }}>EVIDENCIA</th>
                    <th style={{ textAlign: 'center', width: '80px' }}>ACCIONES</th>
                  </tr>
                </thead>
                <tbody>
                  {advanceRows.length > 0 ? (
                    advanceRows.map(adv => (
                      <tr key={adv.id} style={{ background: String(adv.id) === String(advanceEditingId) ? '#f0fdf4' : 'transparent' }}>
                        <td>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>{adv.date || '-'}</div>
                          {adv.createdAt && (
                            <div style={{ fontSize: '10px', color: '#64748b' }}>
                              {new Date(adv.createdAt).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })} hrs
                            </div>
                          )}
                        </td>
                        <td>{renderPaymentTypePill(adv.paymentType)}</td>
                        <td>
                          <span style={{ fontFamily: 'monospace', fontWeight: 750, color: '#0f172a', fontSize: '12px' }}>
                            {adv.voucherNumber || '-'}
                          </span>
                        </td>
                        <td>
                          <div>{adv.description || '-'}</div>
                          {adv.createdByName && (
                            <div style={{ fontSize: '9.5px', color: '#94a3b8', marginTop: '2px' }}>
                              Aplicado por: {adv.createdByName}
                            </div>
                          )}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 800, color: '#0f172a', fontSize: '12.5px' }}>
                          {moneyGT(adv.amount, quote.currency)}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {adv.evidenceDataUrl ? (
                            <button
                              type="button"
                              className="qav-evidence-icon-btn"
                              onClick={() => setPreviewVoucher(adv)}
                              title={adv.evidenceName ? `Comprobante: ${adv.evidenceName} (clic para ver)` : "Comprobante adjunto (clic para ver)"}
                              aria-label="Ver comprobante adjunto"
                            >
                              <ImageIcon size={15} strokeWidth={2.3} />
                            </button>
                          ) : (
                            <span style={{ fontSize: '13px', color: '#cbd5e1', fontWeight: 750 }} title="Sin evidencia adjunta">—</span>
                          )}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                            <button
                              type="button"
                              className="qav-action-btn"
                              onClick={() => {
                                setShowAdvanceForm(true);
                                handleStartEditAdvance(adv.id);
                              }}
                              title="Editar anticipo"
                            >
                              <Pencil size={12} />
                            </button>
                            <button
                              type="button"
                              className="qav-action-btn is-delete"
                              onClick={() => handleDeleteAdvanceEntry(adv.id)}
                              title="Eliminar anticipo"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} style={{ padding: '24px', textAlign: 'center', color: '#94a3b8' }}>
                        Sin anticipos registrados para este evento.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Fila de resumen al pie de la tabla */}
            <div className="qav-table-footer">
              <span style={{ fontWeight: 800, color: '#475569', letterSpacing: '0.3px', textTransform: 'uppercase', fontSize: '11px' }}>
                TOTAL AMORTIZADO EN ANTICIPOS:
              </span>
              <strong style={{ fontSize: '14px', fontWeight: 850, color: '#0f172a' }}>
                {moneyGT(totalAbonado, quote.currency)}
              </strong>
            </div>
          </div>

          {/* Acordeón: Log de Trazabilidad y Auditoría */}
          <div className="qav-accordion">
            <button
              type="button"
              className="qav-accordion-header"
              onClick={() => setShowTraceabilityLogs(prev => !prev)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11.5px', fontWeight: 800, color: '#334155' }}>
                <Clock size={14} color="#0284c7" />
                <span>LOG DE TRAZABILIDAD Y AUDITORÍA DE PAGOS</span>
                <span style={{ background: '#f1f5f9', color: '#475569', borderRadius: '12px', padding: '1px 7px', fontSize: '10px' }}>
                  {advanceLogRows.length} evento{advanceLogRows.length === 1 ? '' : 's'}
                </span>
              </div>
              {showTraceabilityLogs ? <ChevronUp size={16} color="#64748b" /> : <ChevronDown size={16} color="#64748b" />}
            </button>

            {showTraceabilityLogs && (
              <div className="qav-log-wrap" style={{ maxHeight: '220px', overflowY: 'auto', overflowX: 'auto', borderTop: '1px solid #f1f5f9', background: '#fafbfc' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', color: '#64748b', fontSize: '9.5px', textTransform: 'uppercase', letterSpacing: '0.4px', borderBottom: '1px solid #e2e8f0' }}>
                      <th style={{ position: 'sticky', top: 0, zIndex: 5, padding: '7px 10px', textAlign: 'left', background: '#f8fafc', width: '150px' }}>Fecha / Hora</th>
                      <th style={{ position: 'sticky', top: 0, zIndex: 5, padding: '7px 10px', textAlign: 'left', background: '#f8fafc', width: '150px' }}>Usuario</th>
                      <th style={{ position: 'sticky', top: 0, zIndex: 5, padding: '7px 10px', textAlign: 'left', background: '#f8fafc' }}>Movimiento</th>
                    </tr>
                  </thead>
                  <tbody>
                    {advanceLogRows.length > 0 ? (
                      advanceLogRows.map(log => (
                        <tr key={log.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '6px 8px', whiteSpace: 'nowrap', color: '#475569' }}>
                            {log.at ? new Date(log.at).toLocaleString('es-GT') : '-'}
                          </td>
                          <td style={{ padding: '6px 8px', fontWeight: 650, color: '#0f172a' }}>
                            {log.actorName || 'Sistema'}
                          </td>
                          <td style={{ padding: '6px 8px' }}>
                            <span style={{
                              display: 'inline-block',
                              padding: '1px 6px',
                              borderRadius: '4px',
                              fontSize: '9px',
                              fontWeight: 800,
                              marginRight: '6px',
                              textTransform: 'uppercase',
                              background: log.tone === 'added' ? '#dcfce7' : log.tone === 'edited' ? '#dbeafe' : '#fee2e2',
                              color: log.tone === 'added' ? '#15803d' : log.tone === 'edited' ? '#1d4ed8' : '#dc2626'
                            }}>
                              {log.label || (log.tone === 'added' ? 'AGREGADO' : log.tone === 'edited' ? 'MODIFICADO' : 'ELIMINADO')}
                            </span>
                            <span style={{ color: '#334155' }}>{log.change || '-'}</span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={3} style={{ padding: '12px', textAlign: 'center', color: '#94a3b8' }}>
                          Sin movimientos registrados en este evento.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="qav-footer">
          <div className="qav-footer-left">
            <button
              type="button"
              className="qav-pdf-link-btn"
              onClick={handleExportStatementPdf}
            >
              <FileDown size={14} />
              <span>Exportar Estado de Cuenta (PDF)</span>
            </button>
            <span>|</span>
            <span style={{ color: '#94a3b8', fontSize: '11px' }}>EMS v4.2 • Jardines del Lago</span>
          </div>
          <div>
            <button
              type="button"
              className="qav-btn-done"
              onClick={() => {
                resetAdvanceForm();
                if (isInline) {
                  onClose?.();
                } else {
                  setShowAdvancesModal(false);
                }
              }}
            >
              Listo / Cerrar
            </button>
          </div>
        </div>
      </div>
    );
  };
