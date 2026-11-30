import { formatMoney } from '../../../utils/numberToWords';
import { useEffect, useRef, useState } from 'react';
import { IconCheckCircle, TeamIcon } from './ProyeccionMetasIcons';
export default function TeamChartSection({ tp, index = 0 }) {
  const { userRows, allTiers, maxBarAmount, theme, name, members } = tp;
  const [hoveredBar, setHoveredBar] = useState(null);
  const [hoveredBarPos, setHoveredBarPos] = useState(null);
  const [animationPhase, setAnimationPhase] = useState('complete');
  const [visibleBars, setVisibleBars] = useState(9999);
  const animationKeyRef = useRef(0);
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (userRows.length > 0) {
      if (isFirstRender.current) {
        isFirstRender.current = false;
        setAnimationPhase('complete');
        setVisibleBars(userRows.length);
        return;
      }
      animationKeyRef.current += 1;
      const currentKey = animationKeyRef.current;
      setAnimationPhase('initial');
      setVisibleBars(0);
      let interval;
      const timer = setTimeout(() => {
        if (currentKey !== animationKeyRef.current) return;
        setAnimationPhase('animating');
        let i = 0;
        interval = setInterval(() => {
          i++;
          if (currentKey !== animationKeyRef.current) { clearInterval(interval); return; }
          setVisibleBars(i);
          if (i >= userRows.length) {
            clearInterval(interval);
            setAnimationPhase('complete');
          }
        }, 25);
      }, 100);
      return () => {
        clearTimeout(timer);
        if (interval) clearInterval(interval);
      };
    }
  }, [userRows]);

  const sectionStyle = (delay) => ({
    opacity: animationPhase === 'initial' ? 0 : 1,
    transform: animationPhase === 'initial' ? 'translateY(20px)' : 'translateY(0)',
    transition: `opacity 0.5s ease ${delay}ms, transform 0.5s ease ${delay}ms`,
  });

  const hoveredRow = (hoveredBar !== null && userRows[hoveredBar]) ? userRows[hoveredBar] : null;
  const teamSales = userRows.reduce((s, r) => s + r.currentSales, 0);
  const teamPotential = userRows.reduce((s, r) => s + r.potential, 0);
  const teamGap = userRows.reduce((s, r) => s + r.neededForNext, 0);
  const teamComplete = userRows.filter(r => r.hasTiers && r.gapStatus === 'complete').length;
  const teamOnTrack = userRows.filter(r => r.hasTiers && r.gapStatus === 'on_track').length;
  const teamNeedBoost = userRows.filter(r => r.hasTiers && r.gapStatus === 'needs_boost').length;
  const teamWithTiers = userRows.filter(r => r.hasTiers).length;

  return (
    <section
      className="reports-hero-panel"
      style={{ gap: '12px', borderTop: `4px solid ${theme.color}`, ...sectionStyle(200) }}
    >
      <div style={{
        background: `linear-gradient(135deg, ${theme.bg}, #ffffff)`,
        borderRadius: '12px', padding: '14px 20px',
        display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap',
      }}>
        <div style={{
          width: '44px', height: '44px', background: theme.color, borderRadius: '12px',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: `0 4px 10px ${theme.color}40`,
        }}>
          {typeof theme.icon === 'string' ? <TeamIcon name={theme.icon} size={22} color="#ffffff" /> : theme.icon}
        </div>
        <div style={{ flex: 1, minWidth: '200px' }}>
          <div style={{ fontSize: '9px', fontWeight: 800, color: theme.textColor, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Equipo
          </div>
          <h3 className="reports-section-title" style={{ margin: 0, color: theme.textColor }}>
            {name}
          </h3>
          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
            {members.length} miembro{members.length !== 1 ? 's' : ''} · {teamWithTiers} con metas configuradas · {allTiers.length} niveles de meta
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ textAlign: 'center', minWidth: '90px' }}>
            <div style={{ fontSize: '9px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Ventas</div>
            <div style={{ fontSize: '15px', fontWeight: 900, color: '#10b981' }}>{formatMoney(teamSales)}</div>
          </div>
          <div style={{ textAlign: 'center', minWidth: '90px' }}>
            <div style={{ fontSize: '9px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Pendiente</div>
            <div style={{ fontSize: '15px', fontWeight: 900, color: '#8b5cf6' }}>{formatMoney(teamPotential)}</div>
          </div>
          <div style={{ textAlign: 'center', minWidth: '90px' }}>
            <div style={{ fontSize: '9px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }} title="Monto que falta para alcanzar la siguiente meta del equipo">Faltante sgte. meta</div>
            <div style={{ fontSize: '15px', fontWeight: 900, color: '#f59e0b' }}>{formatMoney(teamGap)}</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          {teamComplete > 0 && <span style={{ fontSize: '9px', fontWeight: 700, padding: '3px 8px', borderRadius: '999px', background: '#d1fae5', color: '#065f46' }}>✓ {teamComplete} alcanzada{teamComplete !== 1 ? 's' : ''}</span>}
          {teamOnTrack > 0 && <span style={{ fontSize: '9px', fontWeight: 700, padding: '3px 8px', borderRadius: '999px', background: '#dbeafe', color: '#1e40af' }}>{teamOnTrack} en camino</span>}
          {teamNeedBoost > 0 && <span style={{ fontSize: '9px', fontWeight: 700, padding: '3px 8px', borderRadius: '999px', background: '#fef3c7', color: '#92400e' }}>{teamNeedBoost} por impulsar</span>}
        </div>
      </div>

      <div className="reports-chart-scroll-wrap" style={{
        background: '#ffffff', borderRadius: '14px', padding: '24px 20px 20px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.06), 0 4px 12px rgba(0,0,0,0.04)',
        border: '1px solid #f1f5f9',
        overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%', maxWidth: '100%',
      }}>
        <div style={{ display: 'flex', alignItems: 'stretch', gap: '8px', minHeight: '320px', minWidth: '480px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: '80px', flexShrink: 0, paddingBottom: '28px' }}>
            {[100, 80, 60, 40, 20, 0].map(pct => (
              <span key={pct} style={{ fontSize: '9px', fontWeight: 700, color: '#94a3b8', textAlign: 'right', lineHeight: '12px' }}>
                {formatMoney(maxBarAmount * pct / 100)}
              </span>
            ))}
          </div>
          <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end', gap: '8px', position: 'relative', minHeight: '280px' }}>
            {[20, 40, 60, 80].map(pct => (
              <div key={pct} style={{
                position: 'absolute', left: 0, right: 0, bottom: `${pct}%`,
                height: '1px', background: '#f1f5f9', pointerEvents: 'none',
                borderTop: '1px dashed #e2e8f0',
              }} />
            ))}
            {allTiers.map((tier, tIdx) => {
              const tierPct = maxBarAmount > 0 ? (tier.amount / maxBarAmount) * 100 : 0;
              if (tierPct <= 0 || tierPct >= 100) return null;
              return (
                <div key={`tier_${tier.name}_${tier.amount}`} style={{
                  position: 'absolute', left: 0, right: 0, bottom: `${tierPct}%`,
                  height: '1.5px',
                  background: tIdx === allTiers.length - 1 ? theme.color : theme.color + '99',
                  borderTop: tIdx === allTiers.length - 1 ? `1.5px solid ${theme.color}` : `1.5px dashed ${theme.color}`,
                  pointerEvents: 'none', zIndex: 1,
                  boxShadow: `0 0 4px ${theme.color}40`,
                }}>
                  <span style={{
                    position: 'absolute', right: '6px', top: '-10px',
                    fontSize: '8px', fontWeight: 800, color: theme.textColor,
                    background: '#fff', padding: '2px 7px', borderRadius: '6px',
                    border: `1px solid ${theme.color}`, whiteSpace: 'nowrap',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                  }}>
                    {tier.name} · {formatMoney(tier.amount)}
                  </span>
                </div>
              );
            })}
            {userRows.filter(r => r.hasTiers).length === 0 ? (
              <div style={{
                position: 'absolute', inset: 0, display: 'flex',
                alignItems: 'center', justifyContent: 'center',
                fontSize: '13px', fontWeight: 700, color: '#94a3b8',
                flexDirection: 'column', gap: '8px',
              }}>
                <span style={{ fontSize: '32px' }}>📭</span>
                <span>Este equipo no tiene vendedores con metas configuradas</span>
              </div>
            ) : (
              userRows.filter(r => r.hasTiers).map((r, i) => {
                const isHovered = hoveredBar === i;
                const salesPct = maxBarAmount > 0 ? (r.currentSales / maxBarAmount) * 100 : 0;
                const gapPct = maxBarAmount > 0 && r.neededForNext > 0 ? (r.neededForNext / maxBarAmount) * 100 : 0;
                const potentialPct = maxBarAmount > 0 ? (r.potential / maxBarAmount) * 100 : 0;
                const hasSales = r.currentSales > 0;
                const hasPotential = r.potential > 0;
                const isComplete = r.gapStatus === 'complete';
                return (
                  <div
                    key={r.userId}
                    style={{
                      flex: '1 1 0', minWidth: '90px', maxWidth: '150px', height: '100%',
                      display: 'flex', flexDirection: 'column', justifyContent: 'flex-end',
                      alignItems: 'center', position: 'relative', cursor: 'pointer', gap: '1px',
                    }}
                    onMouseEnter={(e) => {
                      setHoveredBar(i);
                      const rect = e.currentTarget.getBoundingClientRect();
                      setHoveredBarPos({ x: rect.left + rect.width / 2, y: rect.top });
                    }}
                    onMouseLeave={() => { setHoveredBar(null); setHoveredBarPos(null); }}
                  >
                    <div style={{
                      position: 'absolute', bottom: 0, left: 0, right: 0, height: '100%',
                      display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: '3px',
                    }}>
                      {r.neededForNext > 0 && (
                        <div title={`Gap: ${formatMoney(r.neededForNext)}`} style={{
                          position: 'relative', flex: 1, maxWidth: '22%',
                          height: `${Math.max(gapPct, 2)}%`,
                          background: isHovered ? 'linear-gradient(180deg, #d97706, #f59e0b)' : 'linear-gradient(180deg, #fbbf24, #fcd34d)',
                          borderRadius: '3px 3px 0 0', border: '1px dashed #d97706',
                          opacity: i < visibleBars ? 0.55 : 0,
                          transition: 'opacity 0.35s ease, height 0.35s ease',
                          boxShadow: isHovered ? '0 0 6px rgba(245,158,11,0.4)' : 'none', minHeight: '3px',
                        }}>
                          <div style={{
                            position: 'absolute', top: '-14px', left: '50%', transform: 'translateX(-50%)',
                            fontSize: '7px', fontWeight: 900, color: '#92400e',
                            background: '#fff', padding: '1px 3px', borderRadius: '3px', border: '1px solid #fcd34d',
                            whiteSpace: 'nowrap',
                          }}>
                            {formatMoney(r.neededForNext)}
                          </div>
                        </div>
                      )}
                      <div title={`Ventas: ${formatMoney(r.currentSales)}`} style={{
                        position: 'relative', flex: 1, maxWidth: '30%',
                        height: `${Math.max(hasSales ? Math.max(4, salesPct) : 2, 0)}%`,
                        background: isHovered ? 'linear-gradient(180deg, #059669, #10b981)' : 'linear-gradient(180deg, #10b981, #34d399)',
                        borderRadius: '3px 3px 0 0',
                        opacity: i < visibleBars ? 1 : (animationPhase === 'initial' ? 0 : 1),
                        transition: 'opacity 0.35s ease, height 0.35s ease',
                        boxShadow: isHovered && hasSales ? '0 0 8px rgba(16,185,129,0.4)' : 'none',
                        minHeight: hasSales ? '4px' : '2px',
                        outline: isComplete ? '1.5px solid #059669' : 'none',
                        outlineOffset: isComplete ? '-1px' : 0,
                      }}>
                        {isComplete ? (
                          <div style={{ position: 'absolute', top: '-10px', left: '50%', transform: 'translateX(-50%)', display: 'flex' }}>
                            <IconCheckCircle size={12} color="#059669" />
                          </div>
                        ) : hasSales && (
                          <div style={{
                            position: 'absolute', top: '-14px', left: '50%', transform: 'translateX(-50%)',
                            fontSize: '7px', fontWeight: 900, color: '#047857',
                            background: '#fff', padding: '1px 3px', borderRadius: '3px', border: '1px solid #6ee7b7',
                            whiteSpace: 'nowrap',
                          }}>
                            {formatMoney(r.currentSales)}
                          </div>
                        )}
                      </div>
                      {hasPotential && (
                        <div title={`Pendiente: ${formatMoney(r.potential)}`} style={{
                          position: 'relative', flex: 1, maxWidth: '30%',
                          height: `${Math.max(Math.max(4, potentialPct), 2)}%`,
                          background: isHovered ? 'linear-gradient(180deg, #7c3aed, #8b5cf6)' : 'linear-gradient(180deg, #a78bfa, #c4b5fd)',
                          borderRadius: '3px 3px 0 0',
                          opacity: i < visibleBars ? 0.85 : 0,
                          transition: 'opacity 0.35s ease, height 0.35s ease',
                          boxShadow: isHovered ? '0 0 8px rgba(139,92,246,0.4)' : 'none',
                          minHeight: '4px', border: '1px solid #8b5cf6',
                        }}>
                          <div style={{
                            position: 'absolute', top: '-14px', left: '50%', transform: 'translateX(-50%)',
                            fontSize: '7px', fontWeight: 900, color: '#7c3aed',
                            background: '#fff', padding: '1px 3px', borderRadius: '3px', border: '1px solid #c4b5fd',
                            whiteSpace: 'nowrap',
                          }}>
                            {formatMoney(r.potential)}
                          </div>
                        </div>
                      )}
                    </div>
                    {r.nextTier && (
                      <div style={{
                        position: 'absolute', top: '2px', left: '50%', transform: 'translateX(-50%)',
                        fontSize: '8px', fontWeight: 900, color: '#f59e0b',
                        textShadow: '0 1px 2px rgba(0,0,0,0.15)', whiteSpace: 'nowrap',
                      }}>
                        {r.nextTier.name}
                      </div>
                    )}
                    <div style={{
                      fontSize: '9px', fontWeight: 700,
                      color: isHovered ? '#0f172a' : '#64748b',
                      position: 'absolute', bottom: '-20px', left: 0, right: 0,
                      textAlign: 'center', lineHeight: 1.1,
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                      {r.name.split(' ').slice(0, 2).join(' ')}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
        <div style={{ display: 'flex', marginTop: '28px', fontSize: '9px', fontWeight: 700, color: '#94a3b8', paddingLeft: '88px' }}>
          <span>Equipo {name} · {userRows.filter(r => r.hasTiers).length} vendedores</span>
        </div>
      </div>

      {hoveredRow && hoveredBarPos && (
        <div style={{
          position: 'fixed',
          left: `${Math.min(hoveredBarPos.x, window.innerWidth - 300)}px`,
          top: `${Math.max(10, hoveredBarPos.y - 10)}px`,
          transform: 'translate(-50%, -100%)',
          zIndex: 99999, pointerEvents: 'none',
        }}>
          <div style={{
            background: '#0f172a', color: '#fff', padding: '12px 16px',
            borderRadius: '12px', fontSize: '11px', fontWeight: 600,
            boxShadow: '0 12px 32px rgba(0,0,0,0.35)', minWidth: '260px', maxWidth: '340px',
            animation: 'tooltipFadeIn 0.15s ease-out both',
          }}>
            <div style={{ fontSize: '14px', fontWeight: 900, marginBottom: '6px' }}>
              {hoveredRow.name}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 10px', fontSize: '10px' }}>
              <span style={{ color: '#94a3b8' }}>Ventas</span>
              <span style={{ fontWeight: 800, color: '#10b981' }}>{formatMoney(hoveredRow.currentSales)}</span>
              {hoveredRow.potential > 0 && (
                <>
                  <span style={{ color: '#94a3b8' }}>Pendiente</span>
                  <span style={{ fontWeight: 800, color: '#a78bfa' }}>{formatMoney(hoveredRow.potential)}</span>
                  <span style={{ color: '#94a3b8' }}>Si cierra todo</span>
                  <span style={{ fontWeight: 800, color: '#c4b5fd' }}>{formatMoney(hoveredRow.currentSales + hoveredRow.potential)}</span>
                </>
              )}
              {hoveredRow.reachedTier && (
                <>
                  <span style={{ color: '#94a3b8' }}>Tier</span>
                  <span style={{ fontWeight: 700, color: '#f59e0b' }}>{hoveredRow.reachedTier.name} ({hoveredRow.reachedTier.percentage}%)</span>
                </>
              )}
              {hoveredRow.nextTier ? (
                <>
                  <span style={{ color: '#94a3b8' }}>Siguiente</span>
                  <span style={{ fontWeight: 700, color: '#60a5fa' }}>{hoveredRow.nextTier.name} (Q {hoveredRow.nextTier.amount.toLocaleString()})</span>
                  <span style={{ color: '#94a3b8' }}>Falta meta</span>
                  <span style={{ fontWeight: 800, color: '#f59e0b' }}>{formatMoney(hoveredRow.neededForNext)}</span>
                  <span style={{ color: '#94a3b8' }}>Prom./día</span>
                  <span style={{ fontWeight: 700, color: '#cbd5e1' }}>{formatMoney(hoveredRow.dailyAvg)}</span>
                  <span style={{ color: '#94a3b8' }}>Proyectado</span>
                  <span style={{ fontWeight: 800, color: '#60a5fa' }}>{formatMoney(hoveredRow.projectedTotal)}</span>
                </>
              ) : (
                <span style={{ gridColumn: '1 / -1', color: '#94a3b8', fontStyle: 'italic' }}>Meta máxima alcanzada</span>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}