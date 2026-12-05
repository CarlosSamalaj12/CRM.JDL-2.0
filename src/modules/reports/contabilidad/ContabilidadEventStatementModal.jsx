import { useState, useEffect } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Coins,
  CreditCard,
  Download,
  Edit2,
  Eye,
  FileText,
  Home,
  Hotel,
  Package,
  Plus,
  Printer,
  Star,
  Trash2,
  User,
  Utensils,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { getQuoteFinancialAmounts } from '../components/eventSeriesUtils';
import { computeEventCategoryBreakdown } from './contabilidadCategoryTotals';
import { exportEventStatementExcel } from './contabilidadExportPrint';
import { formatMoney } from './contabilidadUtils';

const CATEGORY_ICONS = {
  alimentosBebidas: Utensils,
  hospedajeJdl: Hotel,
  hospedajeTerceros: Home,
  miscelaneos: Package,
};

export default function ContabilidadEventStatementModal({
  activeEventStatementRow,
  advanceEditingId,
  advanceEvidenceFile,
  advanceEvidenceInputKey,
  advanceForm,
  advanceFormRef,
  handleDeleteAdvanceInModal,
  handleFillPendingBalance,
  handleSaveAdvanceInModal,
  handleStartEditAdvance,
  printEventStatement,
  resetAdvanceForm,
  savingAdvance,
  setActiveEventStatementRow,
  setAdvanceEvidenceFile,
  setAdvanceEvidenceInputKey,
  setAdvanceForm,
  setPreviewVoucher,
  setShowAdvanceForm,
  showAdvanceForm,
  uniqueSellers,
  users,
}) {
  const [exportingEventExcel, setExportingEventExcel] = useState(false);

  useEffect(() => {
    if (!activeEventStatementRow) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setActiveEventStatementRow(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeEventStatementRow, setActiveEventStatementRow]);

  if (!activeEventStatementRow) return null;

  const modalFin = getQuoteFinancialAmounts(
    activeEventStatementRow.quote,
    activeEventStatementRow.exchangeRate
  );
  const effectiveTotal =
    Number(activeEventStatementRow.total) > 0
      ? Number(activeEventStatementRow.total)
      : modalFin.totalGtq;
  const effectiveAdvTotal = Number(activeEventStatementRow.advancesTotal) || 0;
  const effectiveDelta = effectiveTotal - effectiveAdvTotal;
  const effectivePending = Math.max(0, effectiveDelta);
  const effectiveCredit = Math.max(0, -effectiveDelta);
  const effectivePaidNum =
    effectiveTotal > 0
      ? Math.min(100, (effectiveAdvTotal / effectiveTotal) * 100)
      : effectiveAdvTotal > 0
        ? 100
        : 0;
  const effectivePaidPct = effectivePaidNum.toFixed(1);
  const rawUsdTotal = Number(activeEventStatementRow.rawTotal || modalFin.rawTotal || 0);

  const breakdown = computeEventCategoryBreakdown(activeEventStatementRow.quote, {
    fallbackTotalGtq: effectiveTotal,
    fallbackExchangeRate: activeEventStatementRow.exchangeRate,
    eventDate: activeEventStatementRow.eventDate,
  });

  const hasAnyItems = breakdown.sections.some((s) => s.items.length > 0);
  const advances = Array.isArray(activeEventStatementRow.advances)
    ? activeEventStatementRow.advances
    : [];

  const handleOpenNewAdvanceForm = () => {
    if (showAdvanceForm && !advanceEditingId) {
      setShowAdvanceForm(false);
      resetAdvanceForm();
      return;
    }
    resetAdvanceForm();
    setShowAdvanceForm(true);
    setTimeout(() => {
      advanceFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  };

  const handleQuickSaldarFromSidebar = () => {
    resetAdvanceForm();
    setShowAdvanceForm(true);
    handleFillPendingBalance();
    setTimeout(() => {
      advanceFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  };

  const handleExportSingleExcel = async () => {
    if (exportingEventExcel) return;
    setExportingEventExcel(true);
    try {
      await exportEventStatementExcel(activeEventStatementRow);
    } finally {
      setExportingEventExcel(false);
    }
  };

  return (
    <div className="ces-page" role="region" aria-label="Estado de Cuenta Formal del Evento">
      {/* ── Barra Superior Fija Pantalla Completa (Stitch MCP) ── */}
      <header className="ces-topbar no-print">
        <div className="ces-topbar-left">
          <button
            type="button"
            className="reports-btn-back"
            onClick={() => setActiveEventStatementRow(null)}
            title="Volver a la cartera contable (Esc)"
          >
            <ArrowLeft size={16} strokeWidth={2.2} />
            <span>Volver a Cartera</span>
          </button>

          <div className="ces-brand-badge">
            <img
              src="/Oficial_JDL_acua.png"
              alt="JDL"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          </div>

          <div style={{ minWidth: 0 }}>
            <div className="ces-topbar-eyebrow">Jardines del Lago · Contabilidad</div>
            <h1 className="ces-topbar-title">Estado de Cuenta Formal del Evento</h1>
          </div>

          <span className="ces-folio-pill">
            <FileText size={12} />
            <span>
              Folio: {activeEventStatementRow.folio || activeEventStatementRow.refId} ·{' '}
              {activeEventStatementRow.name}
            </span>
          </span>
        </div>

        <div className="ces-topbar-actions">
          <button
            type="button"
            className="ces-btn-primary"
            onClick={handleOpenNewAdvanceForm}
            title="Registrar un nuevo abono o pago"
          >
            <Plus size={15} strokeWidth={2.4} />
            <span>Registrar Pago</span>
          </button>

          <button
            type="button"
            className="ces-btn-excel"
            onClick={handleExportSingleExcel}
            disabled={exportingEventExcel}
            title="Exportar Estado de Cuenta y totales por categoría a Excel"
          >
            <Download size={14} strokeWidth={2.2} />
            <span>{exportingEventExcel ? 'Exportando...' : 'Exportar Excel'}</span>
          </button>

          <button
            type="button"
            className="ces-btn-outline"
            onClick={() => printEventStatement(activeEventStatementRow)}
            title="Imprimir o guardar como PDF"
          >
            <Printer size={14} strokeWidth={2.1} />
            <span>Imprimir / PDF</span>
          </button>
        </div>
      </header>

      {/* ── Cuerpo Principal a Pantalla Completa ── */}
      <div className="ces-body">
        {/* 4 Tarjetas KPI Financieras */}
        <section className="ces-kpi-grid">
          <article className="ces-kpi-card">
            <div className="ces-kpi-head">
              <span className="ces-kpi-label">Total Contratado</span>
              <span className="ces-kpi-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>
                <Wallet size={17} />
              </span>
            </div>
            <div className="ces-kpi-value ces-tabular">{formatMoney(effectiveTotal)}</div>
            <div className="ces-kpi-sub ces-tabular">
              {activeEventStatementRow.isUsd
                ? `$${rawUsdTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD (TC Q ${Number(activeEventStatementRow.exchangeRate || 7.75).toFixed(2)})`
                : `${breakdown.itemCount} ${breakdown.itemCount === 1 ? 'servicio contratado' : 'servicios contratados'}`}
            </div>
          </article>

          <article className="ces-kpi-card">
            <div className="ces-kpi-head">
              <span className="ces-kpi-label">Total Abonado</span>
              <span className="ces-kpi-icon" style={{ background: '#ecfdf5', color: '#059669' }}>
                <CheckCircle2 size={17} />
              </span>
            </div>
            <div className="ces-kpi-value ces-tabular" style={{ color: '#059669' }}>
              {formatMoney(effectiveAdvTotal)}
            </div>
            <div className="ces-kpi-sub ces-tabular" style={{ color: '#059669' }}>
              {effectivePaidPct}% pagado ({advances.length}{' '}
              {advances.length === 1 ? 'abono' : 'abonos'})
            </div>
          </article>

          <article className="ces-kpi-card">
            <div className="ces-kpi-head">
              <span className="ces-kpi-label">Saldo Pendiente</span>
              <span
                className="ces-kpi-icon"
                style={{
                  background: effectivePending > 0 ? '#fef2f2' : '#ecfdf5',
                  color: effectivePending > 0 ? '#dc2626' : '#059669',
                }}
              >
                <AlertCircle size={17} />
              </span>
            </div>
            <div
              className="ces-kpi-value ces-tabular"
              style={{ color: effectivePending > 0 ? '#dc2626' : '#059669' }}
            >
              {formatMoney(effectivePending)}
            </div>
            <div
              className="ces-kpi-sub"
              style={{ color: effectivePending > 0 ? '#dc2626' : '#059669' }}
            >
              {effectivePending > 0 ? 'Por cancelar' : 'Evento al día'}
            </div>
          </article>

          <article className="ces-kpi-card">
            <div className="ces-kpi-head">
              <span className="ces-kpi-label">Saldo a Favor</span>
              <span className="ces-kpi-icon" style={{ background: '#f5f3ff', color: '#7c3aed' }}>
                <Coins size={17} />
              </span>
            </div>
            <div className="ces-kpi-value ces-tabular" style={{ color: '#7c3aed' }}>
              {formatMoney(effectiveCredit)}
            </div>
            <div className="ces-kpi-sub" style={{ color: '#7c3aed' }}>
              Disponible
            </div>
          </article>
        </section>

        {/* Workspace 2 Columnas (70% Principal / 30% Panel Lateral Fijo) */}
        <div className="ces-workspace-grid">
          {/* ── COLUMNA PRINCIPAL (70%) ── */}
          <div className="ces-main-col">
            {/* Información General del Evento */}
            <section className="ces-card">
              <div className="ces-card-head">
                <div>
                  <span className="ces-card-eyebrow">Datos Generales</span>
                  <h2 className="ces-card-title">Información General del Evento</h2>
                </div>
                <span style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>
                  Emisión:{' '}
                  {new Date().toLocaleDateString('es-GT', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })}
                </span>
              </div>

              <div className="ces-meta-grid">
                <div className="ces-meta-item">
                  <span className="ces-meta-label">Institución / Cliente</span>
                  <span className="ces-meta-value">
                    {activeEventStatementRow.companyName || activeEventStatementRow.clientName || 'Cliente Particular'}
                  </span>
                </div>
                <div className="ces-meta-item">
                  <span className="ces-meta-label">Nombre del Evento</span>
                  <span className="ces-meta-value">{activeEventStatementRow.name}</span>
                </div>
                <div className="ces-meta-item">
                  <span className="ces-meta-label">Salón Asignado</span>
                  <span className="ces-meta-value">
                    {activeEventStatementRow.salonesLabel || activeEventStatementRow.salon || 'Sin salón'}
                  </span>
                </div>
                <div className="ces-meta-item">
                  <span className="ces-meta-label">Asistentes (PAX)</span>
                  <span className="ces-meta-value ces-tabular">
                    {activeEventStatementRow.pax || 0} personas
                  </span>
                </div>
                <div className="ces-meta-item">
                  <span className="ces-meta-label">Fecha del Evento</span>
                  <span className="ces-meta-value ces-tabular">{activeEventStatementRow.eventDate || '-'}</span>
                </div>
                <div className="ces-meta-item">
                  <span className="ces-meta-label">Horario</span>
                  <span className="ces-meta-value ces-tabular">
                    {activeEventStatementRow.startTime || '-'} a {activeEventStatementRow.endTime || '-'}
                  </span>
                </div>
                <div className="ces-meta-item">
                  <span className="ces-meta-label">Ejecutivo Responsable</span>
                  <span className="ces-meta-value">{activeEventStatementRow.userName || 'Sin asignar'}</span>
                </div>
                <div className="ces-meta-item">
                  <span className="ces-meta-label">Teléfono de Contacto</span>
                  <span className="ces-meta-value ces-tabular">
                    {activeEventStatementRow.managerPhone || 'S/N'}
                  </span>
                </div>
              </div>

              {modalFin.hasTip && modalFin.tipGtq > 0 && (
                <div className="ces-tip-banner">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <Star size={14} color="#059669" />
                    <strong>Propina: {formatMoney(modalFin.tipGtq)}</strong>
                    <span style={{ fontSize: '11px', color: '#047857' }}>
                      (Total a liquidar por cliente: {formatMoney(modalFin.clientTotalGtq)})
                    </span>
                  </div>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: '#047857' }}>
                    Asignado a colaboradores (no computable en metas ni ingresos de empresa)
                  </span>
                </div>
              )}
            </section>

            {/* Desglose de Servicios por Categoría */}
            <section className="ces-card">
              <div className="ces-card-head">
                <div>
                  <span className="ces-card-eyebrow">Servicios Contratados</span>
                  <h2 className="ces-card-title">Desglose de Servicios por Categoría</h2>
                </div>
                {breakdown.discountGtq > 0.01 && (
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 800,
                      color: '#b45309',
                      background: '#fffbeb',
                      border: '1px solid #fde68a',
                      borderRadius: '999px',
                      padding: '3px 10px',
                    }}
                  >
                    Descuento aplicado: -{formatMoney(breakdown.discountGtq)} (prorrateado)
                  </span>
                )}
              </div>

              {!hasAnyItems ? (
                <div
                  style={{
                    padding: '24px',
                    textAlign: 'center',
                    color: '#64748b',
                    background: '#f8fafc',
                    borderRadius: '10px',
                    border: '1px dashed #cbd5e1',
                    fontSize: '13px',
                  }}
                >
                  No hay ítems desglosados en esta cotización. El monto global contratado es{' '}
                  <strong>{formatMoney(effectiveTotal)}</strong>.
                </div>
              ) : (
                breakdown.sections.map((sec) => {
                  if (!sec.items.length) return null;
                  const SecIcon = CATEGORY_ICONS[sec.key] || Package;
                  return (
                    <div key={sec.key} className="ces-cat-section">
                      <div
                        className="ces-cat-section-head"
                        style={{ '--cat-color': sec.color }}
                      >
                        <div className="ces-cat-section-title">
                          <SecIcon size={15} color={sec.color} />
                          <span>{sec.title}</span>
                          <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>
                            ({sec.items.length} {sec.items.length === 1 ? 'servicio' : 'servicios'})
                          </span>
                        </div>
                        <span className="ces-cat-subtotal-pill ces-tabular">
                          Subtotal Neto: {formatMoney(sec.subtotalGtq)}
                        </span>
                      </div>

                      {/* Tabla Desktop */}
                      <div className="ces-table-wrap">
                        <table className="ces-table">
                          <thead>
                            <tr>
                              <th>Descripción del Servicio</th>
                              <th style={{ textAlign: 'center', width: '96px' }}>Fecha</th>
                              <th style={{ textAlign: 'center', width: '68px' }}>Cant.</th>
                              <th style={{ textAlign: 'right', width: '120px' }}>Precio Unit.</th>
                              <th style={{ textAlign: 'right', width: '130px' }}>Monto Neto GTQ</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sec.items.map((it, idx) => (
                              <tr key={idx}>
                                <td>
                                  <strong style={{ color: '#0f172a' }}>{it.name}</strong>
                                  {it.notes && (
                                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                                      {it.notes}
                                    </div>
                                  )}
                                </td>
                                <td style={{ textAlign: 'center', color: '#64748b', whiteSpace: 'nowrap' }} className="ces-tabular">
                                  {it.serviceDate || activeEventStatementRow.eventDate || '-'}
                                </td>
                                <td style={{ textAlign: 'center', fontWeight: 700 }} className="ces-tabular">
                                  {it.qty}
                                </td>
                                <td style={{ textAlign: 'right', color: '#64748b', whiteSpace: 'nowrap' }} className="ces-tabular">
                                  {formatMoney(it.unitPriceGtq)}
                                </td>
                                <td style={{ textAlign: 'right', fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap' }} className="ces-tabular">
                                  {formatMoney(it.netGtq)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Tarjetas Móvil (<= 768px) */}
                      <div className="ces-mobile-list">
                        {sec.items.map((it, idx) => (
                          <div key={idx} className="ces-mobile-item-card">
                            <div style={{ fontWeight: 800, fontSize: '12.5px', color: '#0f172a' }}>
                              {it.name}
                            </div>
                            {it.notes && (
                              <div style={{ fontSize: '11px', color: '#64748b' }}>{it.notes}</div>
                            )}
                            <div className="ces-mobile-item-row">
                              <span style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }} className="ces-tabular">
                                {it.qty} × {formatMoney(it.unitPriceGtq)}
                              </span>
                              <strong style={{ fontSize: '13.5px', color: '#0f172a' }} className="ces-tabular">
                                {formatMoney(it.netGtq)}
                              </strong>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </section>

            {/* Historial Cronológico de Abonos y Formulario de Pagos */}
            <section className="ces-card">
              <div className="ces-card-head">
                <div>
                  <span className="ces-card-eyebrow">Control de Cobros</span>
                  <h2 className="ces-card-title">
                    <CreditCard size={16} color="#059669" />
                    <span>Historial Cronológico de Abonos / Anticipos ({advances.length})</span>
                  </h2>
                </div>

                <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`acct-btn-toggle-form ${showAdvanceForm && !advanceEditingId ? 'is-open' : 'is-closed'}`}
                    onClick={handleOpenNewAdvanceForm}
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

              {/* Formulario interactivo para aplicar/editar pagos */}
              {showAdvanceForm && (
                <div ref={advanceFormRef} className="ces-advance-form no-print">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '8px',
                      borderBottom: '1px solid #e2e8f0',
                      paddingBottom: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <Coins size={16} color="#0284c7" />
                      <strong style={{ fontSize: '13px', color: '#0f172a' }}>
                        {advanceEditingId
                          ? 'Editando Abono Registrado'
                          : 'Registrar Pago / Abono al Evento'}
                      </strong>
                      {advanceEditingId && (
                        <span
                          style={{
                            fontSize: '10.5px',
                            background: '#fef3c7',
                            color: '#92400e',
                            border: '1px solid #fde68a',
                            padding: '2px 8px',
                            borderRadius: '6px',
                            fontWeight: 800,
                          }}
                        >
                          Modo Edición
                        </span>
                      )}
                      {activeEventStatementRow.isUsd && (
                        <span
                          style={{
                            fontSize: '10.5px',
                            background: '#e0f2fe',
                            color: '#0369a1',
                            padding: '2px 8px',
                            borderRadius: '6px',
                            fontWeight: 700,
                          }}
                        >
                          Cotización en USD (TC: Q {activeEventStatementRow.exchangeRate || 1})
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      {effectivePending > 0 && !advanceEditingId && (
                        <button
                          type="button"
                          className="acct-btn-saldar"
                          onClick={handleFillPendingBalance}
                          title="Llenar con el monto exacto pendiente por cancelar"
                        >
                          <Zap size={13} />
                          <span>Saldar Pendiente: {formatMoney(effectivePending)}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        className="acct-btn-cancel-form"
                        onClick={() => {
                          resetAdvanceForm();
                          setShowAdvanceForm(false);
                        }}
                      >
                        <X size={13} />
                        <span>{advanceEditingId ? 'Cancelar Edición' : 'Cancelar'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="ces-form-grid-4">
                    <div>
                      <label className="ces-field-label">
                        Monto {activeEventStatementRow.isUsd ? '(USD $)' : '(GTQ Q)'} *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder="0.00"
                        value={advanceForm.amount ?? ''}
                        onChange={(e) =>
                          setAdvanceForm((prev) => ({ ...prev, amount: e.target.value }))
                        }
                        className="ces-field-input"
                      />
                    </div>

                    <div>
                      <label className="ces-field-label">Fecha del Abono *</label>
                      <input
                        type="date"
                        value={advanceForm.date ?? ''}
                        onChange={(e) =>
                          setAdvanceForm((prev) => ({ ...prev, date: e.target.value }))
                        }
                        className="ces-field-input"
                      />
                    </div>

                    <div>
                      <label className="ces-field-label">Forma de Pago *</label>
                      <select
                        value={advanceForm.paymentType ?? 'Transferencia'}
                        onChange={(e) =>
                          setAdvanceForm((prev) => ({ ...prev, paymentType: e.target.value }))
                        }
                        className="ces-field-input"
                      >
                        <option value="Transferencia">Transferencia Bancaria</option>
                        <option value="Depósito">Depósito Bancario</option>
                        <option value="Cheque">Cheque</option>
                        <option value="Tarjeta">Tarjeta de Crédito / Débito</option>
                        <option value="Efectivo">Efectivo</option>
                      </select>
                    </div>

                    <div>
                      <label className="ces-field-label">
                        No. Boleta / Ref. {advanceForm.paymentType !== 'Efectivo' ? '*' : '(opcional)'}
                      </label>
                      <input
                        type="text"
                        placeholder="Ej. TRANSF-98234, DEP-1200"
                        value={advanceForm.voucherNumber ?? ''}
                        onChange={(e) =>
                          setAdvanceForm((prev) => ({ ...prev, voucherNumber: e.target.value }))
                        }
                        className="ces-field-input"
                      />
                    </div>
                  </div>

                  <div className="ces-form-grid-bottom">
                    <div>
                      <label className="ces-field-label">Concepto / Descripción del Pago *</label>
                      <input
                        type="text"
                        placeholder="Ej. Anticipo reserva, cancelación de saldo, finiquito..."
                        value={advanceForm.description ?? ''}
                        onChange={(e) =>
                          setAdvanceForm((prev) => ({ ...prev, description: e.target.value }))
                        }
                        className="ces-field-input"
                      />
                    </div>

                    <div>
                      <label className="ces-field-label">Usuario *</label>
                      <select
                        value={advanceForm.userId ?? ''}
                        onChange={(e) => {
                          const selectedId = e.target.value;
                          const matchedUser =
                            (users || []).find((u) => String(u.id) === String(selectedId)) ||
                            (uniqueSellers || []).find((u) => String(u.id) === String(selectedId));
                          const selectedName =
                            matchedUser?.fullName ||
                            matchedUser?.name ||
                            e.target.selectedOptions?.[0]?.text ||
                            '';
                          setAdvanceForm((prev) => ({
                            ...prev,
                            userId: selectedId,
                            userName: selectedName,
                          }));
                        }}
                        className="ces-field-input"
                      >
                        {advanceForm.userId &&
                          !users?.some((u) => String(u.id) === String(advanceForm.userId)) && (
                            <option value={advanceForm.userId}>
                              {advanceForm.userName || 'Usuario Actual'}
                            </option>
                          )}
                        {users && users.length > 0 ? (
                          users.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.fullName || u.name} {u.role ? `(${u.role})` : ''}
                            </option>
                          ))
                        ) : (
                          <option value={advanceForm.userId || '1'}>
                            {advanceForm.userName || 'Usuario'}
                          </option>
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="ces-field-label">Comprobante / Boleta (Imagen o PDF)</label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <input
                          key={advanceEvidenceInputKey}
                          type="file"
                          accept="image/*,.pdf"
                          onChange={(e) => {
                            const file = e.target.files?.[0] || null;
                            setAdvanceEvidenceFile(file);
                          }}
                          className="ces-field-input"
                          style={{ padding: '6px 8px', fontSize: '11px' }}
                        />
                        {(advanceEvidenceFile || advanceForm.evidenceName) && (
                          <button
                            type="button"
                            className="acct-btn-clear-file"
                            onClick={() => {
                              setAdvanceEvidenceFile(null);
                              setAdvanceEvidenceInputKey((k) => k + 1);
                              setAdvanceForm((prev) => ({ ...prev, evidenceName: '' }));
                            }}
                            title="Quitar archivo seleccionado"
                          >
                            <X size={16} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <button
                        type="button"
                        disabled={savingAdvance}
                        onClick={handleSaveAdvanceInModal}
                        className={`acct-btn-submit-advance ${advanceEditingId ? 'is-edit' : 'is-create'}`}
                        style={{ width: '100%' }}
                      >
                        <Check size={15} strokeWidth={2.5} />
                        <span>
                          {savingAdvance
                            ? 'Guardando...'
                            : advanceEditingId
                              ? 'Actualizar Abono'
                              : 'Guardar Pago'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Tabla Desktop de Abonos */}
              <div className="ces-table-wrap" style={{ border: '1px solid #e2e8f0', borderRadius: '10px' }}>
                <table className="ces-table">
                  <thead>
                    <tr>
                      <th style={{ width: '36px' }}>#</th>
                      <th style={{ width: '96px' }}>Fecha</th>
                      <th style={{ width: '115px' }}>Forma Pago</th>
                      <th style={{ width: '125px' }}>No. Boleta / Ref</th>
                      <th>Concepto</th>
                      <th style={{ width: '140px' }}>Usuario</th>
                      <th style={{ textAlign: 'right', width: '120px' }}>Monto</th>
                      <th style={{ textAlign: 'center', width: '96px' }}>Comprobante</th>
                      <th className="no-print" style={{ textAlign: 'center', width: '128px' }}>
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {advances.length === 0 ? (
                      <tr>
                        <td colSpan={9} style={{ padding: '24px', textAlign: 'center', color: '#94a3b8' }}>
                          No hay abonos registrados para este evento.
                        </td>
                      </tr>
                    ) : (
                      advances.map((adv, idx) => {
                        const appliedByName =
                          adv.createdByName ||
                          adv.userName ||
                          (adv.createdByUserId &&
                            users?.find((u) => String(u.id) === String(adv.createdByUserId))?.name) ||
                          activeEventStatementRow.userName ||
                          'Sistema';
                        return (
                          <tr key={adv.id || idx}>
                            <td style={{ color: '#64748b' }}>{idx + 1}</td>
                            <td style={{ fontWeight: 600 }} className="ces-tabular">
                              {adv.date || '-'}
                            </td>
                            <td style={{ fontWeight: 700, color: '#0f172a' }}>{adv.paymentType}</td>
                            <td style={{ fontWeight: 800, color: '#0284c7' }}>
                              {adv.voucherNumber || 'S/N'}
                            </td>
                            <td style={{ color: '#475569' }}>{adv.description || '-'}</td>
                            <td>
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  background: '#f1f5f9',
                                  padding: '2px 8px',
                                  borderRadius: '6px',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  color: '#1e293b',
                                }}
                              >
                                <User size={12} color="#0284c7" />
                                <span>{appliedByName}</span>
                              </span>
                            </td>
                            <td
                              style={{ textAlign: 'right', fontWeight: 800, color: '#059669' }}
                              className="ces-tabular"
                            >
                              {formatMoney(adv.amount)}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              {adv.evidenceDataUrl ? (
                                <button
                                  type="button"
                                  className="acct-btn-row-action is-voucher"
                                  onClick={() => setPreviewVoucher(adv)}
                                  title="Ver boleta de pago"
                                >
                                  <Eye size={12} />
                                  <span>Ver Boleta</span>
                                </button>
                              ) : (
                                <span style={{ color: '#cbd5e1', fontSize: '10.5px' }}>Sin adjunto</span>
                              )}
                            </td>
                            <td className="no-print" style={{ textAlign: 'center' }}>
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

              {/* Tarjetas Móvil de Abonos */}
              <div className="ces-mobile-list" style={{ padding: 0 }}>
                {advances.length === 0 ? (
                  <div style={{ padding: '18px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                    No hay abonos registrados para este evento.
                  </div>
                ) : (
                  advances.map((adv, idx) => (
                    <div key={adv.id || idx} className="ces-mobile-item-card">
                      <div className="ces-mobile-item-row">
                        <strong style={{ color: '#0f172a', fontSize: '12.5px' }}>
                          {adv.paymentType} · {adv.voucherNumber || 'S/N'}
                        </strong>
                        <strong style={{ color: '#059669', fontSize: '14px' }} className="ces-tabular">
                          {formatMoney(adv.amount)}
                        </strong>
                      </div>
                      <div style={{ fontSize: '11.5px', color: '#475569' }}>
                        {adv.date || '-'} · {adv.description || 'Sin concepto'}
                      </div>
                      <div className="ces-mobile-item-row" style={{ paddingTop: '6px', borderTop: '1px solid #f1f5f9' }}>
                        {adv.evidenceDataUrl ? (
                          <button
                            type="button"
                            className="acct-btn-row-action is-voucher"
                            onClick={() => setPreviewVoucher(adv)}
                          >
                            <Eye size={12} />
                            <span>Ver Boleta</span>
                          </button>
                        ) : (
                          <span style={{ fontSize: '11px', color: '#94a3b8' }}>Sin adjunto</span>
                        )}
                        <div style={{ display: 'inline-flex', gap: '6px' }}>
                          <button
                            type="button"
                            className="acct-btn-row-action is-edit"
                            onClick={() => handleStartEditAdvance(adv)}
                          >
                            <Edit2 size={11} />
                            <span>Editar</span>
                          </button>
                          <button
                            type="button"
                            className="acct-btn-row-action is-delete"
                            onClick={() => handleDeleteAdvanceInModal(adv.id)}
                          >
                            <Trash2 size={11} />
                            <span>Eliminar</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Bloque de Firmas Formales */}
            <section className="ces-card">
              <div className="ces-signatures-grid">
                <div className="ces-sig-box">
                  <div className="ces-sig-line" />
                  <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#0f172a' }}>
                    DEPARTAMENTO DE CONTABILIDAD
                  </div>
                  <div style={{ fontSize: '10.5px', color: '#64748b' }}>Jardines del Lago S.A.</div>
                </div>
                <div className="ces-sig-box">
                  <div className="ces-sig-line" />
                  <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#0f172a' }}>
                    {activeEventStatementRow.companyName || activeEventStatementRow.clientName || 'CLIENTE / INSTITUCIÓN'}
                  </div>
                  <div style={{ fontSize: '10.5px', color: '#64748b' }}>Firma y Sello de Conformidad</div>
                </div>
              </div>
            </section>
          </div>

          {/* ── PANEL LATERAL FIJO (30%) ── */}
          <aside className="ces-sidebar-col">
            {/* Resumen de Totales por Categoría */}
            <section className="ces-card">
              <div className="ces-card-head">
                <div>
                  <span className="ces-card-eyebrow">Desglose Contable</span>
                  <h2 className="ces-card-title">Resumen por Categoría</h2>
                </div>
              </div>

              <div className="ces-sidebar-cats">
                {breakdown.sections.map((sec) => (
                  <div key={sec.key} className="ces-sidebar-cat-row">
                    <div className="ces-sidebar-cat-top">
                      <span className="ces-sidebar-cat-name">
                        <span className="ces-sidebar-cat-dot" style={{ background: sec.color }} />
                        <span>{sec.title}</span>
                      </span>
                      <span className="ces-sidebar-cat-val ces-tabular">
                        {formatMoney(sec.subtotalGtq)}
                      </span>
                    </div>
                    <div className="ces-bar-track">
                      <div
                        className="ces-bar-fill"
                        style={{
                          width: `${sec.subtotalGtq > 0 ? Math.max(3, sec.pct) : 0}%`,
                          background: sec.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="ces-sidebar-total">
                <span>Total Contratado</span>
                <span className="ces-tabular">{formatMoney(effectiveTotal)}</span>
              </div>
            </section>

            {/* Progreso de Cobranza */}
            <section className="ces-card">
              <div className="ces-card-head">
                <div>
                  <span className="ces-card-eyebrow">Estado de Pago</span>
                  <h2 className="ces-card-title">Progreso de Cobranza</h2>
                </div>
                <strong
                  className="ces-tabular"
                  style={{ fontSize: '14px', color: effectivePending > 0 ? '#0284c7' : '#059669' }}
                >
                  {effectivePaidPct}%
                </strong>
              </div>

              <div className="ces-progress-bar-lg">
                <div
                  className="ces-progress-fill-lg"
                  style={{ width: `${Math.max(0, Math.min(100, effectivePaidNum))}%` }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#475569' }}>
                <span>Abonado: <strong className="ces-tabular" style={{ color: '#059669' }}>{formatMoney(effectiveAdvTotal)}</strong></span>
                <span>Pendiente: <strong className="ces-tabular" style={{ color: effectivePending > 0 ? '#dc2626' : '#059669' }}>{formatMoney(effectivePending)}</strong></span>
              </div>

              {effectivePending > 0 ? (
                <button
                  type="button"
                  className="ces-btn-saldar-full no-print"
                  onClick={handleQuickSaldarFromSidebar}
                >
                  <Zap size={15} />
                  <span>Saldar Pendiente: {formatMoney(effectivePending)}</span>
                </button>
              ) : (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '9px 12px',
                    borderRadius: '9px',
                    background: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    color: '#047857',
                    fontSize: '12px',
                    fontWeight: 800,
                  }}
                >
                  <CheckCircle2 size={15} />
                  <span>Evento totalmente al día / cancelado</span>
                </div>
              )}
            </section>

            {/* Cuentas Bancarias Autorizadas */}
            <section className="ces-card">
              <div className="ces-card-head">
                <div>
                  <span className="ces-card-eyebrow">Información Bancaria</span>
                  <h2 className="ces-card-title">
                    <Building2 size={15} color="#0284c7" />
                    <span>Cuentas Autorizadas</span>
                  </h2>
                </div>
              </div>

              <div className="ces-bank-item">
                <strong>Banco Industrial (Monetaria GTQ)</strong>
                <div>No. 004-002345-1 · Jardines del Lago S.A.</div>
              </div>

              <div className="ces-bank-item">
                <strong>BAC Credomatic (Monetaria GTQ)</strong>
                <div>No. 90-123456-7 · Jardines del Lago S.A.</div>
              </div>

              <div style={{ fontSize: '11px', color: '#64748b', lineHeight: 1.4 }}>
                Enviar copia de la boleta de pago o transferencia indicando el Folio / Código de cotización.
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
