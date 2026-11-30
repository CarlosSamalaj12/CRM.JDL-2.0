import {
  STATUS,
  formatMoneyGT,
  AVATAR_COLORS
} from './dashboardUtils';
import { IconInfoCircle } from './dashboardHelpers';

/**
 * Analítica visual (PAX diario, áreas, tipos de evento) y rendimiento del equipo comercial.
 */
export default function DashboardAnalyticsAndTeam({
  paxDayChartData,
  getMonthName,
  monthKey,
  salonData,
  eventTypeData,
  rowsWithGoal,
  sellerMetrics,
  topSellers,
  maxAmt,
  zeroSellers
}) {
  return (
    <>
<section style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
  <div>
    <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
      ANALÍTICA VISUAL
    </span>
    <h3 style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a', margin: '2px 0 0' }}>
      Comparativos y distribuciones del periodo
    </h3>
  </div>

  {/* PAX POR DÍA */}
  {paxDayChartData && (
    <div className="rd-card" style={{ padding: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <div style={{ fontSize: '10px', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>
            PAX POR DÍA
          </div>
          <div style={{ fontSize: '16px', fontWeight: 800, color: '#0f172a', marginBottom: '2px' }}>
            Asistencia total por día (todos los salones)
          </div>
          <div style={{ fontSize: '12px', color: '#64748b' }}>
            <strong style={{ color: '#0f172a' }}>{paxDayChartData.totalPax.toLocaleString()}</strong> PAX totales registrados durante el período de {getMonthName(parseInt(monthKey.split('-')[1])).toLowerCase()}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '11px', color: '#64748b', fontWeight: 600, flexWrap: 'wrap' }}>
          <span className="reports-swipe-hint">Desliza ↔</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '10px', height: '10px', background: '#2563eb', borderRadius: '2px', display: 'inline-block' }} />
            Días cerrados
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '10px', height: '10px', border: '2px solid #2563eb', borderRadius: '2px', display: 'inline-block' }} />
            Día Hoy ({new Date().getDate()})
          </span>
        </div>
      </div>

      <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%', paddingTop: '16px' }}>
        <div style={{ display: 'flex', gap: '8px', minWidth: '600px' }}>
          {/* Y-axis */}
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minWidth: '36px', fontSize: '9px', fontWeight: 700, color: '#94a3b8', textAlign: 'right', paddingBottom: '24px' }}>
            <span>{paxDayChartData.yAxisMax}</span>
            <span>{Math.round(paxDayChartData.yAxisMax * 0.75)}</span>
            <span>{Math.round(paxDayChartData.yAxisMax * 0.5)}</span>
            <span>{Math.round(paxDayChartData.yAxisMax * 0.25)}</span>
            <span style={{ color: '#cbd5e1' }}>0</span>
          </div>

          {/* Chart bars area */}
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: '170px', position: 'relative' }}>
              {[25, 50, 75].map(pct => (
                <div key={pct} style={{
                  position: 'absolute', left: 0, right: 0, bottom: `${pct}%`,
                  height: '1px', borderTop: '1px dashed #e2e8f0', pointerEvents: 'none', opacity: 0.6,
                }} />
              ))}
              {paxDayChartData.dayList.map((dateObj) => {
                const pad2 = (n) => String(n).padStart(2, '0');
                const dStr = `${dateObj.getFullYear()}-${pad2(dateObj.getMonth() + 1)}-${pad2(dateObj.getDate())}`;
                const pax = paxDayChartData.dayPax[dStr] || 0;
                const pct = (pax / paxDayChartData.yAxisMax) * 100;
                const nowDate = new Date();
                const isToday = dStr === `${nowDate.getFullYear()}-${pad2(nowDate.getMonth() + 1)}-${pad2(nowDate.getDate())}`;
                const dayNum = dateObj.getDate();
                return (
                  <div
                    key={dStr}
                    title={`${dStr}: ${pax} PAX (${paxDayChartData.dayEvents[dStr] || 0} eventos)`}
                    style={{
                      flex: '1 1 0', minWidth: '10px', height: '100%',
                      display: 'flex', flexDirection: 'column', justifyContent: 'flex-end',
                      alignItems: 'center', position: 'relative', cursor: 'pointer',
                    }}
                  >
                    {/* Bar */}
                    <div style={{
                      width: '100%', maxWidth: '32px',
                      height: `${Math.max(pct > 0 ? Math.max(5, pct) : 2, 0)}%`,
                      background: pax > 0 ? '#2563eb' : '#f1f5f9',
                      borderRadius: '3px 3px 0 0',
                      transition: 'height 0.3s ease',
                      border: isToday ? '2px solid #1d4ed8' : 'none',
                      boxShadow: isToday ? '0 0 6px rgba(37,99,235,0.3)' : 'none',
                      position: 'relative',
                    }}>
                      <span style={{
                        position: 'absolute',
                        bottom: '100%',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        fontSize: '8.5px',
                        fontWeight: pax > 0 ? 800 : 600,
                        color: pax > 0 ? '#2563eb' : '#94a3b8',
                        marginBottom: '3px',
                        whiteSpace: 'nowrap',
                        pointerEvents: 'none',
                      }}>
                        {pax}
                      </span>
                    </div>
                    {/* Day number */}
                    <div style={{
                      fontSize: '8px', fontWeight: isToday ? 900 : 600,
                      color: isToday ? '#1d4ed8' : '#64748b',
                      marginTop: '4px', lineHeight: 1,
                    }}>
                      {dayNum}
                    </div>
                    {isToday && (
                      <div style={{
                        fontSize: '6.5px', fontWeight: 900, color: '#ffffff',
                        background: '#2563eb', borderRadius: '3px', padding: '1px 3px',
                        lineHeight: 1, marginTop: '2px',
                      }}>
                        HOY
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        {/* Bottom date markers */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '10px', fontSize: '10px', fontWeight: 600, color: '#94a3b8', paddingLeft: '40px' }}>
          {paxDayChartData.dayList.length > 0 && <span>{paxDayChartData.dayList[0].getDate()} {getMonthName(paxDayChartData.dayList[0].getMonth() + 1).toLowerCase().slice(0, 4)}</span>}
          {paxDayChartData.dayList.length > 10 && <span>{paxDayChartData.dayList[Math.floor(paxDayChartData.dayList.length / 2)].getDate()} {getMonthName(paxDayChartData.dayList[Math.floor(paxDayChartData.dayList.length / 2)].getMonth() + 1).toLowerCase().slice(0, 4)}</span>}
          {paxDayChartData.dayList.length > 0 && <span>{paxDayChartData.dayList[paxDayChartData.dayList.length - 1].getDate()} {getMonthName(paxDayChartData.dayList[paxDayChartData.dayList.length - 1].getMonth() + 1).toLowerCase().slice(0, 4)}</span>}
        </div>
      </div>
    </div>
  )}

  {/* Bottom 2 Cards Grid: Áreas + Ventas Tipo */}
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px' }}>
    {/* Áreas más utilizadas */}
    <div className="rd-card" style={{ padding: '20px 24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px' }}>
        <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>Áreas más utilizadas</div>
        <div style={{
          fontSize: '11px', fontWeight: 800, color: '#475569', background: '#f1f5f9',
          padding: '3px 10px', borderRadius: '999px',
        }}>
          {salonData?.grandTotal || 0} confirmados
        </div>
      </div>
      <div style={{ fontSize: '11.5px', color: '#64748b', marginBottom: '16px' }}>
        Salones en eventos confirmados del periodo
      </div>

      {salonData && salonData.rows.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {salonData.rows.slice(0, 7).map((row) => {
            const isTop = row.rank === 1;
            return (
              <div
                key={row.label}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '26px 1fr 60px 48px',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  background: isTop ? '#ecfdf5' : '#ffffff',
                  border: isTop ? '1px solid #a7f3d0' : '1px solid #f1f5f9',
                }}
              >
                <span style={{
                  fontSize: '11px', fontWeight: 800,
                  color: isTop ? '#059669' : '#64748b',
                  background: isTop ? '#d1fae5' : '#f8fafc',
                  padding: '2px 5px', borderRadius: '4px', textAlign: 'center',
                }}>
                  #{row.rank}
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
                  <span style={{ fontSize: '12.5px', fontWeight: 700, color: isTop ? '#065f46' : '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {row.label}
                  </span>
                  <div style={{ height: '5px', borderRadius: '999px', background: isTop ? '#a7f3d0' : '#e2e8f0', overflow: 'hidden' }}>
                    <div style={{
                      height: '100%', width: `${row.pct}%`,
                      background: isTop ? '#059669' : '#3b82f6',
                      borderRadius: '999px',
                    }} />
                  </div>
                </div>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a', textAlign: 'right' }}>
                  {row.count} conf.
                </span>
                <span style={{ fontSize: '12px', fontWeight: 700, color: isTop ? '#059669' : '#64748b', textAlign: 'right' }}>
                  {row.pct.toFixed(1)}%
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ color: '#94a3b8', fontSize: '12px', textAlign: 'center', padding: '24px' }}>
          Sin salones con actividad
        </div>
      )}
    </div>

    {/* Ventas por tipo de evento */}
    <div className="rd-card" style={{
      padding: '20px 24px',
      display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
    }}>
      <div>
        <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a', marginBottom: '2px' }}>
          Ventas por tipo de evento
        </div>
        <div style={{ fontSize: '11.5px', color: '#64748b', marginBottom: '16px' }}>
          Corporativo, Social y Otros en facturación
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {eventTypeData.map(item => {
            const totalConfirmedAmt = rowsWithGoal.filter(r => r.status === STATUS.CONFIRMADO).reduce((a, r) => a + r.total, 0);
            const sharePct = totalConfirmedAmt > 0 ? (item.amount / totalConfirmedAmt) * 100 : 0;
            return (
              <div key={item.key}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 700, color: '#1e293b' }}>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: item.color }} />
                    {item.label} <span style={{ color: '#64748b', fontWeight: 500 }}>({item.count} eventos)</span>
                  </span>
                  <span style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                    {formatMoneyGT(item.amount)}
                  </span>
                </div>
                <div style={{ height: '8px', borderRadius: '999px', background: '#f1f5f9', overflow: 'hidden', marginBottom: '4px' }}>
                  <div style={{
                    height: '100%', width: `${Math.max(item.amount > 0 ? 3 : 0, sharePct)}%`,
                    background: item.color, borderRadius: '999px',
                  }} />
                </div>
                <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                  {sharePct > 0 ? `${sharePct.toFixed(1)}% de los ingresos confirmados totales` : '0% facturado en el período seleccionado'}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Callout box at bottom */}
      <div style={{
        marginTop: '20px', background: '#f0f9ff', border: '1px solid #bae6fd',
        borderRadius: '8px', padding: '10px 14px', display: 'flex', alignItems: 'center', gap: '10px',
      }}>
        <IconInfoCircle size={16} color="#0284c7" />
        <span style={{ fontSize: '11px', color: '#0369a1', lineHeight: 1.4 }}>
          El segmento <strong>Corporativo</strong> representa la mayor tasa de margen y ocupación durante días de semana.
        </span>
      </div>
    </div>
  </div>
</section>

{/* ── 5. EQUIPO COMERCIAL (RENDIMIENTO INDIVIDUAL) ── */}
<section style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '8px' }}>
    <div>
      <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        EQUIPO COMERCIAL
      </span>
      <h3 style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a', margin: '2px 0 0' }}>
        Rendimiento individual por ejecutivo de ventas
      </h3>
    </div>
    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px' }}>
      <span style={{ color: '#64748b' }}>{sellerMetrics.length} vendedores registrados</span>
      <span style={{ color: '#2563eb', fontWeight: 700, cursor: 'pointer' }}>Ver matriz detallada →</span>
    </div>
  </div>

  {/* Top Sellers Grid (cards with cylinder capsule bars) */}
  {topSellers.length > 0 ? (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
      gap: '12px',
    }}>
      {topSellers.map((s, idx) => {
        const avatarColor = AVATAR_COLORS[idx % AVATAR_COLORS.length];
        return (
          <div
            key={s.id}
            className="rd-card"
            style={{
              padding: '16px 12px 14px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              position: 'relative',
            }}
          >
            {/* Circle initial */}
            <div style={{
              width: '38px', height: '38px', borderRadius: '50%',
              background: avatarColor, color: '#ffffff',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '15px', fontWeight: 800, marginBottom: '8px',
              boxShadow: `0 2px 6px ${avatarColor}40`,
            }}>
              {s.name.charAt(0).toUpperCase()}
            </div>

            {/* Amount */}
            <div style={{ fontSize: '12.5px', fontWeight: 900, color: '#0f172a', letterSpacing: '-0.02em', marginBottom: '8px', textAlign: 'center' }}>
              {formatMoneyGT(s.amount)}
            </div>

            {/* Vertical Cylinder Capsule Bar */}
            <div style={{
              width: '26px', height: '54px', borderRadius: '999px',
              background: '#f1f5f9', border: '1px solid #e2e8f0',
              overflow: 'hidden', display: 'flex', alignItems: 'flex-end',
              marginBottom: '10px',
            }}>
              <div style={{
                width: '100%',
                height: `${Math.max(12, Math.min(100, (s.amount / maxAmt) * 100))}%`,
                background: avatarColor,
                borderRadius: '999px',
                transition: 'height 0.5s ease',
              }} />
            </div>

            {/* Seller Name */}
            <div style={{
              fontSize: '12px', fontWeight: 800, color: '#0f172a',
              textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              maxWidth: '100%', marginBottom: '2px',
            }} title={s.name}>
              {s.name}
            </div>

            {/* Confirmed count */}
            <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 600, marginBottom: '10px', textAlign: 'center' }}>
              {s.confirmed} de {s.total} conf.
            </div>

            {/* Breakdown items */}
            <div style={{ width: '100%', borderTop: '1px solid #f1f5f9', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {s.breakdown.slice(0, 5).map(b => (
                <div key={b.statusKey} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '9.5px', color: '#64748b' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: b.color, display: 'inline-block' }} />
                    {b.shortLabel || b.label}
                  </span>
                  <span style={{ fontWeight: 700, color: '#0f172a' }}>
                    {b.count} <span style={{ color: '#94a3b8', fontWeight: 500 }}>Q {(b.amount / 1000).toFixed(0)}k</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  ) : (
    <div className="rd-card" style={{ padding: '32px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>
      No hay ejecutivos de venta con facturación en el período seleccionado.
    </div>
  )}

  {/* Zero Sellers Compact Row */}
  {zeroSellers.length > 0 && (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fill, minmax(135px, 1fr))',
      gap: '10px',
      marginTop: '4px',
    }}>
      {zeroSellers.map((s, idx) => {
        const color = AVATAR_COLORS[(idx + topSellers.length) % AVATAR_COLORS.length];
        return (
          <div key={s.id} className="rd-card" style={{
            padding: '12px 10px', display: 'flex', flexDirection: 'column', alignItems: 'center',
            boxShadow: '0 1px 2px rgba(0,0,0,0.02)',
          }}>
            <div style={{
              width: '30px', height: '30px', borderRadius: '50%',
              background: color, color: '#ffffff',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '12px', fontWeight: 800, marginBottom: '6px',
            }}>
              {s.name.charAt(0).toUpperCase()}
            </div>
            <div style={{ fontSize: '11px', fontWeight: 800, color: '#0f172a', marginBottom: '2px' }}>
              Q 0.00
            </div>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#334155', textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }} title={s.name}>
              {s.name}
            </div>
            <div style={{ fontSize: '9.5px', color: '#94a3b8', fontWeight: 500, marginTop: '2px' }}>
              {s.total > 0 ? `${s.confirmed} de ${s.total} conf.` : '0 de 0 conf.'}
            </div>
          </div>
        );
      })}
    </div>
  )}
</section>
    </>
  );
}
