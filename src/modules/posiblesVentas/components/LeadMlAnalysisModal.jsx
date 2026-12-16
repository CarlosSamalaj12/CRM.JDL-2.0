import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles,
  X,
  TrendingUp,
  AlertTriangle,
  Copy,
  Check,
  MessageCircle,
  RefreshCw,
  Target,
  Clock,
  Loader2,
  Award,
  ExternalLink,
  FilePlus2,
  BellRing,
} from 'lucide-react';

function getPriorityStyle(priority) {
  switch (priority) {
    case 'alta':
      return {
        label: 'Probabilidad Alta',
        color: '#007a64',
        bg: '#ecfdf5',
        border: '#a7f3d0',
        bar: 'linear-gradient(90deg, #10b981, #007a64)',
      };
    case 'media':
      return {
        label: 'Probabilidad Media',
        color: '#b45309',
        bg: '#fffbeb',
        border: '#fde68a',
        bar: 'linear-gradient(90deg, #f59e0b, #d97706)',
      };
    case 'riesgo':
      return {
        label: 'En Riesgo',
        color: '#dc2626',
        bg: '#fef2f2',
        border: '#fecaca',
        bar: 'linear-gradient(90deg, #ef4444, #dc2626)',
      };
    default:
      return {
        label: 'Cerrada',
        color: '#475569',
        bg: '#f1f5f9',
        border: '#cbd5e1',
        bar: 'linear-gradient(90deg, #64748b, #475569)',
      };
  }
}

function buildWhatsAppUrl(phone, text) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 7) return null;
  const full = digits.length === 8 ? `502${digits}` : digits;
  return `https://wa.me/${full}?text=${encodeURIComponent(text || '')}`;
}

export default function LeadMlAnalysisModal({
  isOpen,
  lead,
  analysis,
  loading,
  onClose,
  onRecalculate,
  onOpenReservation,
  onCreateQuote,
}) {
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setDraft(analysis?.whatsappDraft || '');
    setCopied(false);
  }, [analysis?.leadId, analysis?.whatsappDraft]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !lead) return null;

  const pStyle = getPriorityStyle(analysis?.priority);
  const waUrl = buildWhatsAppUrl(lead.telefono, draft);
  const steps = Array.isArray(analysis?.actionPlan) && analysis.actionPlan.length > 0
    ? analysis.actionPlan
    : (analysis?.tactics || []).map((t, idx) => ({
        step: idx + 1,
        title: `Paso ${idx + 1}`,
        timeframe: idx === 0 ? 'Hoy' : idx === 1 ? 'Mañana' : 'En 72 horas',
        channel: 'Seguimiento',
        detail: t,
        ctaType: null,
      }));

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback silencioso
    }
  };

  const renderStepCta = (ctaType) => {
    if (ctaType === 'open_reservation' && lead.eventoId && onOpenReservation) {
      return (
        <button
          type="button"
          className="pv-ml-btn-secondary"
          onClick={() => { onClose?.(); onOpenReservation(lead); }}
          style={{ height: '28px', padding: '0 10px', fontSize: '11.5px' }}
        >
          <ExternalLink size={12} />
          Abrir Reserva
        </button>
      );
    }
    if (ctaType === 'create_quote' && onCreateQuote) {
      return (
        <button
          type="button"
          className="pv-ml-btn-primary"
          onClick={() => { onClose?.(); onCreateQuote(lead); }}
          style={{ height: '28px', padding: '0 10px', fontSize: '11.5px' }}
        >
          <FilePlus2 size={12} />
          Crear Cotización
        </button>
      );
    }
    if (ctaType === 'whatsapp' && waUrl) {
      return (
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="pv-ml-btn-primary"
          style={{ height: '28px', padding: '0 10px', fontSize: '11.5px' }}
        >
          <MessageCircle size={12} />
          Enviar WhatsApp
        </a>
      );
    }
    return null;
  };

  return createPortal(
    <div
      className="pv-ml-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Análisis Predictivo y Plan de Cierre ML"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="pv-ml-dialog">
        {/* 1. Encabezado blanco limpio (Stitch MCP) con botón X circular blindado */}
        <div className="pv-ml-header">
          <div className="pv-ml-header-left">
            <div className="pv-ml-header-icon">
              <Sparkles size={18} strokeWidth={2.2} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h2 className="pv-ml-title">
                Plan de Cierre ML · {lead.nombreCliente}
              </h2>
              <div className="pv-ml-subtitle-row">
                <span className="pv-ml-meta-pill">
                  {analysis?.modelMeta?.mode === 'logistic_regression' ? 'Regresión Logística' : 'Modelo Híbrido Local'}
                  {analysis?.modelMeta ? ` · ${analysis.modelMeta.trainedSamples} cierres históricos` : ''}
                </span>
                {lead.salones?.length > 0 && (
                  <span style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>
                    {lead.salones.join(', ')}{lead.pax ? ` · ${lead.pax} PAX` : ''}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="pv-ml-close-btn"
            onClick={onClose}
            aria-label="Cerrar análisis"
            title="Cerrar"
          >
            <X size={16} strokeWidth={2.4} />
          </button>
        </div>

        {/* Cuerpo */}
        <div className="pv-ml-body">
          {loading || !analysis ? (
            <div style={{ textAlign: 'center', padding: '48px 16px', color: '#64748b' }}>
              <Loader2 size={30} style={{ animation: 'spin 1s linear infinite', color: '#4f46e5', marginBottom: '10px' }} />
              <div style={{ fontSize: '14.5px', fontWeight: 800, color: '#0f172a' }}>
                Analizando cotización, notas, recordatorios e historial de cierres...
              </div>
              <div style={{ fontSize: '12px', marginTop: '4px' }}>
                Construyendo tu plan paso a paso personalizado con Machine Learning local
              </div>
            </div>
          ) : (
            <>
              {/* 2. Resumen Bento Superior (2 columnas) */}
              <div className="pv-ml-bento-top">
                <div className="pv-ml-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
                  <div>
                    <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Probabilidad estimada de cierre
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '6px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '34px', fontWeight: 900, color: pStyle.color, lineHeight: 1 }}>
                        {analysis.winProbability}%
                      </span>
                      <span
                        style={{
                          fontSize: '11.5px',
                          fontWeight: 800,
                          color: pStyle.color,
                          background: pStyle.bg,
                          border: `1px solid ${pStyle.border}`,
                          padding: '3px 10px',
                          borderRadius: '9999px',
                        }}
                      >
                        {pStyle.label}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div style={{ height: '9px', background: '#e2e8f0', borderRadius: '9999px', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${Math.max(4, analysis.winProbability)}%`,
                          height: '100%',
                          background: pStyle.bar,
                          borderRadius: '9999px',
                          transition: 'width 0.35s ease',
                        }}
                      />
                    </div>
                    {analysis.reminderSummary?.overdueCount > 0 && (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', marginTop: '8px', fontSize: '11.5px', fontWeight: 700, color: '#dc2626' }}>
                        <BellRing size={13} />
                        {analysis.reminderSummary.overdueCount} recordatorio(s) vencido(s)
                      </div>
                    )}
                  </div>
                </div>

                <div className="pv-ml-card">
                  <div className="pv-ml-metrics-2x2">
                    <div className="pv-ml-metric-tile">
                      <span className="pv-ml-metric-label">Días al evento</span>
                      <span className="pv-ml-metric-value">
                        {analysis.metrics?.daysToEvent !== null ? `${analysis.metrics.daysToEvent} días` : 'Sin fecha'}
                      </span>
                    </div>
                    <div className="pv-ml-metric-tile">
                      <span className="pv-ml-metric-label">Cotización actual</span>
                      <span className="pv-ml-metric-value" style={{ color: analysis.quoteSummary?.currency === 'USD' ? '#0369a1' : '#007a64' }}>
                        {analysis.quoteSummary?.formattedTotal || (lead.eventoId ? 'Sin monto' : 'Sin cotizar')}
                      </span>
                    </div>
                    <div className="pv-ml-metric-tile">
                      <span className="pv-ml-metric-label">Cierre del salón</span>
                      <span className="pv-ml-metric-value">
                        {analysis.metrics?.salonWinRatePct ?? 0}% histórico
                      </span>
                    </div>
                    <div className="pv-ml-metric-tile">
                      <span className="pv-ml-metric-label">Similares ganados</span>
                      <span className="pv-ml-metric-value">
                        {analysis.similarBenchmark?.similarTotalCount > 0
                          ? `${analysis.similarBenchmark.similarWonCount} de ${analysis.similarBenchmark.similarTotalCount}`
                          : 'Referencia base'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Tarjeta Principal: Plan Paso a Paso para Ganar la Venta */}
              <div className="pv-ml-playbook-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '12px', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    <Target size={15} color="#007a64" />
                    Plan Paso a Paso para Ganar la Venta
                  </span>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: '#4338ca', background: '#eef2ff', padding: '2px 9px', borderRadius: '9999px' }}>
                    Ejecuta en orden 1 → 3
                  </span>
                </div>

                <div className="pv-ml-timeline">
                  {steps.map((st, idx) => (
                    <div key={st.step || idx} className={`pv-ml-step${idx === 0 ? ' is-primary' : ''}`}>
                      <span className="pv-ml-step-num">{st.step || idx + 1}</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a' }}>
                            {st.title}
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '10.5px', fontWeight: 700, color: idx === 0 ? '#007a64' : '#4338ca', background: '#ffffff', border: '1px solid #cbd5e1', padding: '2px 8px', borderRadius: '9999px' }}>
                            <Clock size={10} />
                            {st.timeframe} · {st.channel}
                          </span>
                        </div>
                        <p style={{ margin: '5px 0 0', fontSize: '12.5px', color: '#334155', lineHeight: 1.45 }}>
                          {st.detail}
                        </p>
                        {st.ctaType && (
                          <div style={{ marginTop: '8px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            {renderStepCta(st.ctaType)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 4. Cuadrícula de Inteligencia: Señales Detectadas + Benchmark Similares Ganados */}
              <div className="pv-ml-intel-grid">
                <div className="pv-ml-card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase' }}>
                    <TrendingUp size={14} color="#007a64" />
                    Señales y objeciones detectadas
                  </div>

                  {analysis.positiveFactors?.map((f, idx) => (
                    <div key={`pos-${idx}`} style={{ background: '#f0fdf4', border: '1px solid #dcfce7', borderRadius: '10px', padding: '8px 10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: '#065f46' }}>{f.label}</span>
                        <span style={{ fontSize: '11px', fontWeight: 800, color: '#059669', flexShrink: 0 }}>{f.impact}</span>
                      </div>
                      {f.detail && <div style={{ fontSize: '11px', color: '#475569', marginTop: '2px' }}>{f.detail}</div>}
                    </div>
                  ))}

                  {analysis.riskFactors?.map((f, idx) => (
                    <div key={`risk-${idx}`} style={{ background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: '10px', padding: '8px 10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: '#991b1b' }}>{f.label}</span>
                        <span style={{ fontSize: '11px', fontWeight: 800, color: '#dc2626', flexShrink: 0 }}>{f.impact}</span>
                      </div>
                      {f.detail && <div style={{ fontSize: '11px', color: '#475569', marginTop: '2px' }}>{f.detail}</div>}
                    </div>
                  ))}

                  {analysis.detectedSignals?.map((sig, idx) => (
                    <div
                      key={`sig-${idx}`}
                      style={{
                        background: sig.type === 'intent' ? '#eef2ff' : '#fffbeb',
                        border: `1px solid ${sig.type === 'intent' ? '#c7d2fe' : '#fde68a'}`,
                        borderRadius: '10px',
                        padding: '8px 10px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', fontWeight: 800, color: sig.type === 'intent' ? '#3730a3' : '#92400e' }}>
                        <AlertTriangle size={12} />
                        {sig.label}
                      </div>
                      <div style={{ fontSize: '11px', color: '#475569', marginTop: '2px' }}>{sig.advice}</div>
                    </div>
                  ))}
                </div>

                <div className="pv-ml-card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase' }}>
                    <Award size={14} color="#4f46e5" />
                    Benchmark: Eventos Similares Ganados
                  </div>

                  {analysis.similarBenchmark?.similarWonCount > 0 ? (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                        <div className="pv-ml-metric-tile">
                          <span className="pv-ml-metric-label">Ticket promedio</span>
                          <span className="pv-ml-metric-value" style={{ color: '#007a64' }}>
                            {analysis.similarBenchmark.avgTicketFormatted || 'N/D'}
                          </span>
                        </div>
                        <div className="pv-ml-metric-tile">
                          <span className="pv-ml-metric-label">Cierre perfil similar</span>
                          <span className="pv-ml-metric-value">
                            {analysis.similarBenchmark.similarWinRatePct ?? 0}%
                          </span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {analysis.similarBenchmark.examples.map((ex, i) => (
                          <div key={i} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '9px', padding: '7px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {ex.nombre}
                              </div>
                              <div style={{ fontSize: '11px', color: '#64748b' }}>
                                {ex.salon}{ex.pax ? ` · ${ex.pax} PAX` : ''}
                              </div>
                            </div>
                            {ex.ticketLabel && (
                              <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#007a64', flexShrink: 0 }}>
                                {ex.ticketLabel}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div style={{ fontSize: '12px', color: '#64748b', lineHeight: 1.5, background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '10px', padding: '12px' }}>
                      Aún no hay suficientes eventos confirmados con el mismo salón/PAX para comparar ticket. El plan usa el histórico general del hotel ({analysis.modelMeta?.globalWinRatePct ?? 0}% tasa base).
                    </div>
                  )}

                  {analysis.quoteSummary && (
                    <div style={{ fontSize: '11.5px', color: '#334155', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px 10px' }}>
                      <strong>Estado cotización:</strong> {analysis.quoteSummary.linkedStatus || 'En proceso'}
                      {analysis.quoteSummary.hasAdvances
                        ? ` · Anticipos registrados`
                        : ' · Sin anticipo aún'}
                    </div>
                  )}
                </div>
              </div>

              {/* 5. Mensaje Sugerido para WhatsApp */}
              <div className="pv-ml-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase' }}>
                    <MessageCircle size={14} color="#007a64" />
                    Mensaje sugerido para WhatsApp
                  </span>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="pv-ml-btn-secondary"
                      onClick={handleCopy}
                      style={{ height: '32px', padding: '0 11px', fontSize: '11.5px' }}
                    >
                      {copied ? <Check size={13} color="#007a64" /> : <Copy size={13} />}
                      {copied ? 'Copiado' : 'Copiar'}
                    </button>
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pv-ml-btn-primary"
                        style={{ height: '32px', padding: '0 12px', fontSize: '11.5px' }}
                      >
                        <MessageCircle size={13} />
                        Enviar por WhatsApp
                      </a>
                    )}
                  </div>
                </div>
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  rows={3}
                  style={{
                    width: '100%',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    padding: '10px 12px',
                    fontSize: '12.5px',
                    color: '#1e293b',
                    background: '#f8fafc',
                    resize: 'vertical',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit',
                    lineHeight: 1.45,
                  }}
                />
              </div>
            </>
          )}
        </div>

        {/* Pie limpio */}
        <div className="pv-ml-footer">
          <button
            type="button"
            className="pv-ml-btn-secondary"
            disabled={loading}
            onClick={() => onRecalculate?.(lead)}
          >
            <RefreshCw size={13} />
            Recalcular ML
          </button>

          <button
            type="button"
            className="pv-ml-btn-secondary"
            onClick={onClose}
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
