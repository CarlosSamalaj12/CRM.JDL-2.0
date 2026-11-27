import React, { useState, useEffect } from 'react';
import { Filter, ChevronDown } from 'lucide-react';
import '../reports.css';

/**
 * MobileCollapsibleFilters
 * - En desktop (>= 769px): renderiza directamente `children` sin alterar el layout.
 * - En móvil (<= 768px): muestra una barra compacta ejecutiva (Stitch MCP)
 *   colapsada por defecto con resumen del período/selección activa para
 *   priorizar los KPIs y resultados al instante.
 */
export default function MobileCollapsibleFilters({
  summary = 'Filtros activos',
  activeCount = 0,
  title = 'Filtros',
  defaultExpanded = false,
  className = '',
  children,
}) {
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(max-width: 768px)').matches;
  });
  const [isOpen, setIsOpen] = useState(defaultExpanded);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 768px)');
    const onChange = (e) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else mq.addListener(onChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', onChange);
      else mq.removeListener(onChange);
    };
  }, []);

  if (!isMobile) {
    return <>{children}</>;
  }

  return (
    <div className={`reports-mobile-filter-shell ${isOpen ? 'is-open' : ''} ${className}`}>
      <button
        type="button"
        className="reports-mobile-filter-trigger"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
      >
        <div className="reports-mobile-filter-left">
          <span className="reports-mobile-filter-icon">
            <Filter size={14} strokeWidth={2.4} />
          </span>
          <span className="reports-mobile-filter-title">{title}</span>
          {activeCount > 0 && (
            <span className="reports-mobile-filter-badge">{activeCount}</span>
          )}
        </div>

        <div className="reports-mobile-filter-right">
          {summary && (
            <span className="reports-mobile-filter-summary" title={summary}>
              {summary}
            </span>
          )}
          <ChevronDown
            size={15}
            strokeWidth={2.4}
            className={`reports-mobile-filter-chevron ${isOpen ? 'is-rotated' : ''}`}
          />
        </div>
      </button>

      {isOpen && (
        <div className="reports-mobile-filter-content">
          {children}
        </div>
      )}
    </div>
  );
}
