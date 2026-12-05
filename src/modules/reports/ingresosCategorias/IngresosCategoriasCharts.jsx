import { formatMoney } from '../../../utils/numberToWords';

function CategoryGlyph({ categoryKey, size = 18, color = 'currentColor' }) {
  if (categoryKey === 'alimentosBebidas') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 2v20M21 2v4a3 3 0 0 1-3 3M18 9a3 3 0 0 1-3-3V2M6 2v6a3 3 0 0 0 3 3 3 3 0 0 0 3-3V2M9 11v11" />
      </svg>
    );
  }
  if (categoryKey === 'hospedajeJdl') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1" />
      </svg>
    );
  }
  if (categoryKey === 'hospedajeTerceros') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <polyline points="9 22 9 12 15 12 15 22" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="16.5" y1="9.4" x2="7.5" y2="4.21" />
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
      <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
      <line x1="12" y1="22.08" x2="12" y2="12" />
    </svg>
  );
}

function formatCompactMoney(amount) {
  const v = Number(amount || 0);
  if (v >= 1_000_000) return `Q ${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 10_000) return `Q ${(v / 1_000).toFixed(1)}K`;
  return formatMoney(v);
}

export default function IngresosCategoriasCharts({
  categoryData = [],
  grandTotal = 0,
  selectedCategory = 'all',
  onToggleCategory,
}) {
  const maxAmount = categoryData.length > 0 ? Math.max(...categoryData.map((c) => c.totalAmount)) : 0;
  const radius = 74;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * radius;

  // Segmentos de la gráfica Donut SVG
  let accumulatedPct = 0;
  const donutSegments = categoryData
    .filter((c) => c.totalAmount > 0 && grandTotal > 0)
    .map((cat) => {
      const share = cat.totalAmount / grandTotal;
      const dashLength = share * circumference;
      const dashOffset = -accumulatedPct * circumference;
      accumulatedPct += share;
      return { ...cat, dashLength, dashOffset };
    });

  const selectedCatObj = categoryData.find((c) => c.key === selectedCategory) || null;

  return (
    <section className="ric-analytics-grid">
      {/* Izquierda (40%): Donut Chart interactivo */}
      <div className="ric-panel-card">
        <div className="ric-panel-head">
          <div>
            <span className="ric-panel-eyebrow">Participación</span>
            <h3 className="ric-panel-title">Participación por Categoría</h3>
          </div>
        </div>

        <div className="ric-donut-wrap">
          <div className="ric-donut-svg-box">
            <svg width="196" height="196" viewBox="0 0 196 196" role="img" aria-label="Participación por categoría">
              <circle
                cx="98"
                cy="98"
                r={radius}
                fill="none"
                stroke="#f1f5f9"
                strokeWidth={strokeWidth}
              />
              {donutSegments.map((seg) => {
                const isSelected = selectedCategory === seg.key;
                const isDimmed = selectedCategory !== 'all' && !isSelected;
                return (
                  <circle
                    key={seg.key}
                    cx="98"
                    cy="98"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isSelected ? strokeWidth + 4 : strokeWidth}
                    strokeDasharray={`${Math.max(0, seg.dashLength - 2)} ${circumference}`}
                    strokeDashoffset={seg.dashOffset}
                    transform="rotate(-90 98 98)"
                    style={{
                      cursor: 'pointer',
                      opacity: isDimmed ? 0.35 : 1,
                      transition: 'all 0.25s ease',
                    }}
                    onClick={() => onToggleCategory(seg.key)}
                  >
                    <title>{`${seg.label}: ${formatMoney(seg.totalAmount)} (${seg.pct.toFixed(1)}%)`}</title>
                  </circle>
                );
              })}
            </svg>
            <div className="ric-donut-center">
              <span className="ric-donut-center-label">
                {selectedCatObj ? selectedCatObj.shortLabel : 'Total Neto'}
              </span>
              <span className="ric-donut-center-value ric-tabular">
                {formatCompactMoney(selectedCatObj ? selectedCatObj.totalAmount : grandTotal)}
              </span>
            </div>
          </div>

          <div className="ric-donut-legend">
            {categoryData.map((cat) => {
              const isSelected = selectedCategory === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  className={`ric-legend-item ${isSelected ? 'is-selected' : ''}`}
                  style={{ '--cat-color': cat.color }}
                  onClick={() => onToggleCategory(cat.key)}
                  title={`Filtrar detalle por ${cat.label}`}
                >
                  <span className="ric-legend-left">
                    <span className="ric-legend-dot" style={{ background: cat.color }} />
                    <span className="ric-legend-name">{cat.shortLabel}</span>
                  </span>
                  <span className="ric-legend-pct ric-tabular">{cat.pct.toFixed(1)}%</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Derecha (60%): Tarjetas de Distribución Interactiva */}
      <div className="ric-panel-card">
        <div className="ric-panel-head">
          <div>
            <span className="ric-panel-eyebrow">Distribución por categoría</span>
            <h3 className="ric-panel-title">Distribución Interactiva (clic para filtrar detalle)</h3>
          </div>
          {selectedCategory !== 'all' && (
            <button
              type="button"
              className="ric-link-btn"
              onClick={() => onToggleCategory('all')}
            >
              Ver todas
            </button>
          )}
        </div>

        <div className="ric-cat-list">
          {categoryData.map((cat) => {
            const barPct = maxAmount > 0 ? (cat.totalAmount / maxAmount) * 100 : 0;
            const isSelected = selectedCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                className={`ric-cat-card ${isSelected ? 'is-selected' : ''}`}
                style={{ '--cat-color': cat.color, '--cat-soft': cat.softBg }}
                onClick={() => onToggleCategory(cat.key)}
              >
                <div className="ric-cat-card-top">
                  <div className="ric-cat-card-info">
                    <div
                      className="ric-cat-icon-box"
                      style={{ background: `${cat.color}16`, color: cat.color }}
                    >
                      <CategoryGlyph categoryKey={cat.key} size={19} color={cat.color} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="ric-cat-name-row">
                        <span className="ric-cat-name">{cat.label}</span>
                        {isSelected && (
                          <span
                            className="ric-cat-active-badge"
                            style={{ background: cat.color }}
                          >
                            Filtrado
                          </span>
                        )}
                      </div>
                      <div className="ric-cat-meta">
                        {cat.eventCount} {cat.eventCount === 1 ? 'evento' : 'eventos'} · {cat.itemCount}{' '}
                        {cat.itemCount === 1 ? 'servicio' : 'servicios'}
                      </div>
                    </div>
                  </div>

                  <div className="ric-cat-amount-box">
                    <div className="ric-cat-amount ric-tabular">{formatMoney(cat.totalAmount)}</div>
                    <div className="ric-cat-share ric-tabular">{cat.pct.toFixed(1)}% del total</div>
                  </div>
                </div>

                <div className="ric-progress-track">
                  <div
                    className="ric-progress-fill"
                    style={{
                      width: `${cat.totalAmount > 0 ? Math.max(2, barPct) : 0}%`,
                      background: `linear-gradient(90deg, ${cat.color}, ${cat.color}cc)`,
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
