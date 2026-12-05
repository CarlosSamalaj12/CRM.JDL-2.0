import { useState, useMemo } from 'react';
import { formatMoney } from '../../../utils/numberToWords';
import { CATEGORY_DEFINITIONS, formatDisplayDate } from './ingresosCategoriasUtils';

export default function IngresosCategoriasLedger({
  ledgerRef,
  categoryData = [],
  totalItemsCount = 0,
  selectedCategory = 'all',
  onSelectCategory,
  selectedMonthKey = 'all',
  selectedMonthLabel = '',
  onClearMonthFilter,
  search = '',
  onSearchChange,
  sortBy = 'date_asc',
  onSortChange,
  viewMode = 'event',
  onViewModeChange,
  filteredData,
  periodLabel = '',
  onResetAllFilters,
}) {
  const { items = [], groupedByEvent = [], filteredTotalGtq = 0, filteredEventCount = 0, filteredItemCount = 0 } = filteredData || {};

  // Colapsados por defecto: al hacer clic en un evento se despliegan sus servicios de la categoría filtrada
  const [expandedGroups, setExpandedGroups] = useState(() => new Set());
  const [expandAllMode, setExpandAllMode] = useState(false);

  const countByCat = useMemo(() => {
    const map = new Map();
    for (const c of categoryData) {
      map.set(c.key, c.itemCount || 0);
    }
    return map;
  }, [categoryData]);

  const activeCategoryObj = CATEGORY_DEFINITIONS.find((c) => c.key === selectedCategory) || null;
  const headingCategory = activeCategoryObj ? activeCategoryObj.label : 'Todas las Categorías';
  const headingPeriod = selectedMonthKey !== 'all' && selectedMonthLabel ? selectedMonthLabel : periodLabel;
  const hasActiveLedgerFilter = selectedCategory !== 'all' || selectedMonthKey !== 'all' || Boolean(search.trim());

  const isGroupExpanded = (groupKey) => {
    if (expandAllMode) return !expandedGroups.has(groupKey);
    return expandedGroups.has(groupKey);
  };

  const toggleGroup = (groupKey) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) next.delete(groupKey);
      else next.add(groupKey);
      return next;
    });
  };

  const handleToggleExpandAll = () => {
    setExpandAllMode((prev) => !prev);
    setExpandedGroups(new Set());
  };

  return (
    <section ref={ledgerRef} className="ric-panel-card">
      <div className="ric-panel-head">
        <div>
          <span className="ric-panel-eyebrow">Desglose Ítem por Ítem</span>
          <h3 className="ric-panel-title">
            Detalle de Servicios — {headingCategory} · {headingPeriod}
          </h3>
        </div>
        <div className="ric-segmented" role="tablist" aria-label="Modo de visualización del detalle">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'event'}
            className={`ric-segmented-btn ${viewMode === 'event' ? 'is-active' : ''}`}
            onClick={() => onViewModeChange('event')}
          >
            Agrupado por Evento
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'service'}
            className={`ric-segmented-btn ${viewMode === 'service' ? 'is-active' : ''}`}
            onClick={() => onViewModeChange('service')}
          >
            Por Servicio
          </button>
        </div>
      </div>

      {/* Píldoras de categoría + buscador + orden */}
      <div className="ric-ledger-toolbar">
        <div className="ric-cat-pills">
          <button
            type="button"
            className={`ric-cat-pill ${selectedCategory === 'all' ? 'is-active' : ''}`}
            style={{ '--pill-color': '#0f172a' }}
            onClick={() => onSelectCategory('all')}
          >
            <span>Todas</span>
            <span className="ric-cat-pill-count ric-tabular">{totalItemsCount}</span>
          </button>
          {CATEGORY_DEFINITIONS.map((cat) => {
            const isActive = selectedCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                className={`ric-cat-pill ${isActive ? 'is-active' : ''}`}
                style={{ '--pill-color': cat.color }}
                onClick={() => onSelectCategory(isActive ? 'all' : cat.key)}
              >
                <span>{cat.label}</span>
                <span className="ric-cat-pill-count ric-tabular">{countByCat.get(cat.key) || 0}</span>
              </button>
            );
          })}
        </div>

        <div className="ric-ledger-controls">
          <div className="ric-search-box">
            <span className="ric-search-icon" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </span>
            <input
              type="text"
              className="ric-search-input"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Buscar servicio, evento, salón o vendedor..."
            />
          </div>

          <select
            className="ric-select"
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value)}
            aria-label="Ordenar servicios"
          >
            <option value="date_asc">Fecha (más antiguo primero)</option>
            <option value="date_desc">Fecha (más reciente primero)</option>
            <option value="amount_desc">Mayor monto</option>
            <option value="amount_asc">Menor monto</option>
            <option value="event_asc">Evento A-Z</option>
          </select>
        </div>
      </div>

      {/* Franja resumen del filtro activo */}
      <div className="ric-summary-ribbon">
        <div>
          Mostrando <strong className="ric-tabular">{filteredItemCount}</strong>{' '}
          {filteredItemCount === 1 ? 'servicio' : 'servicios'} en{' '}
          <strong className="ric-tabular">{filteredEventCount}</strong>{' '}
          {filteredEventCount === 1 ? 'evento' : 'eventos'} · Total filtrado:{' '}
          <strong className="ric-tabular" style={{ color: activeCategoryObj?.color || '#059669' }}>
            {formatMoney(filteredTotalGtq)}
          </strong>
        </div>

        <div className="ric-summary-actions">
          {selectedMonthKey !== 'all' && (
            <button type="button" className="ric-link-btn" onClick={onClearMonthFilter}>
              Quitar mes ({selectedMonthLabel})
            </button>
          )}
          {viewMode === 'event' && groupedByEvent.length > 0 && (
            <button type="button" className="ric-link-btn" onClick={handleToggleExpandAll}>
              {expandAllMode ? 'Colapsar todos' : 'Expandir todos'}
            </button>
          )}
          {hasActiveLedgerFilter && (
            <button type="button" className="ric-link-btn" onClick={onResetAllFilters}>
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {/* Estado vacío */}
      {items.length === 0 ? (
        <div className="ric-empty-state">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <div className="ric-empty-title">No se encontraron servicios con los filtros aplicados</div>
          <div style={{ fontSize: '12px' }}>
            Prueba cambiando de categoría, ampliando el rango de fechas o limpiando la búsqueda.
          </div>
        </div>
      ) : viewMode === 'service' ? (
        <>
          {/* Vista Desktop: Tabla Plana Por Servicio */}
          <div className="ric-table-desktop">
            <table className="ric-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Evento / Salón</th>
                  <th>Servicio</th>
                  <th style={{ textAlign: 'center' }}>Cant.</th>
                  <th style={{ textAlign: 'right' }}>Precio Unit.</th>
                  <th style={{ textAlign: 'right' }}>Monto Neto GTQ</th>
                  <th>Vendedor</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id}>
                    <td style={{ whiteSpace: 'nowrap', fontWeight: 700 }} className="ric-tabular">
                      {formatDisplayDate(it.serviceDate)}
                    </td>
                    <td>
                      <div className="ric-event-title">{it.eventName}</div>
                      <div className="ric-event-sub">
                        {it.salon}
                        {it.clientName ? ` · ${it.clientName}` : ''}
                      </div>
                    </td>
                    <td>
                      <div className="ric-service-name">{it.serviceName}</div>
                      <div className="ric-service-tags">
                        <span
                          className="ric-tag is-cat"
                          style={{ color: it.categoryColor, background: `${it.categoryColor}12`, borderColor: `${it.categoryColor}35` }}
                        >
                          {it.categoryLabel}
                        </span>
                        {it.originalCategory && it.originalCategory !== 'Sin categoría' && (
                          <span className="ric-tag">
                            {it.subcategory ? `${it.originalCategory} · ${it.subcategory}` : it.originalCategory}
                          </span>
                        )}
                        {it.isUsd && <span className="ric-tag is-usd">USD → GTQ</span>}
                      </div>
                    </td>
                    <td style={{ textAlign: 'center', fontWeight: 700 }} className="ric-tabular">
                      {it.qty}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} className="ric-tabular">
                      {formatMoney(it.unitPriceGtq)}
                    </td>
                    <td className="ric-amount-cell ric-tabular">
                      <div>{formatMoney(it.netGtq)}</div>
                      {it.discountGtq > 0.01 && (
                        <div className="ric-discount-note">Desc. -{formatMoney(it.discountGtq)}</div>
                      )}
                    </td>
                    <td>
                      <span className="ric-seller-pill">{it.sellerName}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={5}>TOTAL FILTRADO ({filteredItemCount} servicios)</td>
                  <td style={{ textAlign: 'right' }} className="ric-tabular">
                    {formatMoney(filteredTotalGtq)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Vista Móvil (<= 768px): Tarjetas Bento sin scroll horizontal */}
          <div className="ric-mobile-cards">
            {items.map((it) => (
              <article
                key={it.id}
                className="ric-mobile-card"
                style={{ '--cat-color': it.categoryColor }}
              >
                <div className="ric-mobile-card-top">
                  <div style={{ minWidth: 0 }}>
                    <div className="ric-event-title">{it.eventName}</div>
                    <div className="ric-event-sub">{it.salon}</div>
                  </div>
                  <span className="ric-tag ric-tabular" style={{ flexShrink: 0 }}>
                    {formatDisplayDate(it.serviceDate)}
                  </span>
                </div>

                <div>
                  <div className="ric-service-name">{it.serviceName}</div>
                  <div className="ric-service-tags">
                    <span
                      className="ric-tag is-cat"
                      style={{ color: it.categoryColor, background: `${it.categoryColor}12`, borderColor: `${it.categoryColor}35` }}
                    >
                      {it.categoryLabel}
                    </span>
                    {it.originalCategory && it.originalCategory !== 'Sin categoría' && (
                      <span className="ric-tag">{it.originalCategory}</span>
                    )}
                    {it.isUsd && <span className="ric-tag is-usd">USD → GTQ</span>}
                  </div>
                </div>

                <div className="ric-mobile-card-bottom">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <span style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 700 }} className="ric-tabular">
                      {it.qty} × {formatMoney(it.unitPriceGtq)}
                    </span>
                    <span className="ric-seller-pill" style={{ width: 'fit-content' }}>
                      {it.sellerName}
                    </span>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '15px', fontWeight: 900, color: '#0f172a' }} className="ric-tabular">
                      {formatMoney(it.netGtq)}
                    </div>
                    {it.discountGtq > 0.01 && (
                      <div className="ric-discount-note">Desc. -{formatMoney(it.discountGtq)}</div>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      ) : (
        /* Vista Agrupado por Evento */
        <div className="ric-event-groups">
          {groupedByEvent.map((grp) => {
            const open = isGroupExpanded(grp.groupKey);
            return (
              <div key={grp.groupKey} className="ric-event-group-card">
                <button
                  type="button"
                  className="ric-event-group-head"
                  onClick={() => toggleGroup(grp.groupKey)}
                  aria-expanded={open}
                >
                  <div className="ric-event-group-left">
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={`ric-chevron ${open ? 'is-open' : ''}`}
                    >
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                    <div style={{ minWidth: 0 }}>
                      <div className="ric-event-title">{grp.eventName}</div>
                      <div className="ric-event-sub">
                        {formatDisplayDate(grp.eventDate)} · {grp.salon}
                        {grp.clientName ? ` · ${grp.clientName}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="ric-event-group-right">
                    <span className="ric-seller-pill">{grp.sellerName}</span>
                    <span className="ric-tag ric-tabular">
                      {grp.itemCount} {grp.itemCount === 1 ? 'servicio' : 'servicios'}
                    </span>
                    <span className="ric-event-group-total ric-tabular">
                      {formatMoney(grp.totalNetGtq)}
                    </span>
                  </div>
                </button>

                {open && (
                  <div className="ric-event-group-items">
                    {grp.items.map((it) => (
                      <div key={it.id} className="ric-event-service-row">
                        <div style={{ minWidth: 0 }}>
                          <div className="ric-service-name">{it.serviceName}</div>
                          <div className="ric-service-tags">
                            <span
                              className="ric-tag is-cat"
                              style={{ color: it.categoryColor, background: `${it.categoryColor}12`, borderColor: `${it.categoryColor}35` }}
                            >
                              {it.categoryLabel}
                            </span>
                            {it.originalCategory && it.originalCategory !== 'Sin categoría' && (
                              <span className="ric-tag">{it.originalCategory}</span>
                            )}
                            <span className="ric-tag ric-tabular">{formatDisplayDate(it.serviceDate)}</span>
                          </div>
                        </div>
                        <div className="ric-event-service-qty-price ric-tabular" style={{ textAlign: 'center', fontWeight: 700, color: '#475569' }}>
                          Cant. {it.qty}
                        </div>
                        <div className="ric-event-service-qty-price ric-tabular" style={{ textAlign: 'right', color: '#64748b' }}>
                          {formatMoney(it.unitPriceGtq)}
                        </div>
                        <div className="ric-amount-cell ric-tabular">
                          <div>{formatMoney(it.netGtq)}</div>
                          {it.discountGtq > 0.01 && (
                            <div className="ric-discount-note">Desc. -{formatMoney(it.discountGtq)}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
