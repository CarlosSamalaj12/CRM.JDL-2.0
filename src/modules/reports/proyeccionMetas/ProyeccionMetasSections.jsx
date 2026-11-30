import { formatMoney } from '../../../utils/numberToWords';

export default function ProyeccionMetasSections({ currentMonthKey, effectivePotentialData, getGapColor, getGapLabel, sectionStyle, totalCurrentSales, totalGapNeeded, totalProjected, userRows }) {
  return (
    <>
        <section className="reports-hero-panel" style={{ gap: '12px', ...sectionStyle(300) }}>
          <div className="reports-section-intro">
            <div>
              <span className="reports-eyebrow">Oportunidad de cierre</span>
              <h3 className="reports-section-title">Venta confirmada vs Potencial a cerrar (por mes)</h3>
              <p className="reports-section-text">
                Cuánto dinero está confirmado y cuánto hay en pendiente (Pre reserva · 1er Cotización · Seguimiento · Lista de Espera).
                Si cierras todo el potencial, este es el crecimiento sobre la venta actual.
              </p>
            </div>
            {/* Legend */}
            <div style={{ display: 'flex', gap: '14px', fontSize: '10px', fontWeight: 700, color: '#64748b', alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="reports-swipe-hint">Desliza ↔</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: '#10b981', display: 'inline-block' }} /> Venta confirmada
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: '#8b5cf6', display: 'inline-block' }} /> Potencial a cerrar
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#7c3aed' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: '#ede9fe', border: '1px solid #8b5cf6', display: 'inline-block' }} /> % Cobertura
              </span>
            </div>
          </div>

          {/* KPI strip */}
          <div style={{
            display: 'flex', gap: '12px', padding: '14px 20px',
            background: 'linear-gradient(135deg, #f5f3ff, #ede9fe)',
            borderRadius: '12px', flexWrap: 'wrap', alignItems: 'center',
            border: '1px solid #c4b5fd',
          }}>
            <div style={{ display: 'flex', gap: '24px', alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
              <div>
                <div style={{ fontSize: '9px', fontWeight: 700, color: '#6b21a8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Venta confirmada
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#10b981' }}>
                  {formatMoney(effectivePotentialData.totalActual)}
                </div>
                <div style={{ fontSize: '9px', color: '#64748b' }}>
                  {effectivePotentialData.monthCounts.actual} evento(s) Confirmado(s)
                </div>
              </div>
              <div>
                <div style={{ fontSize: '9px', fontWeight: 700, color: '#6b21a8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Potencial a cerrar
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#8b5cf6' }}>
                  {formatMoney(effectivePotentialData.totalPotential)}
                </div>
                <div style={{ fontSize: '9px', color: '#64748b' }}>
                  {effectivePotentialData.monthCounts.potential} evento(s) en pendiente
                </div>
              </div>
              <div>
                <div style={{ fontSize: '9px', fontWeight: 700, color: '#6b21a8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Cobertura (pendiente)
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#7c3aed' }}>
                  {effectivePotentialData.coveragePct.toFixed(1)}%
                </div>
                <div style={{ fontSize: '9px', color: '#64748b' }}>
                  del total del rango
                </div>
              </div>
              <div>
                <div style={{ fontSize: '9px', fontWeight: 700, color: '#6b21a8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Crecimiento si cierras todo
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#db2777' }}>
                  {effectivePotentialData.crecimientoPct > 0 ? `+${effectivePotentialData.crecimientoPct.toFixed(0)}%` : '—'}
                </div>
                <div style={{ fontSize: '9px', color: '#64748b' }}>
                  sobre venta actual
                </div>
              </div>
            </div>
          </div>

          {/* ── Chart container ── */}
          {(() => {
            const maxMonthTotal = effectivePotentialData.months.reduce((m, x) => Math.max(m, x.total), 0);
            const chartMax = maxMonthTotal > 0 ? maxMonthTotal * 1.1 : 1;
            return (
              <div className="reports-chart-scroll-wrap" style={{
                background: '#ffffff', borderRadius: '14px', padding: '24px 20px 20px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.06), 0 4px 12px rgba(0,0,0,0.04)',
                border: '1px solid #f1f5f9',
                overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%', maxWidth: '100%',
              }}>
                <div style={{ display: 'flex', alignItems: 'stretch', gap: '8px', minHeight: '320px', minWidth: '480px' }}>
                  {/* Y-axis (en Q) */}
                  <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: '80px', flexShrink: 0, paddingBottom: '28px' }}>
                    {[100, 80, 60, 40, 20, 0].map(pct => (
                      <span key={pct} style={{ fontSize: '9px', fontWeight: 700, color: '#94a3b8', textAlign: 'right', lineHeight: '12px' }}>
                        {formatMoney(chartMax * pct / 100)}
                      </span>
                    ))}
                  </div>

                  {/* Bars area: 2 barras por mes (Confirmado verde + Potencial púrpura) */}
                  <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end', gap: '14px', position: 'relative', minHeight: '280px' }}>
                    {/* Grid lines */}
                    {[20, 40, 60, 80].map(pct => (
                      <div key={pct} style={{
                        position: 'absolute', left: 0, right: 0, bottom: `${pct}%`,
                        height: '1px', background: '#f1f5f9', pointerEvents: 'none',
                        borderTop: '1px dashed #e2e8f0',
                      }} />
                    ))}

                    {effectivePotentialData.months.length === 0 ? (
                      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: 700, color: '#94a3b8' }}>
                        Sin meses en el rango
                      </div>
                    ) : effectivePotentialData.months.every(m => m.total === 0) ? (
                      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '8px', color: '#94a3b8' }}>
                        <span style={{ fontSize: '32px' }}>📭</span>
                        <span style={{ fontSize: '13px', fontWeight: 700 }}>No hay eventos con venta asociada en este período</span>
                      </div>
                    ) : (
                      effectivePotentialData.months.map((m) => {
                        const actualPct = chartMax > 0 ? (m.actual / chartMax) * 100 : 0;
                        const potentialPct = chartMax > 0 ? (m.potential / chartMax) * 100 : 0;
                        const isCurrentMonth = m.key === currentMonthKey;
                        return (
                          <div key={m.key} style={{
                            flex: '1 1 0', minWidth: '40px', maxWidth: '80px', height: '100%',
                            display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
                            position: 'relative', gap: '3px',
                          }}>
                            {/* Barra de potencial (atrás, púrpura) */}
                            <div style={{
                              flex: 1, height: `${Math.max(potentialPct > 0 ? 2 : 0, potentialPct)}%`,
                              background: m.potential > 0
                                ? 'linear-gradient(180deg, #a78bfa, #8b5cf6)'
                                : 'transparent',
                              borderRadius: '4px 4px 0 0',
                              transition: 'height 0.4s ease',
                              minHeight: m.potential > 0 ? '2px' : 0,
                            }} title={`Potencial: ${formatMoney(m.potential)}`} />
                            {/* Barra de venta actual (frente, verde) */}
                            <div style={{
                              flex: 1, height: `${Math.max(actualPct > 0 ? 2 : 0, actualPct)}%`,
                              background: m.actual > 0
                                ? 'linear-gradient(180deg, #34d399, #10b981)'
                                : 'transparent',
                              borderRadius: '4px 4px 0 0',
                              transition: 'height 0.4s ease',
                              minHeight: m.actual > 0 ? '2px' : 0,
                            }} title={`Confirmado: ${formatMoney(m.actual)}`} />
                            {/* Etiqueta del mes */}
                            <div style={{
                              position: 'absolute', bottom: '-18px', left: 0, right: 0,
                              fontSize: isCurrentMonth ? '10px' : '9px',
                              fontWeight: isCurrentMonth ? 900 : 600,
                              color: isCurrentMonth ? '#7c3aed' : '#94a3b8',
                              textAlign: 'center', lineHeight: 1.1, whiteSpace: 'nowrap',
                            }}>
                              {m.monthShort}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* X-axis labels */}
                <div style={{ display: 'flex', marginTop: '28px', fontSize: '9px', fontWeight: 700, color: '#94a3b8', paddingLeft: '88px' }}>
                  {effectivePotentialData.months.length > 0 && (
                    <span>{effectivePotentialData.months[0].monthName} {effectivePotentialData.months[0].year}</span>
                  )}
                  {effectivePotentialData.months.length > 6 && (
                    <span style={{ marginLeft: 'auto' }}>
                      {effectivePotentialData.months[effectivePotentialData.months.length - 1].monthName} {effectivePotentialData.months[effectivePotentialData.months.length - 1].year}
                    </span>
                  )}
                </div>
              </div>
            );
          })()}

          {/* ── Tabla resumen por mes ── */}
          <div className="reports-table-wrap" style={{ maxHeight: '340px', overflowY: 'auto', overflowX: 'auto' }}>
            <table className="reports-table" style={{ minWidth: '600px' }}>
              <thead>
                <tr>
                  <th>Mes</th>
                  <th style={{ textAlign: 'right' }}>Venta confirmada</th>
                  <th style={{ textAlign: 'right' }}>Potencial a cerrar</th>
                  <th style={{ textAlign: 'right' }}>Total posible</th>
                  <th style={{ textAlign: 'center' }}>% Cobertura</th>
                </tr>
              </thead>
              <tbody>
                {effectivePotentialData.months.length === 0 ? (
                  <tr><td colSpan="5" style={{ textAlign: 'center', padding: '16px', color: '#94a3b8' }}>Sin datos</td></tr>
                ) : effectivePotentialData.months.map(m => {
                  const isCurrentMonth = m.key === currentMonthKey;
                  return (
                    <tr key={m.key} style={{ background: isCurrentMonth ? '#f5f3ff' : 'transparent' }}>
                      <td style={{ fontWeight: 700 }}>{m.monthName} {m.year}</td>
                      <td style={{ textAlign: 'right', color: '#10b981', fontWeight: 800 }}>{formatMoney(m.actual)}</td>
                      <td style={{ textAlign: 'right', color: '#8b5cf6', fontWeight: 800 }}>{formatMoney(m.potential)}</td>
                      <td style={{ textAlign: 'right', color: '#0f172a', fontWeight: 900 }}>{formatMoney(m.total)}</td>
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                          <div style={{
                            width: '60px', height: '6px', borderRadius: '999px',
                            background: '#f1f5f9', overflow: 'hidden',
                          }}>
                            <div style={{
                              width: `${Math.min(100, m.ratio)}%`, height: '100%',
                              background: 'linear-gradient(90deg, #10b981, #34d399)',
                              borderRadius: '999px',
                            }} />
                          </div>
                          <span style={{ fontSize: '11px', fontWeight: 800, color: '#7c3aed' }}>
                            {m.total > 0 ? `${m.ratio.toFixed(0)}% conf.` : '—'}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {/* Fila total */}
                {effectivePotentialData.months.length > 0 && (
                  <tr style={{ background: '#f5f3ff', fontWeight: 900 }}>
                    <td style={{ fontWeight: 900, color: '#6b21a8' }}>TOTAL</td>
                    <td style={{ textAlign: 'right', color: '#10b981' }}>{formatMoney(effectivePotentialData.totalActual)}</td>
                    <td style={{ textAlign: 'right', color: '#8b5cf6' }}>{formatMoney(effectivePotentialData.totalPotential)}</td>
                    <td style={{ textAlign: 'right', color: '#0f172a' }}>{formatMoney(effectivePotentialData.totalActual + effectivePotentialData.totalPotential)}</td>
                    <td style={{ textAlign: 'center', color: '#7c3aed' }}>
                      {effectivePotentialData.totalActual + effectivePotentialData.totalPotential > 0
                        ? `${((effectivePotentialData.totalActual / (effectivePotentialData.totalActual + effectivePotentialData.totalPotential)) * 100).toFixed(0)}% conf.`
                        : '—'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* ── Detail table ── */}
        <section className="reports-hero-panel" style={{ gap: '8px', ...sectionStyle(350) }}>
          <div className="reports-section-intro">
            <div>
              <span className="reports-eyebrow">Tabla de proyección</span>
              <h3 className="reports-section-title">Desglose por vendedor</h3>
            </div>
          </div>

          <div className="reports-table-wrap reports-desktop-table-wrap" style={{ maxHeight: '600px', overflowY: 'auto', overflowX: 'auto' }}>
            <table className="reports-table" style={{ minWidth: '1100px' }}>
              <thead>
                <tr>
                  <th>Vendedor</th>
                  <th>Ventas actuales</th>
                  <th>Eventos</th>
                  <th>Prom. x evento</th>
                  <th>Tier actual</th>
                  <th>Siguiente meta</th>
                  <th>Necesita vender</th>
                  <th>Diario necesario</th>
                  <th>Prom. diario</th>
                  <th>Proyectado</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {userRows.filter(r => r.hasTiers).length === 0 ? (
                  <tr>
                    <td colSpan={11} style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                      No hay vendedores con niveles de meta configurados.
                    </td>
                  </tr>
                ) : (
                  userRows.filter(r => r.hasTiers).map(r => {
                    const gapColor = getGapColor(r.gapStatus);
                    const gapLabel = getGapLabel(r.gapStatus);
                    const hasGap = r.neededForNext > 0;

                    return (
                      <tr key={r.userId} style={{
                        background: r.gapStatus === 'complete' ? '#f0fdf4' :
                                     r.gapStatus === 'needs_boost' ? '#fffbeb' : 'transparent',
                      }}>
                        <td style={{ fontWeight: 700 }}>{r.name}</td>
                        <td style={{ fontWeight: 700, color: '#059669' }}>{formatMoney(r.currentSales)}</td>
                        <td style={{ fontWeight: 600 }}>{r.eventCount}</td>
                        <td style={{ fontWeight: 600, color: '#64748b' }}>{r.eventAvg > 0 ? formatMoney(r.eventAvg) : '—'}</td>
                        <td>
                          {r.reachedTier ? (
                            <span style={{
                              display: 'inline-block', padding: '2px 8px', borderRadius: '999px',
                              fontSize: '10px', fontWeight: 700,
                              background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d',
                            }}>
                              {r.reachedTier.name}
                            </span>
                          ) : (
                            <span style={{ color: '#94a3b8', fontStyle: 'italic', fontSize: '10px' }}>Sin meta</span>
                          )}
                        </td>
                        <td>
                          {r.nextTier ? (
                            <span style={{ fontWeight: 700, color: '#0f172a' }}>
                              {r.nextTier.name} <span style={{ fontWeight: 600, color: '#64748b' }}>(Q {r.nextTier.amount.toLocaleString()})</span>
                            </span>
                          ) : r.reachedTier ? (
                            <span style={{ color: '#10b981', fontWeight: 700, fontSize: '11px' }}>Meta máxima alcanzada</span>
                          ) : (
                            <span style={{ color: '#94a3b8', fontStyle: 'italic', fontSize: '10px' }}>—</span>
                          )}
                        </td>
                        <td>
                          {hasGap ? (
                            <span style={{ fontWeight: 700, color: '#f59e0b' }}>{formatMoney(r.neededForNext)}</span>
                          ) : (
                            <span style={{ color: '#10b981', fontWeight: 700, fontSize: '11px' }}>Completado</span>
                          )}
                        </td>
                        <td style={{ fontWeight: 700, color: '#f59e0b' }}>
                          {r.dailyNeeded > 0 ? formatMoney(r.dailyNeeded) : '—'}
                        </td>
                        <td style={{ fontWeight: 700, color: '#3b82f6' }}>
                          {r.dailyAvg > 0 ? formatMoney(r.dailyAvg) : '—'}
                        </td>
                        <td style={{ fontWeight: 700, color: '#2563eb' }}>{formatMoney(r.projectedTotal)}</td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', alignItems: 'center' }}>
                            {/* Progress bar */}
                            <div style={{
                              width: '60px', height: '6px', borderRadius: '999px',
                              background: '#e2e8f0', overflow: 'hidden',
                            }}>
                              <div style={{
                                width: `${Math.round(Math.min(100, r.pctToNext))}%`, height: '100%',
                                borderRadius: '999px',
                                background: r.gapStatus === 'complete' ? '#10b981' : r.gapStatus === 'on_track' ? '#3b82f6' : '#f59e0b',
                                transition: 'width 0.5s ease',
                              }} />
                            </div>
                            <span style={{
                              fontSize: '9px', fontWeight: 700, color: gapColor,
                              whiteSpace: 'nowrap',
                            }}>
                              {gapLabel}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {userRows.filter(r => r.hasTiers).length > 0 && (
                <tfoot>
                  <tr style={{ background: '#f8fafc', borderTop: '2px solid #e2e8f0' }}>
                    <td style={{ fontWeight: 800 }}>Total</td>
                    <td style={{ fontWeight: 800, color: '#059669' }}>{formatMoney(totalCurrentSales)}</td>
                    <td></td>
                    <td></td>
                    <td></td>
                    <td></td>
                    <td style={{ fontWeight: 800, color: '#f59e0b' }}>{formatMoney(totalGapNeeded)}</td>
                    <td></td>
                    <td></td>
                    <td style={{ fontWeight: 800, color: '#2563eb' }}>{formatMoney(totalProjected)}</td>
                    <td></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {/* Vista Tarjetas Ejecutivas en Móvil */}
          <div className="reports-mobile-cards reports-mobile-cards--flush">
            {userRows.filter(r => r.hasTiers).length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px', color: '#94a3b8', fontSize: '13px' }}>
                No hay vendedores con niveles de meta configurados.
              </div>
            ) : (
              userRows.filter(r => r.hasTiers).map((r) => {
                const gapColor = getGapColor(r.gapStatus);
                const gapLabel = getGapLabel(r.gapStatus);
                const hasGap = r.neededForNext > 0;
                return (
                  <div key={`mob-${r.userId}`} className="reports-mobile-card">
                    <div className="reports-mobile-card__top">
                      <div className="reports-mobile-card__badges">
                        <span className={`reports-mobile-card__pill ${r.reachedTier ? 'is-amber' : ''}`}>
                          {r.reachedTier ? r.reachedTier.name : 'Sin meta'}
                        </span>
                        <span className="reports-mobile-card__pill" style={{ color: gapColor, borderColor: gapColor }}>
                          {gapLabel}
                        </span>
                      </div>
                      <span className="reports-mobile-card__amount">{formatMoney(r.currentSales)}</span>
                    </div>

                    <div className="reports-mobile-card__title">{r.name}</div>

                    <div className="reports-mobile-card__meta-grid">
                      <div className="reports-mobile-card__meta-item">
                        <span className="reports-mobile-card__meta-label">Proyectado</span>
                        <span className="reports-mobile-card__meta-val" style={{ color: '#2563eb' }}>{formatMoney(r.projectedTotal)}</span>
                      </div>
                      <div className="reports-mobile-card__meta-item">
                        <span className="reports-mobile-card__meta-label">Siguiente Meta</span>
                        <span className="reports-mobile-card__meta-val">
                          {r.nextTier ? `${r.nextTier.name} (Q ${r.nextTier.amount.toLocaleString()})` : 'Máxima alcanzada'}
                        </span>
                      </div>
                      <div className="reports-mobile-card__meta-item">
                        <span className="reports-mobile-card__meta-label">Necesita Vender</span>
                        <span className="reports-mobile-card__meta-val" style={{ color: hasGap ? '#d97706' : '#059669' }}>
                          {hasGap ? formatMoney(r.neededForNext) : 'Completado'}
                        </span>
                      </div>
                      <div className="reports-mobile-card__meta-item">
                        <span className="reports-mobile-card__meta-label">Diario Necesario</span>
                        <span className="reports-mobile-card__meta-val">{r.dailyNeeded > 0 ? formatMoney(r.dailyNeeded) : '—'}</span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Users without tiers section */}
          {userRows.filter(r => !r.hasTiers).length > 0 && (
            <details style={{ marginTop: '12px', cursor: 'pointer' }}>
              <summary style={{
                fontSize: '12px', fontWeight: 700, color: '#64748b',
                padding: '8px 12px', background: '#f8fafc', borderRadius: '8px',
              }}>
                Vendedores sin metas configuradas ({userRows.filter(r => !r.hasTiers).length})
              </summary>
              <div style={{ padding: '8px 12px' }}>
                <table className="reports-table" style={{ minWidth: '600px' }}>
                  <thead>
                    <tr>
                      <th>Vendedor</th>
                      <th>Ventas</th>
                      <th>Eventos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {userRows.filter(r => !r.hasTiers).map(r => (
                      <tr key={r.userId} style={{ color: '#94a3b8' }}>
                        <td style={{ fontWeight: 600 }}>{r.name}</td>
                        <td>{r.currentSales > 0 ? formatMoney(r.currentSales) : '—'}</td>
                        <td>{r.eventCount || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </section>
    </>
  );
}
