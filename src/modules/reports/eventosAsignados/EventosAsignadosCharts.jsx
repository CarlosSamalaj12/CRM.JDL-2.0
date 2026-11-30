import { HelpCircle, Inbox, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ESTADOS, ESTADO_BY_KEY, PAX_BUCKETS, daysSince, formatDuration, getAssignmentDate, parseDateSafe } from './eventosAsignadosUtils';
export function KpiCard({ icon: Icon, label, value, sub, color, desc, calc }) {
  const [tipOpen, setTipOpen] = useState(false);
  const [tipCoords, setTipCoords] = useState(null);
  const cardRef = useRef(null);
  const tipTimerRef = useRef(null);

  const showTip = useCallback(() => {
    if (!desc) return;
    clearTimeout(tipTimerRef.current);
    tipTimerRef.current = setTimeout(() => {
      if (cardRef.current) {
        const r = cardRef.current.getBoundingClientRect();
        setTipCoords({
          top: r.bottom + window.scrollY + 8,
          left: r.left + window.scrollX,
          width: r.width,
        });
        setTipOpen(true);
      }
    }, 200);
  }, [desc]);

  const hideTip = useCallback(() => {
    clearTimeout(tipTimerRef.current);
    setTipOpen(false);
  }, []);

  useEffect(() => () => clearTimeout(tipTimerRef.current), []);

  const tooltip = tipOpen && desc && tipCoords ? createPortal(
    <div
      role="tooltip"
      data-kpi-tooltip
      onMouseEnter={() => clearTimeout(tipTimerRef.current)}
      onMouseLeave={hideTip}
      style={{
        position: 'absolute',
        top: tipCoords.top,
        left: tipCoords.left,
        width: Math.max(tipCoords.width, 280),
        maxWidth: 320,
        background: '#0f172a',
        color: '#f8fafc',
        borderRadius: '12px',
        padding: '12px 14px',
        boxShadow: '0 12px 32px rgba(0, 0, 0, 0.25), 0 2px 6px rgba(0, 0, 0, 0.1)',
        zIndex: 100000,
        fontSize: '12px',
        lineHeight: 1.5,
        pointerEvents: 'auto',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '6px' }}>
        <span style={{ fontSize: '10.5px', fontWeight: 800, color, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</span>
        <button
          type="button"
          onClick={hideTip}
          aria-label="Cerrar"
          style={{
            background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer',
            padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
            marginTop: '-2px',
          }}
        >
          <X size={14} strokeWidth={2.4} />
        </button>
      </div>
      <div style={{ marginBottom: '8px' }}>{desc}</div>
      {calc && (
        <div style={{
          background: 'rgba(255, 255, 255, 0.06)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '8px',
          padding: '6px 8px',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fontSize: '10.5px',
          color: '#cbd5e1',
          lineHeight: 1.45,
        }}>
          <span style={{ color, fontFamily: 'inherit', fontWeight: 700 }}>⚙ Cálculo: </span>
          {calc}
        </div>
      )}
      <div style={{
        position: 'absolute', top: -6, left: 16,
        width: 12, height: 12,
        background: '#0f172a',
        transform: 'rotate(45deg)',
        borderRadius: '2px',
      }} />
    </div>,
    document.body
  ) : null;

  return (
    <div
      ref={cardRef}
      onMouseEnter={showTip}
      onMouseLeave={hideTip}
      style={{
        background: `linear-gradient(135deg, ${color}08, ${color}02)`,
        border: `1px solid ${color}30`,
        borderRadius: '12px', padding: '12px 14px',
        display: 'flex', flexDirection: 'column', gap: '2px',
        minWidth: '150px',
        position: 'relative',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <span style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: '22px', height: '22px', borderRadius: '6px',
          background: `${color}15`, color,
        }}>
          {Icon ? <Icon size={13} strokeWidth={2.4} /> : null}
        </span>
        <span style={{ fontSize: '9.5px', fontWeight: 800, color, textTransform: 'uppercase', letterSpacing: '0.04em', flex: 1, whiteSpace: 'pre-line', lineHeight: 1.15 }}>{label}</span>
        {desc && (
          <span
            role="button"
            tabIndex={0}
            aria-label={`¿Qué mide ${label}?`}
            onClick={(e) => { e.stopPropagation(); tipOpen ? hideTip() : showTip(); }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tipOpen ? hideTip() : showTip(); } }}
            style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              width: 16, height: 16, aspectRatio: '1 / 1',
              minWidth: 16, minHeight: 16, maxWidth: 16, maxHeight: 16,
              padding: 0, border: 'none', borderRadius: '50%',
              boxSizing: 'border-box',
              background: `${color}18`, color,
              cursor: 'help', transition: 'background 0.15s, transform 0.15s',
              flexShrink: 0, flexGrow: 0,
              outline: 'none',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = `${color}30`; e.currentTarget.style.transform = 'scale(1.15)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = `${color}18`; e.currentTarget.style.transform = 'scale(1)'; }}
            onFocus={(e) => { e.currentTarget.style.boxShadow = `0 0 0 2px ${color}40`; }}
            onBlur={(e) => { e.currentTarget.style.boxShadow = 'none'; }}
          >
            <HelpCircle size={11} strokeWidth={2.6} />
          </span>
        )}
      </div>
      <strong style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a', lineHeight: 1.1 }}>{value}</strong>
      {sub && <span style={{ fontSize: '9.5px', color: '#64748b', fontWeight: 600 }}>{sub}</span>}
      {tooltip}
    </div>
  );
}

export function Th({ label, sortKey, sortIcon, onSort }) {
  return (
    <th onClick={() => onSort(sortKey)} style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
        {label} <span style={{ fontSize: '10px', color: '#94a3b8' }}>{sortIcon(sortKey)}</span>
      </span>
    </th>
  );
}

export function EstadoPill({ estado }) {
  const meta = ESTADO_BY_KEY[estado] || { label: estado, color: '#94a3b8' };
  return (
    <span style={{
      fontSize: '10.5px', fontWeight: 800, padding: '3px 8px', borderRadius: '999px',
      background: `${meta.color}18`, border: `1px solid ${meta.color}40`, color: meta.color,
      textTransform: 'uppercase', letterSpacing: '0.04em',
    }}>{meta.label}</span>
  );
}

export function EmptyHint({ text }) {
  return (
    <div style={{
      textAlign: 'center', color: '#94a3b8', padding: '40px 20px',
      border: '2px dashed #cbd5e1', borderRadius: '14px', background: '#f8fafc',
    }}>
      <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: '50%', background: '#e2e8f0', color: '#64748b', marginBottom: '8px' }}>
        <Inbox size={22} strokeWidth={2.2} />
      </div>
      <div style={{ fontWeight: 800, fontSize: '13px', color: '#64748b' }}>{text}</div>
    </div>
  );
}

export function VendorBars({ rows, onSegmentClick, activeEstados }) {
  const maxTotal = Math.max(1, ...rows.map(r => r.total));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {rows.map((r) => {
        const isNoVendor = !r.vendorId;
        return (
          <div key={r.vendorId || '__sin_asignar__'} style={{
            display: 'flex', alignItems: 'center', gap: '10px',
            padding: '6px 0',
          }}>
            <div className="reports-ea-vendor-label" style={{ width: '160px', fontSize: '12px', fontWeight: 700, color: isNoVendor ? '#d97706' : '#0f172a', flexShrink: 0 }}>
              {r.name}
              {isNoVendor && <span style={{ fontSize: '9.5px', color: '#d97706', marginLeft: '4px' }}>(pendiente)</span>}
            </div>
            <div style={{ flex: 1, display: 'flex', height: '22px', borderRadius: '6px', overflow: 'hidden', background: '#f1f5f9' }}>
              {ESTADOS.map(s => {
                const count = r.byEstado[s.key] || 0;
                if (count === 0) return null;
                const w = (count / maxTotal) * 100;
                const active = activeEstados.has(s.key);
                return (
                  <div
                    key={s.key}
                    onClick={() => onSegmentClick(s.key)}
                    title={`${s.label}: ${count}`}
                    style={{
                      width: `${w}%`, background: s.color, cursor: 'pointer',
                      opacity: activeEstados.size > 0 && !active ? 0.3 : 1,
                      outline: active ? `2px solid #0f172a` : 'none',
                      transition: 'opacity 0.2s, outline 0.2s',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      color: '#ffffff', fontSize: '10px', fontWeight: 800,
                      minWidth: count > 0 ? '4px' : 0,
                    }}
                  >
                    {w > 8 ? count : ''}
                  </div>
                );
              })}
            </div>
            <div style={{ width: '40px', textAlign: 'right', fontSize: '12px', fontWeight: 800, color: '#0f172a' }}>
              {r.total}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TimeSeriesChart({ buckets, hovered, setHovered }) {
  const maxCount = Math.max(1, ...buckets.map(b => b.count));
  const maxResp = Math.max(1, ...buckets.map(b => b.avgRespMs || 0));
  const chartH = 240;
  const padL = 40, padR = 50, padT = 10, padB = 30;
  const innerW = Math.max(0, buckets.length * 32 - 10);

  return (
    <div style={{ overflowX: 'auto' }}>
      <div style={{ display: 'flex', minWidth: innerW + padL + padR + 20 }}>
        {/* Y axis (count) */}
        <div style={{ width: padL, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', paddingBottom: padB, paddingTop: padT, height: chartH, flexShrink: 0 }}>
          {[1, 0.75, 0.5, 0.25, 0].map((p, i) => (
            <span key={i} style={{ fontSize: '9px', fontWeight: 700, color: '#94a3b8', textAlign: 'right', lineHeight: '12px' }}>
              {Math.round(maxCount * p)}
            </span>
          ))}
        </div>
        <div style={{ position: 'relative', height: chartH, flex: 1, minWidth: innerW + 20 }}>
          {/* grid lines */}
          {[0.25, 0.5, 0.75, 1].map((p, i) => (
            <div key={i} style={{
              position: 'absolute', left: 0, right: 0, top: padT + (chartH - padT - padB) * (1 - p),
              height: 1, background: '#f1f5f9', borderTop: '1px dashed #e2e8f0', pointerEvents: 'none',
            }} />
          ))}
          {/* bars */}
          <div style={{
            position: 'absolute', top: padT, left: 0, right: 0, bottom: padB,
            display: 'flex', alignItems: 'flex-end', gap: '4px',
          }}>
            {buckets.map((b, i) => {
              const h = (b.count / maxCount) * (chartH - padT - padB);
              const isHov = hovered === i;
              return (
                <div
                  key={b.key}
                  onMouseEnter={() => setHovered(i)}
                  onMouseLeave={() => setHovered(null)}
                  style={{ flex: '0 0 28px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', position: 'relative' }}
                >
                  {isHov && (
                    <div style={{
                      position: 'absolute', bottom: `calc(${h}px + 28px)`, left: '50%', transform: 'translateX(-50%)',
                      background: '#0f172a', color: '#fff', padding: '4px 8px', borderRadius: '6px',
                      fontSize: '10px', fontWeight: 700, whiteSpace: 'nowrap', zIndex: 10,
                      pointerEvents: 'none',
                    }}>
                      {b.count} eventos
                      {b.avgRespMs !== null && <div style={{ fontSize: '9px', color: '#94a3b8' }}>resp. prom. {formatDuration(b.avgRespMs)}</div>}
                    </div>
                  )}
                  <div style={{
                    width: '100%', height: `${h}px`,
                    background: isHov ? '#0d9488' : 'linear-gradient(180deg, #14b8a6, #0d9488)',
                    borderRadius: '4px 4px 0 0', transition: 'background 0.15s',
                  }} />
                  <span style={{ fontSize: '9px', color: '#94a3b8', fontWeight: 700, position: 'absolute', bottom: -22, whiteSpace: 'nowrap' }}>
                    {b.label}
                  </span>
                </div>
              );
            })}
          </div>
          {/* Y axis right (response time) */}
          <div style={{
            position: 'absolute', right: 0, top: padT, bottom: padB,
            width: padR - 6, display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
            pointerEvents: 'none',
          }}>
            {[1, 0.75, 0.5, 0.25, 0].map((p, i) => (
              <span key={i} style={{ fontSize: '9px', fontWeight: 700, color: '#ec4899', textAlign: 'right', lineHeight: '12px' }}>
                {formatDuration(maxResp * p)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function FunnelChart({ stages }) {
  const max = Math.max(1, ...stages.map(s => s.count));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '8px 0' }}>
      {stages.map((s, i) => {
        const w = (s.count / max) * 100;
        const next = stages[i + 1];
        const dropPct = next && s.count > 0 ? Math.round((next.count / s.count) * 100) : null;
        return (
          <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '140px', fontSize: '11.5px', fontWeight: 800, color: s.color }}>{s.label}</div>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{
                height: '32px',
                width: `${Math.max(2, w)}%`,
                background: `linear-gradient(90deg, ${s.color}, ${s.color}cc)`,
                borderRadius: '6px',
                display: 'flex', alignItems: 'center', justifyContent: 'flex-end',
                paddingRight: '10px',
                color: '#ffffff', fontSize: '12px', fontWeight: 900,
                minWidth: '40px',
                boxShadow: `0 2px 6px ${s.color}30`,
              }}>{s.count}</div>
              {dropPct !== null && (
                <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 700, whiteSpace: 'nowrap' }}>
                  ↓ {dropPct}% avanza
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function HeatmapChart({ matrix, max, hovered, setHovered }) {
  const days = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const getColor = (v) => {
    if (!v) return '#f1f5f9';
    const intensity = max > 0 ? v / max : 0;
    // 0 → gris muy claro, 1 → teal fuerte
    const a = 0.12 + intensity * 0.78;
    return `rgba(20, 184, 166, ${a})`;
  };
  return (
    <div style={{ overflowX: 'auto' }}>
      <div style={{ display: 'inline-block', minWidth: '660px' }}>
        {/* Header de horas */}
        <div style={{ display: 'grid', gridTemplateColumns: '40px repeat(24, 1fr)', gap: '2px', marginBottom: '2px' }}>
          <div />
          {Array.from({ length: 24 }, (_, h) => (
            <div key={h} style={{ fontSize: '8px', color: '#94a3b8', fontWeight: 700, textAlign: 'center' }}>
              {h % 3 === 0 ? String(h).padStart(2, '0') : ''}
            </div>
          ))}
        </div>
        {/* Filas por día */}
        {days.map((d, dow) => (
          <div key={d} style={{ display: 'grid', gridTemplateColumns: '40px repeat(24, 1fr)', gap: '2px', marginBottom: '2px' }}>
            <div style={{ fontSize: '10px', color: '#475569', fontWeight: 800, display: 'flex', alignItems: 'center' }}>{d}</div>
            {Array.from({ length: 24 }, (_, h) => {
              const v = matrix[dow][h];
              const isHov = hovered && hovered.dow === dow && hovered.hr === h;
              return (
                <div
                  key={h}
                  onMouseEnter={() => setHovered({ dow, hr: h, val: v })}
                  onMouseLeave={() => setHovered(null)}
                  title={`${d} ${String(h).padStart(2,'0')}:00 — ${v} eventos`}
                  style={{
                    height: '24px', borderRadius: '3px',
                    background: getColor(v),
                    outline: isHov ? '2px solid #0f172a' : 'none',
                    cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '9px', color: v > max * 0.5 ? '#ffffff' : '#475569', fontWeight: 700,
                    position: 'relative',
                  }}
                >
                  {v > 0 && (h % 6 === 0 || isHov) ? v : ''}
                  {isHov && (
                    <div style={{
                      position: 'absolute', bottom: '110%', left: '50%', transform: 'translateX(-50%)',
                      background: '#0f172a', color: '#fff', padding: '3px 6px', borderRadius: '4px',
                      fontSize: '10px', fontWeight: 700, whiteSpace: 'nowrap', zIndex: 10, pointerEvents: 'none',
                    }}>
                      {d} {String(h).padStart(2,'0')}:00 — {v} eventos
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
        <div style={{ display: 'flex', gap: '4px', alignItems: 'center', marginTop: '10px', fontSize: '9px', color: '#94a3b8', fontWeight: 700 }}>
          <span>Menos</span>
          {[0, 0.25, 0.5, 0.75, 1].map(p => (
            <div key={p} style={{ width: 20, height: 12, background: getColor(max * p), borderRadius: '2px' }} />
          ))}
          <span>Más</span>
        </div>
      </div>
    </div>
  );
}

export function TopList({ title, items, total, Icon: TitleIcon }) {
  const top = items.slice(0, 5);
  const max = Math.max(1, ...top.map(i => i.count));
  return (
    <div style={{
      background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px 14px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: 800, color: '#0f172a', marginBottom: '10px' }}>
        {TitleIcon && <TitleIcon size={14} strokeWidth={2.3} style={{ color: '#0d9488' }} />}
        {title}
      </div>
      {top.length === 0 ? (
        <div style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 600 }}>Sin datos</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {top.map((it) => {
            const w = (it.count / max) * 100;
            const pct = total > 0 ? Math.round((it.count / total) * 100) : 0;
            return (
              <div key={`${title}-${it.name}`} title={it.name}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px', marginBottom: '2px' }}>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.name}</span>
                  <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 700, flexShrink: 0 }}>{it.count} · {pct}%</span>
                </div>
                <div style={{ height: '6px', background: '#f1f5f9', borderRadius: '999px', overflow: 'hidden' }}>
                  <div style={{ width: `${w}%`, height: '100%', background: 'linear-gradient(90deg, #0d9488, #14b8a6)', borderRadius: '999px' }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function PaxBucketsChart({ leads }) {
  const counts = PAX_BUCKETS.map(b => ({
    ...b,
    count: leads.filter(l => (Number(l.pax) || 0) >= b.min && (Number(l.pax) || 0) <= b.max).length,
  }));
  const max = Math.max(1, ...counts.map(c => c.count));
  return (
    <div className="reports-pax-buckets-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px' }}>
      {counts.map(b => {
        const w = (b.count / max) * 100;
        return (
          <div key={b.key} style={{
            background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px',
            padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '4px',
          }}>
            <span style={{ fontSize: '10px', fontWeight: 800, color: '#7c3aed', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{b.label} PAX</span>
            <strong style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a', lineHeight: 1.1 }}>{b.count}</strong>
            <div style={{ height: '5px', background: '#f1f5f9', borderRadius: '999px', overflow: 'hidden' }}>
              <div style={{ width: `${w}%`, height: '100%', background: 'linear-gradient(90deg, #8b5cf6, #a78bfa)', borderRadius: '999px' }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function StaleList({ leads, onClick }) {
  return (
    <div className="reports-table-wrap" style={{ maxHeight: '320px', overflow: 'auto' }}>
      <table className="reports-table" style={{ minWidth: '700px' }}>
        <thead>
          <tr>
            <th>Cliente</th>
            <th>Vendedor</th>
            <th>Estado</th>
            <th>Sin seguimiento</th>
            <th>Asignado hace</th>
          </tr>
        </thead>
        <tbody>
          {leads.map(l => {
            const last = parseDateSafe(l.ultimoSeguimientoEn);
            const { date: asignado } = getAssignmentDate(l);
            const ref = last || asignado;
            const dSin = daysSince(ref);
            const dAsig = daysSince(asignado);
            return (
              <tr key={l.id} onClick={() => onClick(l.id)} style={{ cursor: 'pointer' }}>
                <td><strong>{l.nombreCliente || '—'}</strong></td>
                <td>{l.vendedorNombre || <span style={{ color: '#d97706' }}>Sin asignar</span>}</td>
                <td><EstadoPill estado={l.estado} /></td>
                <td>
                  <span style={{ fontSize: '10.5px', fontWeight: 800, color: dSin >= 14 ? '#ef4444' : '#f97316' }}>
                    {dSin !== null ? `${dSin} d` : '—'}
                  </span>
                </td>
                <td style={{ fontSize: '11px', color: '#475569' }}>{dAsig !== null ? `${dAsig} d` : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}