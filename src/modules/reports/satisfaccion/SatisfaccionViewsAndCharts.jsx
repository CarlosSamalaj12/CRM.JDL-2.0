import { useState } from 'react';
import { OPERATIVA_STATUS, fmtMonth, getRatingColor } from './satisfaccionUtils';
import { downloadEventDetailPdf } from './satisfaccionExport';
export function IconAlertTriangle({ size = 14, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

export function OperativaView({ operativaData, operativaMetrics, operativaBySection, onSelectEvent }) {
  if (!operativaMetrics || operativaMetrics.totalItems === 0) {
    return (
      <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '60px', textAlign: 'center', color: '#94a3b8' }}>
        <div style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>No hay check lists operativos en el período seleccionado.</div>
        <div style={{ fontSize: '12.5px' }}>Asigna plantillas operativas a eventos para supervisar el cumplimiento.</div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      {/* KPIs Operativos */}
      <div>
        <div style={{ fontSize: '11px', fontWeight: 800, color: '#64748b', letterSpacing: '0.6px', textTransform: 'uppercase', marginBottom: '10px' }}>
          RESUMEN GENERAL & KPIS OPERATIVOS
        </div>
        <div className="reports-mobile-kpi-2x2" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
          <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '18px 20px', borderTop: '3px solid #2563eb' }}>
            <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>ÍTEMS TOTALES AUDITADOS</span>
            <div style={{ fontSize: '36px', fontWeight: 900, color: '#0f172a', marginTop: '10px' }}>{operativaMetrics.totalItems}</div>
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>En {operativaMetrics.eventsCount} eventos registrados</div>
          </div>

          <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '18px 20px', borderTop: '3px solid #10b981' }}>
            <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>CUMPLIMIENTO GLOBAL</span>
            <div style={{ fontSize: '36px', fontWeight: 900, color: '#059669', marginTop: '10px' }}>{operativaMetrics.completionPct.toFixed(0)}%</div>
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>{operativaMetrics.completed} de {operativaMetrics.totalItems} completados</div>
          </div>

          <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '18px 20px', borderTop: '3px solid #f59e0b' }}>
            <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>EN PROCESO</span>
            <div style={{ fontSize: '36px', fontWeight: 900, color: '#d97706', marginTop: '10px' }}>{operativaMetrics.totalDist.en_proceso}</div>
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>Actividades en seguimiento operativo</div>
          </div>

          <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '18px 20px', borderTop: '3px solid #ef4444' }}>
            <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>PENDIENTES</span>
            <div style={{ fontSize: '36px', fontWeight: 900, color: '#dc2626', marginTop: '10px' }}>{operativaMetrics.totalDist.pendiente}</div>
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>Puntos pendientes antes de apertura</div>
          </div>
        </div>
      </div>

      {/* Gráficos Operativos: Donut y Barras por Sección */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '16px' }}>
        <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '20px 24px' }}>
          <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>DISTRIBUCIÓN OPERACIONAL</span>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: '4px 0 16px 0' }}>Estado de Ítems Auditados</h3>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', gap: '20px', flexWrap: 'wrap' }}>
            <ExecutiveDonutChart
              dist={operativaMetrics.totalDist}
              total={operativaMetrics.totalItems}
              customLevels={[
                { value: 'cumplido', color: '#10b981' },
                { value: 'en_proceso', color: '#f59e0b' },
                { value: 'pendiente', color: '#94a3b8' },
                { value: 'no_aplica', color: '#64748b' },
              ]}
              centerSubLabel="ítems"
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: '1 1 180px' }}>
              {Object.entries(OPERATIVA_STATUS).map(([key, st]) => {
                const cnt = operativaMetrics.totalDist[key] || 0;
                const pct = operativaMetrics.totalItems > 0 ? (cnt / operativaMetrics.totalItems) * 100 : 0;
                return (
                  <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: st.dot }} />
                      <span style={{ fontWeight: 600, color: '#334155' }}>{st.label}</span>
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

        <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '20px 24px' }}>
          <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>CUMPLIMIENTO POR ÁREA</span>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: '4px 0 16px 0' }}>Avance por Sección</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {operativaBySection.map((sec, idx) => (
              <div key={idx}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                  <span>{sec.section}</span>
                  <span style={{ color: '#059669' }}>{sec.completionPct.toFixed(0)}% ({sec.done}/{sec.total})</span>
                </div>
                <div style={{ height: '6px', borderRadius: '9999px', background: '#f1f5f9', overflow: 'hidden' }}>
                  <div style={{ height: '100%', background: '#10b981', width: `${sec.completionPct}%`, borderRadius: '9999px' }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tabla de Eventos Operativos */}
      <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '22px 24px' }}>
        <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: '0 0 16px 0' }}>
          Seguimiento de Checklists por Evento
        </h3>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead>
              <tr style={{ borderBottom: '1.5px solid #e2e8f0', background: '#f8fafc' }}>
                <th style={{ padding: '10px 8px', textAlign: 'left', width: '32px', color: '#64748b', fontWeight: 800 }}>#</th>
                <th style={{ padding: '10px 10px', textAlign: 'left', color: '#64748b', fontWeight: 800 }}>EVENTO & FECHA</th>
                <th style={{ padding: '10px 10px', textAlign: 'left', color: '#64748b', fontWeight: 800 }}>SALÓN</th>
                <th style={{ padding: '10px 10px', textAlign: 'left', color: '#64748b', fontWeight: 800 }}>CHECK LIST</th>
                <th style={{ padding: '10px 10px', textAlign: 'center', color: '#64748b', fontWeight: 800 }}>AVANCE</th>
                <th style={{ padding: '10px 10px', textAlign: 'center', color: '#64748b', fontWeight: 800 }}>DISTRIBUCIÓN</th>
              </tr>
            </thead>
            <tbody>
              {operativaData.map((ev, idx) => (
                <tr
                  key={ev.eventId}
                  onClick={() => onSelectEvent(ev.eventId)}
                  style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer' }}
                  onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <td style={{ padding: '12px 8px', color: '#94a3b8', fontWeight: 700 }}>{idx + 1}</td>
                  <td style={{ padding: '12px 10px' }}>
                    <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase' }}>{ev.eventName}</div>
                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>{ev.date} · {ev.salon}</div>
                  </td>
                  <td style={{ padding: '12px 10px', color: '#334155', fontWeight: 600 }}>{ev.salon}</td>
                  <td style={{ padding: '12px 10px' }}>
                    <span style={{ background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', padding: '3px 8px', borderRadius: '6px', fontSize: '10px', fontWeight: 800 }}>
                      {ev.templateNames[0] || 'CHECK OPERATIVO'}
                    </span>
                  </td>
                  <td style={{ padding: '12px 10px', textAlign: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center' }}>
                      <div style={{ width: '80px', height: '6px', borderRadius: '9999px', background: '#f1f5f9', overflow: 'hidden' }}>
                        <div style={{ height: '100%', background: '#10b981', width: `${ev.completionPct}%` }} />
                      </div>
                      <span style={{ fontWeight: 800, color: '#059669' }}>{ev.completionPct.toFixed(0)}%</span>
                    </div>
                  </td>
                  <td style={{ padding: '12px 10px', textAlign: 'center' }}>
                    <div style={{ display: 'flex', gap: '4px', justifyContent: 'center', flexWrap: 'wrap' }}>
                      <span style={{ background: '#ecfdf5', color: '#059669', padding: '2px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700 }}>
                        ✓ {ev.distribution.cumplido}
                      </span>
                      <span style={{ background: '#fffbeb', color: '#d97706', padding: '2px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700 }}>
                        ● {ev.distribution.en_proceso}
                      </span>
                      <span style={{ background: '#fef2f2', color: '#dc2626', padding: '2px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700 }}>
                        ● {ev.distribution.pendiente}
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ─── Executive Donut Chart SVG ───
export function ExecutiveDonutChart({ dist, total, customLevels, centerSubLabel }) {
  const size = 150;
  const stroke = 18;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  const levels = customLevels || [
    { value: 'excelente', color: '#10b981' },
    { value: 'bueno', color: '#06b6d4' },
    { value: 'regular', color: '#f59e0b' },
    { value: 'malo', color: '#ef4444' },
    { value: 'muy_malo', color: '#b91c1c' },
  ];

  if (!total || total === 0) {
    return (
      <div style={{ width: size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#f1f5f9" strokeWidth={stroke} />
        </svg>
        <span style={{ position: 'absolute', fontSize: '12px', color: '#94a3b8', fontWeight: 700 }}>Sin datos</span>
      </div>
    );
  }

  let offset = 0;
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#f1f5f9" strokeWidth={stroke} />
        {levels.map(lv => {
          const cnt = dist[lv.value] || 0;
          if (cnt === 0) return null;
          const len = (cnt / total) * circumference;
          const circleSeg = (
            <circle
              key={lv.value}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={lv.color}
              strokeWidth={stroke}
              strokeDasharray={`${len} ${circumference - len}`}
              strokeDashoffset={-offset}
              strokeLinecap="round"
            />
          );
          offset += len;
          return circleSeg;
        })}
      </svg>
      <div style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
      }}>
        <span style={{ fontSize: '10px', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.6px' }}>TOTAL</span>
        <span style={{ fontSize: '24px', fontWeight: 900, color: '#0f172a', lineHeight: 1 }}>{total}</span>
        <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 600 }}>{centerSubLabel || 'calificaciones'}</span>
      </div>
    </div>
  );
}

// ─── Executive Trend Chart SVG ───
export function ExecutiveTrendChart({ data, globalAvg }) {
  const W = 460;
  const H = 160;
  const padL = 28;
  const padR = 24;
  const padT = 24;
  const padB = 28;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  // Si no hay suficientes meses, simulamos o mostramos el punto actual
  const pointsData = (data && data.length > 0) ? data : [{ month: new Date().toISOString().slice(0, 7), avg: globalAvg || 9.2 }];

  const yLabels = [0, 5, 10];
  const pts = pointsData.map((d, i) => {
    const x = pointsData.length === 1 ? padL + innerW / 2 : padL + (i / (pointsData.length - 1)) * innerW;
    const y = padT + (1 - Math.max(0, Math.min(10, d.avg)) / 10) * innerH;
    return { x, y, d };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)} ${padT + innerH} L${pts[0].x.toFixed(1)} ${padT + innerH} Z`;

  const lastPt = pts[pts.length - 1];

  return (
    <div style={{ width: '100%', overflow: 'hidden' }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
        <defs>
          <linearGradient id="trendGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Ejes Y con líneas discontinuas */}
        {yLabels.map(val => {
          const y = padT + (1 - val / 10) * innerH;
          return (
            <g key={val}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#f1f5f9" strokeDasharray="3 4" />
              <text x={padL - 8} y={y + 3.5} textAnchor="end" fontSize="10" fontWeight="700" fill="#94a3b8">{val}</text>
            </g>
          );
        })}

        {/* Área sombreada */}
        <path d={areaPath} fill="url(#trendGradient)" />

        {/* Línea Verde Curvada */}
        <path d={linePath} fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

        {/* Nodos de puntos */}
        {pts.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="4.5" fill="#ffffff" stroke="#10b981" strokeWidth="2.5" />
            {/* Texto del mes en X */}
            <text x={p.x} y={H - 6} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#64748b">
              {fmtMonth(p.d.month)}
            </text>
          </g>
        ))}

        {/* Badge destacado sobre el último punto */}
        {lastPt && (
          <g transform={`translate(${lastPt.x - 18}, ${lastPt.y - 24})`}>
            <rect width="36" height="18" rx="4" fill="#0f172a" />
            <text x="18" y="12" textAnchor="middle" fontSize="10.5" fontWeight="900" fill="#ffffff">
              {lastPt.d.avg.toFixed(1)}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

// ─── Vista de Inspección Individual del Evento ───
export function SingleEventInspectionView({ event, isOperativa, onBack }) {
  if (!event) return null;

  return (
    <div className="reports-page-container" style={{ background: '#f8fafc', minHeight: '100vh', padding: '24px' }}>
      <div style={{ maxWidth: '1000px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        {/* Header de retorno */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <button
            type="button"
            onClick={onBack}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              color: '#334155',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            ← Volver al Reporte Ejecutivo
          </button>

          <button
            type="button"
            onClick={() => downloadEventDetailPdf(event, isOperativa)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
              borderRadius: '8px',
              background: '#2563eb',
              border: 'none',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Descargar PDF del Evento
          </button>
        </div>

        {/* Tarjeta de Resumen del Evento */}
        <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
            <div>
              <span style={{ fontSize: '11px', fontWeight: 800, color: '#2563eb', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                DETALLE DE AUDITORÍA
              </span>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a', margin: '4px 0' }}>{event.eventName}</h2>
              <div style={{ fontSize: '12.5px', color: '#64748b' }}>
                {event.date} · {event.salon} · Estado: <strong>{event.status}</strong>
              </div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '10.5px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                {isOperativa ? 'AVANCE CUMPLIDO' : 'CALIFICACIÓN OBTENIDA'}
              </div>
              <div style={{ fontSize: '28px', fontWeight: 900, color: isOperativa ? '#10b981' : getRatingColor(event.avg) }}>
                {isOperativa ? `${event.completionPct.toFixed(0)}%` : `${event.avg.toFixed(1)} / 10`}
              </div>
            </div>
          </div>
        </div>

        {/* Tabla Punto por Punto */}
        <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '20px' }}>
          <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', margin: '0 0 14px 0' }}>
            Auditoría Punto por Punto ({event.items.length} ítems)
          </h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
            <thead>
              <tr style={{ borderBottom: '1.5px solid #e2e8f0', background: '#f8fafc' }}>
                <th style={{ padding: '8px', textAlign: 'left', width: '32px', color: '#64748b' }}>#</th>
                <th style={{ padding: '8px', textAlign: 'left', color: '#64748b' }}>Sección</th>
                <th style={{ padding: '8px', textAlign: 'left', color: '#64748b' }}>Punto Evaluado</th>
                <th style={{ padding: '8px', textAlign: 'center', color: '#64748b' }}>{isOperativa ? 'Estado' : 'Nivel'}</th>
                <th style={{ padding: '8px', textAlign: 'left', color: '#64748b' }}>Comentario</th>
              </tr>
            </thead>
            <tbody>
              {event.items.map((it, idx) => (
                <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '10px 8px', color: '#94a3b8' }}>{idx + 1}</td>
                  <td style={{ padding: '10px 8px', color: '#2563eb', fontWeight: 700 }}>{it.sectionName}</td>
                  <td style={{ padding: '10px 8px', color: '#0f172a', fontWeight: 600 }}>{it.text}</td>
                  <td style={{ padding: '10px 8px', textAlign: 'center' }}>
                    <span style={{
                      padding: '2px 8px',
                      borderRadius: '9999px',
                      fontSize: '11px',
                      fontWeight: 700,
                      background: '#f1f5f9',
                      color: '#334155',
                    }}>
                      {isOperativa ? it.status : it.rating}
                    </span>
                  </td>
                  <td style={{ padding: '10px 8px', color: '#64748b', fontStyle: it.comment ? 'italic' : 'normal' }}>
                    {it.comment || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ─── Modal: Configurar Alertas ───
export function AlertConfigModal({ config, onSave, onClose }) {
  const [minScore, setMinScore] = useState(config.minScore || 8.5);
  const [emailAlerts, setEmailAlerts] = useState(config.emailAlerts ?? true);
  const [criticalIncidents, setCriticalIncidents] = useState(config.criticalIncidents ?? true);
  const [notifyTo, setNotifyTo] = useState(config.notifyTo || 'calidad@jardinesdellago.com');

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 99999,
      background: 'rgba(15,23,42,0.6)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '20px',
    }}>
      <div style={{
        background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0',
        width: '100%', maxWidth: '480px', padding: '24px',
        boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '18px' }}>🔔</span>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>Configurar Alertas de Calidad</h3>
          </div>
          <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', fontSize: '18px', cursor: 'pointer', color: '#94a3b8' }}>✕</button>
        </div>

        <p style={{ fontSize: '12.5px', color: '#64748b', margin: '0 0 16px 0' }}>
          Define los umbrales de alerta para recibir notificaciones cuando la calificación o incidencias requieran atención inmediata.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '4px' }}>
              Umbral mínimo de calificación aceptable
            </label>
            <input
              type="number"
              min="1"
              max="10"
              step="0.1"
              value={minScore}
              onChange={e => setMinScore(parseFloat(e.target.value) || 8.0)}
              style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '13px' }}
            />
            <span style={{ fontSize: '11px', color: '#94a3b8' }}>Eventos con score menor a este valor dispararán alerta.</span>
          </div>

          <div>
            <label style={{ fontSize: '12px', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '4px' }}>
              Correo(s) de notificación
            </label>
            <input
              type="text"
              value={notifyTo}
              onChange={e => setNotifyTo(e.target.value)}
              style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '13px' }}
            />
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: '#334155', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={criticalIncidents}
              onChange={e => setCriticalIncidents(e.target.checked)}
            />
            Notificar automáticamente al registrar calificación "Malo" o "Muy Malo"
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: '#334155', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={emailAlerts}
              onChange={e => setEmailAlerts(e.target.checked)}
            />
            Enviar resumen semanal a gerencia general
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '22px' }}>
          <button
            type="button"
            onClick={onClose}
            style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => onSave({ minScore, emailAlerts, criticalIncidents, notifyTo })}
            style={{ padding: '8px 18px', borderRadius: '8px', border: 'none', background: '#2563eb', color: '#ffffff', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
          >
            Guardar Configuración
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Modal: Comentarios de Clientes del Evento ───
export function CustomerCommentsModal({ event, onClose }) {
  if (!event) return null;

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 99999,
      background: 'rgba(15,23,42,0.6)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '20px',
    }}>
      <div style={{
        background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0',
        width: '100%', maxWidth: '580px', maxHeight: '80vh', display: 'flex', flexDirection: 'column',
        boxShadow: '0 20px 40px rgba(0,0,0,0.2)', overflow: 'hidden',
      }}>
        <div style={{ padding: '18px 22px', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f8fafc' }}>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 800, color: '#2563eb', textTransform: 'uppercase' }}>COMENTARIOS DEL CLIENTE</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>{event.eventName}</div>
          </div>
          <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', fontSize: '18px', cursor: 'pointer', color: '#94a3b8' }}>✕</button>
        </div>

        <div style={{ padding: '20px 22px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {event.comments.length === 0 ? (
            <div style={{ color: '#94a3b8', textAlign: 'center', padding: '20px' }}>Sin comentarios registrados en este evento.</div>
          ) : (
            event.comments.map((c, i) => (
              <div key={i} style={{ padding: '12px 14px', borderRadius: '8px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#2563eb' }}>{c.section}</span>
                  <span style={{
                    padding: '1px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700,
                    background: c.rating === 'malo' || c.rating === 'muy_malo' ? '#fef2f2' : '#ecfdf5',
                    color: c.rating === 'malo' || c.rating === 'muy_malo' ? '#dc2626' : '#059669',
                  }}>
                    {c.rating}
                  </span>
                </div>
                <div style={{ fontSize: '13px', color: '#0f172a', fontStyle: 'italic', lineHeight: 1.4 }}>
                  “{c.text}”
                </div>
                {c.itemText && (
                  <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '6px' }}>
                    Referente a: {c.itemText}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div style={{ padding: '14px 22px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', background: '#f8fafc' }}>
          <button
            type="button"
            onClick={onClose}
            style={{ padding: '8px 18px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#334155', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}