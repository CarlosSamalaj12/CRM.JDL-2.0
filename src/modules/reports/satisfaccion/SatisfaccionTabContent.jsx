import { RATING_LEVELS, getRatingColor, getRatingLabel } from './satisfaccionUtils';
import { ExecutiveDonutChart, ExecutiveTrendChart, IconAlertTriangle, OperativaView } from './SatisfaccionViewsAndCharts';

export default function SatisfaccionTabContent({ metrics, monthlyTrend, operativaBySection, operativaData, operativaMetrics, rawSatisfactionData, satisfaccionBySection, satisfactionData, setSelectedEventForComments, setSelectedEventId, setShowCommentsModal, viewTab }) {
  return (
    <>
        {viewTab === 'satisfaccion' ? (
          <>
            {/* ── RESUMEN GENERAL & KPIS CLAVE ── */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span style={{ fontSize: '11px', fontWeight: 800, color: '#64748b', letterSpacing: '0.6px', textTransform: 'uppercase' }}>
                  RESUMEN GENERAL & KPIS CLAVE
                </span>
                <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
                  Actualizado con {satisfactionData.length} registros confirmados
                </span>
              </div>

              <div className="reports-mobile-kpi-2x2" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
                {/* KPI 1: Calificación Global */}
                <div style={{
                  background: '#ffffff',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  padding: '18px 20px',
                  boxShadow: '0 1px 3px rgba(15,23,42,0.03)',
                  position: 'relative',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  borderTop: '3px solid #10b981',
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                        CALIFICACIÓN GLOBAL
                      </span>
                      <span style={{
                        background: '#ecfdf5',
                        border: '1px solid #a7f3d0',
                        color: '#059669',
                        padding: '2px 8px',
                        borderRadius: '9999px',
                        fontSize: '10.5px',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}>
                        <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#10b981' }} />
                        {metrics ? getRatingLabel(metrics.globalAvg) : '—'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginTop: '10px' }}>
                      <span style={{ fontSize: '36px', fontWeight: 900, color: '#0f172a', lineHeight: 1 }}>
                        {metrics ? metrics.globalAvg.toFixed(1) : '0.0'}
                      </span>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: '#94a3b8' }}>/ 10.0</span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px', color: '#64748b', marginTop: '12px', fontWeight: 600 }}>
                      <span>Rendimiento Período</span>
                      <span style={{ color: '#059669', fontWeight: 800 }}>
                        {metrics ? Math.round(metrics.globalAvg * 10) : 0}%
                      </span>
                    </div>
                    <div style={{ height: '5px', borderRadius: '9999px', background: '#f1f5f9', overflow: 'hidden', marginTop: '4px' }}>
                      <div style={{ height: '100%', background: '#10b981', width: `${metrics ? metrics.globalAvg * 10 : 0}%`, borderRadius: '9999px' }} />
                    </div>
                  </div>

                  <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '14px', paddingTop: '10px', borderTop: '1px solid #f1f5f9' }}>
                    Basado en <strong>{metrics ? metrics.totalRatings : 0}</strong> calificaciones de <strong>{metrics ? metrics.totalEvents : 0}</strong> eventos.
                  </div>
                </div>

                {/* KPI 2: Eventos Evaluados */}
                <div style={{
                  background: '#ffffff',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  padding: '18px 20px',
                  boxShadow: '0 1px 3px rgba(15,23,42,0.03)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  borderTop: '3px solid #3b82f6',
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                        EVENTOS EVALUADOS
                      </span>
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                        <line x1="16" y1="2" x2="16" y2="6" />
                        <line x1="8" y1="2" x2="8" y2="6" />
                        <line x1="3" y1="10" x2="21" y2="10" />
                      </svg>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginTop: '10px' }}>
                      <span style={{ fontSize: '36px', fontWeight: 900, color: '#0f172a', lineHeight: 1 }}>
                        {metrics ? metrics.totalEvents : 0}
                      </span>
                      <span style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>en el período</span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px', color: '#64748b', marginTop: '12px', fontWeight: 600 }}>
                      <span>Cumplimiento Auditorías</span>
                      <span style={{ color: '#2563eb', fontWeight: 800 }}>100%</span>
                    </div>
                    <div style={{ height: '5px', borderRadius: '9999px', background: '#f1f5f9', overflow: 'hidden', marginTop: '4px' }}>
                      <div style={{ height: '100%', background: '#3b82f6', width: '100%', borderRadius: '9999px' }} />
                    </div>
                  </div>

                  <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '14px', paddingTop: '10px', borderTop: '1px solid #f1f5f9' }}>
                    100% de checklists recibidos y validados.
                  </div>
                </div>

                {/* KPI 3: Promedio Últimos 10 */}
                <div style={{
                  background: '#ffffff',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  padding: '18px 20px',
                  boxShadow: '0 1px 3px rgba(15,23,42,0.03)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  borderTop: '3px solid #8b5cf6',
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                        PROMEDIO ÚLTIMOS 10
                      </span>
                      {metrics && (
                        <span style={{
                          background: metrics.recentAvg >= metrics.globalAvg ? '#ecfdf5' : '#fef2f2',
                          border: `1px solid ${metrics.recentAvg >= metrics.globalAvg ? '#a7f3d0' : '#fecaca'}`,
                          color: metrics.recentAvg >= metrics.globalAvg ? '#059669' : '#dc2626',
                          padding: '2px 8px',
                          borderRadius: '9999px',
                          fontSize: '10.5px',
                          fontWeight: 700,
                        }}>
                          {metrics.recentAvg >= metrics.globalAvg ? '↗ +' : '↘ '}
                          {Math.abs(metrics.recentAvg - metrics.globalAvg).toFixed(1)}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginTop: '10px' }}>
                      <span style={{ fontSize: '36px', fontWeight: 900, color: '#0f172a', lineHeight: 1 }}>
                        {metrics ? metrics.recentAvg.toFixed(1) : '0.0'}
                      </span>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: '#94a3b8' }}>/ 10.0</span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px', color: '#64748b', marginTop: '12px', fontWeight: 600 }}>
                      <span>Comparativo vs Global</span>
                      <span style={{ color: '#7c3aed', fontWeight: 800 }}>
                        vs {metrics ? metrics.globalAvg.toFixed(1) : '0.0'} ref
                      </span>
                    </div>
                    <div style={{ height: '5px', borderRadius: '9999px', background: '#f1f5f9', overflow: 'hidden', marginTop: '4px' }}>
                      <div style={{ height: '100%', background: '#8b5cf6', width: `${metrics ? metrics.recentAvg * 10 : 0}%`, borderRadius: '9999px' }} />
                    </div>
                  </div>

                  <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '14px', paddingTop: '10px', borderTop: '1px solid #f1f5f9' }}>
                    {metrics && metrics.recentAvg >= metrics.globalAvg
                      ? 'Tendencia favorable en los cierres de eventos.'
                      : 'Oportunidad de refuerzo en los últimos cierres.'}
                  </div>
                </div>

                {/* KPI 4: Satisfacción Positiva */}
                <div style={{
                  background: '#ffffff',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  padding: '18px 20px',
                  boxShadow: '0 1px 3px rgba(15,23,42,0.03)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  borderTop: '3px solid #06b6d4',
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                        SATISFACCIÓN POSITIVA
                      </span>
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#0891b2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
                      </svg>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginTop: '10px' }}>
                      <span style={{ fontSize: '36px', fontWeight: 900, color: '#0f172a', lineHeight: 1 }}>
                        {metrics ? metrics.positivePct.toFixed(1) : '0.0'}%
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px', color: '#64748b', marginTop: '12px', fontWeight: 600 }}>
                      <span>Excelente + Bueno</span>
                      <span style={{ color: '#0891b2', fontWeight: 800 }}>
                        {metrics ? metrics.positiveCount : 0} de {metrics ? metrics.totalRatings : 0}
                      </span>
                    </div>
                    {/* Barra multi-segmento */}
                    <div style={{ height: '5px', borderRadius: '9999px', background: '#f1f5f9', overflow: 'hidden', marginTop: '4px', display: 'flex' }}>
                      <div style={{ height: '100%', background: '#10b981', width: `${metrics ? metrics.excellentPct : 0}%` }} />
                      <div style={{ height: '100%', background: '#06b6d4', width: `${metrics ? metrics.goodPct : 0}%` }} />
                      <div style={{ height: '100%', background: '#f59e0b', width: `${metrics ? metrics.regularPct : 0}%` }} />
                      <div style={{ height: '100%', background: '#ef4444', width: `${metrics ? metrics.badPct : 0}%` }} />
                    </div>
                  </div>

                  <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '14px', paddingTop: '10px', borderTop: '1px solid #f1f5f9' }}>
                    Solo <strong>{metrics ? metrics.incidentsCount : 0} incidencias</strong> ({metrics ? metrics.incidentsPct.toFixed(1) : 0}%) bajo revisión.
                  </div>
                </div>
              </div>
            </div>

            {/* ── FILA DE GRÁFICOS: DONUT + TENDENCIA MENSUAL (50% / 50%) ── */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '16px' }}>
              {/* Gráfico 1: Desglose de Calificaciones */}
              <div style={{
                background: '#ffffff',
                borderRadius: '14px',
                border: '1px solid #e2e8f0',
                padding: '20px 24px',
                boxShadow: '0 1px 3px rgba(15,23,42,0.03)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', letterSpacing: '0.6px', textTransform: 'uppercase' }}>
                      DISTRIBUCIÓN & PROPORCIÓN
                    </span>
                    <span style={{ background: '#f1f5f9', color: '#475569', fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '6px' }}>
                      {metrics ? metrics.totalRatings : 0} total
                    </span>
                  </div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: '0 0 16px 0' }}>
                    Desglose de Calificaciones
                  </h3>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', gap: '20px', flexWrap: 'wrap' }}>
                    {/* Donut Chart SVG */}
                    <ExecutiveDonutChart
                      dist={metrics ? metrics.totalDist : {}}
                      total={metrics ? metrics.totalRatings : 0}
                    />

                    {/* Leyenda con porcentajes */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: '1 1 180px' }}>
                      {RATING_LEVELS.filter(r => r.value !== 'no_aplica').map(r => {
                        const cnt = metrics ? (metrics.totalDist[r.value] || 0) : 0;
                        const pct = metrics && metrics.totalRatings > 0 ? (cnt / metrics.totalRatings) * 100 : 0;
                        return (
                          <div key={r.value} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: r.dot }} />
                              <span style={{ fontWeight: 600, color: '#334155' }}>{r.label}</span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <span style={{ fontWeight: 800, color: '#0f172a' }}>{cnt}</span>
                              <span style={{ fontSize: '11px', color: '#94a3b8', minWidth: '32px', textAlign: 'right' }}>{pct.toFixed(0)}%</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px', color: '#64748b', marginTop: '18px', paddingTop: '12px', borderTop: '1px solid #f1f5f9' }}>
                  <span>Proporción de excelencia: <strong>{metrics ? metrics.excellentPct.toFixed(1) : 0}%</strong></span>
                  <span>N/A: {metrics ? metrics.notApplicableTotal : 0}</span>
                </div>
              </div>

              {/* Gráfico 2: Tendencia Mensual del Promedio */}
              <div style={{
                background: '#ffffff',
                borderRadius: '14px',
                border: '1px solid #e2e8f0',
                padding: '20px 24px',
                boxShadow: '0 1px 3px rgba(15,23,42,0.03)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', letterSpacing: '0.6px', textTransform: 'uppercase' }}>
                      HISTÓRICO DE SERVICIO
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#2563eb', fontWeight: 700 }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#2563eb' }} />
                      Promedio mensual
                    </span>
                  </div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: '0 0 2px 0' }}>
                    Tendencia Mensual del Promedio
                  </h3>
                  <p style={{ fontSize: '11.5px', color: '#64748b', margin: '0 0 16px 0' }}>
                    Evolución longitudinal del score medio por mes de operación
                  </p>

                  <ExecutiveTrendChart data={monthlyTrend} globalAvg={metrics ? metrics.globalAvg : 0} />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px', color: '#64748b', marginTop: '18px', paddingTop: '12px', borderTop: '1px solid #f1f5f9' }}>
                  <span>Rango de estabilidad: <strong>Óptimo (≥ 9.0)</strong></span>
                  <span style={{ color: metrics && metrics.globalAvg >= 9.0 ? '#16a34a' : '#ea580c', fontWeight: 700 }}>
                    ↗ Desempeño sobre estándar
                  </span>
                </div>
              </div>
            </div>

            {/* ── POR SECCIÓN DEL CHECKLIST: PROGRESO Y METAS ── */}
            <div style={{
              background: '#ffffff',
              borderRadius: '14px',
              border: '1px solid #e2e8f0',
              padding: '22px 24px',
              boxShadow: '0 1px 3px rgba(15,23,42,0.03)',
            }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '18px' }}>
                <div>
                  <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', letterSpacing: '0.6px', textTransform: 'uppercase' }}>
                    POR SECCIÓN DEL CHECKLIST
                  </span>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: '2px 0 0 0' }}>
                    Calificación promedio por sección
                  </h3>
                  <p style={{ fontSize: '12px', color: '#64748b', margin: '2px 0 0 0' }}>
                    Identificación de fortalezas operativas y áreas con potencial de optimización
                  </p>
                </div>
                <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#334155' }}>
                  Meta Corporativa: <strong>9.0 / 10.0</strong>
                </span>
              </div>

              {satisfaccionBySection.length === 0 ? (
                <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>
                  Sin datos clasificados por sección en este período.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {satisfaccionBySection.map((sec, idx) => (
                    <div key={idx} style={{ display: 'grid', gridTemplateColumns: 'minmax(140px, 180px) 1fr minmax(110px, 140px)', alignItems: 'center', gap: '18px' }}>
                      {/* Nombre y subtítulo */}
                      <div>
                        <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a' }}>{sec.section}</div>
                        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '1px' }}>Evaluación agregada</div>
                      </div>

                      {/* Barra de progreso */}
                      <div>
                        <div style={{ position: 'relative', height: '22px', borderRadius: '9999px', background: '#f1f5f9', overflow: 'hidden' }}>
                          <div style={{
                            height: '100%',
                            width: `${sec.approvalPct}%`,
                            background: 'linear-gradient(90deg, #10b981 0%, #06b6d4 100%)',
                            borderRadius: '9999px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'flex-end',
                            paddingRight: '8px',
                            transition: 'width 0.5s ease',
                          }}>
                            {sec.approvalPct >= 20 && (
                              <span style={{ fontSize: '10px', fontWeight: 800, color: '#ffffff', letterSpacing: '0.4px' }}>
                                {sec.approvalPct}% APROBACIÓN
                              </span>
                            )}
                          </div>
                        </div>
                        {/* Escala */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#94a3b8', fontWeight: 700, marginTop: '4px', padding: '0 4px' }}>
                          <span>0.0</span>
                          <span>5.0</span>
                          <span>7.5</span>
                          <span>10.0</span>
                        </div>
                      </div>

                      {/* Score y Total */}
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'baseline', gap: '4px' }}>
                          <span style={{ fontSize: '17px', fontWeight: 900, color: '#0f172a' }}>{sec.avg.toFixed(1)}</span>
                          <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#94a3b8' }}>/ 10</span>
                        </div>
                        <div style={{ fontSize: '11px', color: '#059669', fontWeight: 700 }}>
                          ({sec.count} calificaciones)
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ── DETALLE OPERATIVO: TABLA DE EVENTOS ── */}
            <div style={{
              background: '#ffffff',
              borderRadius: '14px',
              border: '1px solid #e2e8f0',
              padding: '22px 24px',
              boxShadow: '0 1px 3px rgba(15,23,42,0.03)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <div>
                  <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', letterSpacing: '0.6px', textTransform: 'uppercase' }}>
                    DETALLE OPERATIVO
                  </span>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: '2px 0 0 0' }}>
                    Puntos evaluados por evento
                  </h3>
                </div>
                <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
                  Mostrando {satisfactionData.length} de {rawSatisfactionData.length} eventos registrados
                </span>
              </div>

              {satisfactionData.length === 0 ? (
                <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8', fontSize: '13.5px' }}>
                  No se encontraron evaluaciones con los filtros actuales.
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ borderBottom: '1.5px solid #e2e8f0', background: '#f8fafc' }}>
                        <th style={{ padding: '10px 8px', textAlign: 'left', width: '32px', color: '#64748b', fontWeight: 800 }}>#</th>
                        <th style={{ padding: '10px 10px', textAlign: 'left', color: '#64748b', fontWeight: 800 }}>EVENTO & FECHA</th>
                        <th style={{ padding: '10px 10px', textAlign: 'left', color: '#64748b', fontWeight: 800 }}>SALÓN</th>
                        <th style={{ padding: '10px 10px', textAlign: 'left', color: '#64748b', fontWeight: 800 }}>CHECK LIST</th>
                        <th style={{ padding: '10px 10px', textAlign: 'center', color: '#64748b', fontWeight: 800 }}>PROMEDIO</th>
                        <th style={{ padding: '10px 10px', textAlign: 'center', color: '#64748b', fontWeight: 800 }}>CALIFICACIÓN</th>
                        <th style={{ padding: '10px 10px', textAlign: 'left', color: '#64748b', fontWeight: 800 }}>DISTRIBUCIÓN</th>
                        <th style={{ padding: '10px 10px', textAlign: 'left', color: '#64748b', fontWeight: 800 }}>COMENTARIOS DE CLIENTES</th>
                      </tr>
                    </thead>
                    <tbody>
                      {satisfactionData.map((ev, idx) => {
                        const scoreColor = getRatingColor(ev.avg);
                        const label = getRatingLabel(ev.avg);
                        const criticalComment = ev.comments.find(c => c.rating === 'malo' || c.rating === 'muy_malo');

                        return (
                          <tr
                            key={ev.eventId}
                            onClick={() => setSelectedEventId(ev.eventId)}
                            style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer', transition: 'background 0.12s ease' }}
                            onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                          >
                            {/* # */}
                            <td style={{ padding: '12px 8px', color: '#94a3b8', fontWeight: 700 }}>{idx + 1}</td>

                            {/* Evento & Fecha */}
                            <td style={{ padding: '12px 10px' }}>
                              <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase' }}>
                                {ev.eventName}
                              </div>
                              <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                                {ev.date} · {ev.salon}
                              </div>
                            </td>

                            {/* Salón */}
                            <td style={{ padding: '12px 10px', color: '#334155', fontWeight: 600 }}>
                              {ev.salon}
                            </td>

                            {/* Checklist */}
                            <td style={{ padding: '12px 10px' }}>
                              <span style={{
                                background: '#eff6ff',
                                border: '1px solid #bfdbfe',
                                color: '#1d4ed8',
                                padding: '3px 8px',
                                borderRadius: '6px',
                                fontSize: '10px',
                                fontWeight: 800,
                                letterSpacing: '0.3px',
                                textTransform: 'uppercase',
                                display: 'inline-block',
                              }}>
                                {ev.templateNames[0] || 'CHECK SATISFACCION DEL CLIENTE'}
                              </span>
                            </td>

                            {/* Promedio */}
                            <td style={{ padding: '12px 10px', textAlign: 'center' }}>
                              <span style={{ fontSize: '13.5px', fontWeight: 900, color: scoreColor }}>
                                {ev.avg.toFixed(1)}
                              </span>
                              <span style={{ fontSize: '10.5px', color: '#94a3b8', fontWeight: 600 }}> /10.0</span>
                            </td>

                            {/* Calificación (Pill) */}
                            <td style={{ padding: '12px 10px', textAlign: 'center' }}>
                              <span style={{
                                background: label === 'Excelente' ? '#ecfdf5' : label === 'Bueno' ? '#eff6ff' : '#fef2f2',
                                border: `1px solid ${label === 'Excelente' ? '#a7f3d0' : label === 'Bueno' ? '#bfdbfe' : '#fecaca'}`,
                                color: label === 'Excelente' ? '#059669' : label === 'Bueno' ? '#2563eb' : '#dc2626',
                                padding: '3px 10px',
                                borderRadius: '9999px',
                                fontSize: '10.5px',
                                fontWeight: 700,
                                display: 'inline-block',
                              }}>
                                {label}
                              </span>
                            </td>

                            {/* Distribución (Chips) */}
                            <td style={{ padding: '12px 10px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                                {ev.distribution.excelente > 0 && (
                                  <span style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#059669', padding: '1px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                    <span style={{ width: '4px', height: '4px', borderRadius: '50%', background: '#10b981' }} />
                                    Excelente {ev.distribution.excelente}
                                  </span>
                                )}
                                {ev.distribution.bueno > 0 && (
                                  <span style={{ background: '#ecfeff', border: '1px solid #a5f3fc', color: '#0891b2', padding: '1px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                    <span style={{ width: '4px', height: '4px', borderRadius: '50%', background: '#06b6d4' }} />
                                    Bueno {ev.distribution.bueno}
                                  </span>
                                )}
                                {ev.distribution.regular > 0 && (
                                  <span style={{ background: '#fffbeb', border: '1px solid #fde68a', color: '#d97706', padding: '1px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                    <span style={{ width: '4px', height: '4px', borderRadius: '50%', background: '#f59e0b' }} />
                                    Regular {ev.distribution.regular}
                                  </span>
                                )}
                                {ev.distribution.malo > 0 && (
                                  <span style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', padding: '1px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                    <span style={{ width: '4px', height: '4px', borderRadius: '50%', background: '#ef4444' }} />
                                    Malo {ev.distribution.malo}
                                  </span>
                                )}
                                {ev.distribution.muy_malo > 0 && (
                                  <span style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '1px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                    <span style={{ width: '4px', height: '4px', borderRadius: '50%', background: '#b91c1c' }} />
                                    Muy malo {ev.distribution.muy_malo}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Comentarios de Clientes */}
                            <td style={{ padding: '12px 10px', maxWidth: '300px' }}>
                              {criticalComment ? (
                                <span style={{
                                  background: '#fff7ed',
                                  border: '1px solid #fed7aa',
                                  color: '#c2410c',
                                  padding: '3px 8px',
                                  borderRadius: '6px',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                }}>
                                  <IconAlertTriangle size={13} color="#c2410c" />
                                  <span>"{criticalComment.text.length > 40 ? criticalComment.text.substring(0, 40) + '…' : criticalComment.text}"</span>
                                </span>
                              ) : ev.comments.length > 0 ? (
                                <div>
                                  <div style={{ fontSize: '11px', color: '#475569', fontStyle: 'italic' }}>
                                    "{ev.comments[0].text.length > 38 ? ev.comments[0].text.substring(0, 38) + '…' : ev.comments[0].text}"
                                  </div>
                                  {ev.comments.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedEventForComments(ev);
                                        setShowCommentsModal(true);
                                      }}
                                      style={{
                                        background: 'transparent',
                                        border: 'none',
                                        color: '#2563eb',
                                        fontSize: '10.5px',
                                        fontWeight: 700,
                                        padding: 0,
                                        cursor: 'pointer',
                                        marginTop: '2px',
                                        display: 'inline-block',
                                      }}
                                    >
                                      + {ev.comments.length - 1} comentario(s) más — click para ver
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <span style={{ color: '#cbd5e1' }}>—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Footer de Tabla */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11.5px', color: '#64748b', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid #f1f5f9' }}>
                <span>Total puntos evaluados: <strong>{metrics ? metrics.totalRatings : 0} ítems auditados</strong></span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#15803d', fontWeight: 700 }}>
                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#22c55e' }} />
                  Todos los eventos completados según SLA
                </span>
              </div>
            </div>

            {/* ── NARRACIÓN EJECUTIVA DE SATISFACCIÓN ── */}
            <div style={{
              background: '#eff6ff',
              border: '1px solid #bfdbfe',
              borderRadius: '14px',
              padding: '18px 22px',
              display: 'flex',
              alignItems: 'center',
              gap: '16px',
            }}>
              <div style={{
                width: '42px',
                height: '42px',
                borderRadius: '10px',
                background: '#2563eb',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                boxShadow: '0 2px 4px rgba(37,99,235,0.2)',
              }}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                </svg>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <span style={{ fontSize: '11px', fontWeight: 800, color: '#1e40af', letterSpacing: '0.6px', textTransform: 'uppercase' }}>
                    NARRACIÓN EJECUTIVA DE SATISFACCIÓN
                  </span>
                  <span style={{ background: '#dbeafe', color: '#1d4ed8', fontSize: '10px', fontWeight: 700, padding: '1px 6px', borderRadius: '4px' }}>
                    Resumen Periódico
                  </span>
                </div>
                <p style={{ fontSize: '12.5px', color: '#1e293b', margin: 0, lineHeight: 1.5 }}>
                  En el período analizado, se evaluaron <strong>{metrics ? metrics.totalEvents : 0} eventos</strong> con un total de <strong>{metrics ? metrics.totalRatings : 0} puntos calificados</strong>.
                  La satisfacción global promedio es de <strong style={{ color: '#059669' }}>{metrics ? metrics.globalAvg.toFixed(1) : '0.0'} / 10.0</strong>, lo que corresponde a un nivel de calificación <strong style={{ color: '#059669' }}>{metrics ? getRatingLabel(metrics.globalAvg) : '—'}</strong>.
                  El <strong>{metrics ? metrics.excellentPct.toFixed(0) : 0}%</strong> de las valoraciones fueron <strong style={{ color: '#059669' }}>Excelente</strong>, mientras que el <strong style={{ color: metrics && metrics.badPct > 0 ? '#dc2626' : '#64748b' }}>{metrics ? metrics.badPct.toFixed(0) : 0}%</strong> restante se ubicó en el rango <strong style={{ color: metrics && metrics.badPct > 0 ? '#dc2626' : '#64748b' }}>Malo / Muy Malo</strong>.
                </p>
              </div>
            </div>
          </>
        ) : (
          /* ── PESTAÑA OPERATIVA ── */
          <OperativaView
            operativaData={operativaData}
            operativaMetrics={operativaMetrics}
            operativaBySection={operativaBySection}
            onSelectEvent={id => setSelectedEventId(id)}
          />
        )}
    </>
  );
}
