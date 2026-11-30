import { useState } from 'react';
import { money } from './institucionUtils';

export function SmoothAreaChart({ data, height = 210 }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!data || data.length === 0) {
    return (
      <div style={{ padding: '36px', border: '1px dashed #cbd5e1', borderRadius: '14px', color: '#64748b', background: '#f8fafc', fontWeight: 700, textAlign: 'center' }}>
        Sin registros de consumo en el rango de fechas.
      </div>
    );
  }

  const W = 620;
  const H = height;
  const padL = 60;
  const padR = 24;
  const padT = 24;
  const padB = 36;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const maxVal = Math.max(1, ...data.map((d) => d.amount));
  const points = data.map((d, i) => {
    const x = data.length === 1 ? padL + innerW / 2 : padL + (i / (data.length - 1)) * innerW;
    const y = padT + (1 - d.amount / maxVal) * innerH;
    return { x, y, d, i };
  });

  // Curva Bézier cúbica suave
  const createSmoothPath = (pts) => {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    let path = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cp1x = p0.x + (p1.x - p0.x) / 2;
      const cp1y = p0.y;
      const cp2x = p0.x + (p1.x - p0.x) / 2;
      const cp2y = p1.y;
      path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return path;
  };

  const linePath = createSmoothPath(points);
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${padT + innerH} L ${points[0].x} ${padT + innerH} Z`;

  // Gridlines Y
  const gridSteps = [0, 0.5, 1];

  return (
    <div style={{ position: 'relative', width: '100%', overflow: 'hidden' }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', overflow: 'visible' }}>
        <defs>
          <linearGradient id="instAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#2563eb" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Líneas horizontales de guía */}
        {gridSteps.map((pct) => {
          const y = padT + (1 - pct) * innerH;
          const val = maxVal * pct;
          return (
            <g key={pct}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" strokeWidth="1" />
              <text x={padL - 10} y={y + 4} textAnchor="end" fontSize="10" fill="#94a3b8" fontWeight="600">
                {val >= 1000 ? `Q ${(val / 1000).toFixed(0)}k` : `Q ${val.toFixed(0)}`}
              </text>
            </g>
          );
        })}

        {/* Área sombreada */}
        <path d={areaPath} fill="url(#instAreaGrad)" />

        {/* Línea principal */}
        <path d={linePath} fill="none" stroke="#2563eb" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />

        {/* Puntos y etiquetas X */}
        {points.map((pt) => {
          const isHovered = hoveredIdx === pt.i;
          return (
            <g key={pt.i} onMouseEnter={() => setHoveredIdx(pt.i)} onMouseLeave={() => setHoveredIdx(null)} style={{ cursor: 'pointer' }}>
              {/* Etiqueta X (mes) */}
              <text x={pt.x} y={padT + innerH + 18} textAnchor="middle" fontSize="10" fill="#64748b" fontWeight={isHovered ? '800' : '600'}>
                {pt.d.label}
              </text>

              {/* Punto circular interactivo */}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isHovered ? 6 : 3.5}
                fill="#ffffff"
                stroke="#2563eb"
                strokeWidth={isHovered ? 3 : 2}
                style={{ transition: 'all 0.15s ease' }}
              />

              {/* Tooltip flotante al pasar el cursor */}
              {isHovered && (
                <g>
                  <rect
                    x={Math.max(10, Math.min(W - 120, pt.x - 55))}
                    y={Math.max(4, pt.y - 42)}
                    width="110"
                    height="32"
                    rx="8"
                    fill="#0f172a"
                    filter="drop-shadow(0 4px 6px rgba(0,0,0,0.15))"
                  />
                  <text x={Math.max(10, Math.min(W - 120, pt.x - 55)) + 55} y={Math.max(4, pt.y - 42) + 14} textAnchor="middle" fontSize="10" fontWeight="700" fill="#94a3b8">
                    {pt.d.count} evento(s)
                  </text>
                  <text x={Math.max(10, Math.min(W - 120, pt.x - 55)) + 55} y={Math.max(4, pt.y - 42) + 26} textAnchor="middle" fontSize="11" fontWeight="800" fill="#38bdf8">
                    {money(pt.d.amount)}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// Gráfico Donut de Estados
export function InteractiveDonutChart({ statusData, totalEvents }) {
  const size = 170;
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  if (!statusData.length || totalEvents === 0) {
    return (
      <div style={{ padding: '24px', border: '1px dashed #cbd5e1', borderRadius: '14px', color: '#64748b', background: '#f8fafc', fontWeight: 700, textAlign: 'center' }}>
        Sin eventos para mostrar.
      </div>
    );
  }

  let cumulativePercent = 0;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '24px', flexWrap: 'wrap', justifyContent: 'center' }}>
      <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#f1f5f9" strokeWidth={strokeWidth} />
          {statusData.map((item) => {
            const pct = item.count / totalEvents;
            const strokeDasharray = `${pct * circumference} ${circumference}`;
            const strokeDashoffset = -cumulativePercent * circumference;
            cumulativePercent += pct;
            return (
              <circle
                key={item.label}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={item.color}
                strokeWidth={strokeWidth}
                strokeDasharray={strokeDasharray}
                strokeDashoffset={strokeDashoffset}
                style={{ transition: 'stroke-dashoffset 0.4s ease' }}
              />
            );
          })}
        </svg>
        <div style={{
          position: 'absolute', inset: 0,
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          pointerEvents: 'none',
        }}>
          <span style={{ fontSize: '10px', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total</span>
          <span style={{ fontSize: '24px', fontWeight: 900, color: '#0f172a', lineHeight: 1 }}>{totalEvents}</span>
          <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 600 }}>reservas</span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1, minWidth: '180px' }}>
        {statusData.map((item) => {
          const pct = Math.round((item.count / totalEvents) * 100);
          return (
            <div key={item.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: item.color, flexShrink: 0 }} />
                <span style={{ fontWeight: 700, color: '#1e293b' }}>{item.label}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <strong style={{ color: '#0f172a' }}>{item.count}</strong>
                <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 600 }}>({pct}%)</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Barras Horizontales con Porcentajes
export function HorizontalBarRanking({ items, maxVal, showAmount = true, emptyText = 'Sin datos disponibles.' }) {
  if (!items.length) {
    return (
      <div style={{ padding: '24px', border: '1px dashed #cbd5e1', borderRadius: '14px', color: '#64748b', background: '#f8fafc', fontWeight: 700, textAlign: 'center' }}>
        {emptyText}
      </div>
    );
  }

  const computedMax = maxVal || Math.max(1, ...items.map((i) => i.amount || i.count));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {items.map((item, idx) => {
        const val = item.amount !== undefined ? item.amount : item.count;
        const pct = Math.max(4, Math.min(100, (val / computedMax) * 100));
        return (
          <div key={item.label || idx} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', maxWidth: '70%', overflow: 'hidden' }}>
                <span style={{ fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {item.label}
                </span>
                {item.subtitle && (
                  <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 600 }}>{item.subtitle}</span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>{item.count} evento(s)</span>
                {showAmount && item.amount !== undefined && (
                  <strong style={{ color: '#0f172a', fontWeight: 800 }}>{money(item.amount)}</strong>
                )}
              </div>
            </div>
            <div style={{ height: '7px', background: '#f1f5f9', borderRadius: '999px', overflow: 'hidden' }}>
              <div style={{
                height: '100%',
                width: `${pct}%`,
                background: item.color || 'linear-gradient(90deg, #2563eb, #3b82f6)',
                borderRadius: '999px',
                transition: 'width 0.4s cubic-bezier(0.2, 0, 0, 1)',
              }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
