import {
  Award,
  Search,
  FileSpreadsheet,
  ArrowRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown
} from 'lucide-react';
import { money, exportRankingToExcel } from './institucionUtils';
import { HorizontalBarRanking, InteractiveDonutChart } from './InstitucionCharts';

/**
 * Pestaña de Ranking de Empresas: KPIs macro, podio Top 3, gráficas y tabla/tarjetas ordenables.
 */
export default function InstitucionRankingTab({
  activeTab,
  macroKpis,
  podiumTop3,
  openCompanyProfile,
  companyRanking,
  statusDistribution,
  filteredRows,
  rankingSearch,
  setRankingSearch,
  filteredRanking,
  periodLabel,
  statusLabel,
  toggleSort,
  sortField,
  sortDir
}) {
  return (
    <>
{activeTab === 'ranking' && (
  <div>
    {/* Bento KPIs Globales del Ranking */}
    <div className="bento-grid" style={{ gridTemplateColumns: 'repeat(5, 1fr)', marginBottom: '24px' }}>
      <div className="bento-tile reports-kpi-tile" style={{ borderTop: '4px solid #2563eb' }}>
        <span className="reports-eyebrow">Instituciones Activas</span>
        <strong>{macroKpis.totalCompanies}</strong>
        <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>con visitas en el período</span>
      </div>
      <div className="bento-tile reports-kpi-tile" style={{ borderTop: '4px solid #10b981' }}>
        <span className="reports-eyebrow">Facturación Cartera</span>
        <strong>{money(macroKpis.totalPortfolio)}</strong>
        <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>ingresos generados</span>
      </div>
      <div className="bento-tile reports-kpi-tile" style={{ borderTop: '4px solid #f59e0b' }}>
        <span className="reports-eyebrow">PAX Atendidos</span>
        <strong>{macroKpis.totalPaxPortfolio.toLocaleString()}</strong>
        <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>invitados totales</span>
      </div>
      <div className="bento-tile reports-kpi-tile" style={{ borderTop: '4px solid #8b5cf6' }}>
        <span className="reports-eyebrow">Visitas / Eventos</span>
        <strong>{macroKpis.totalEventsPortfolio}</strong>
        <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>reservas corporativas</span>
      </div>
      <div className="bento-tile reports-kpi-tile" style={{ borderTop: '4px solid #ec4899' }}>
        <span className="reports-eyebrow">Empresa Líder (#1)</span>
        <strong style={{ fontSize: '15px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {macroKpis.leader ? macroKpis.leader.companyName : 'Sin datos'}
        </strong>
        <span style={{ fontSize: '11px', color: '#16a34a', fontWeight: 700 }}>
          {macroKpis.leader ? money(macroKpis.leader.totalAmount) : '-'}
        </span>
      </div>
    </div>

    {/* ── Podio Top 3 (Minimalist & Sleek) ── */}
    {podiumTop3.length > 0 && (
      <div className="inst-podium-grid">
        {podiumTop3.map((comp, idx) => {
          const rankClass = idx === 0 ? 'inst-podium-rank-1' : idx === 1 ? 'inst-podium-rank-2' : 'inst-podium-rank-3';
          const rankLabel = idx === 0 ? 'Top 1' : idx === 1 ? 'Top 2' : 'Top 3';
          return (
            <div
              key={comp.companyToken}
              className={`inst-podium-card ${rankClass}`}
              onClick={() => openCompanyProfile(comp.companyToken)}
              title="Haz clic para ver la ficha detallada"
            >
              <div className="inst-podium-header">
                <span className="inst-podium-badge">
                  <Award size={13} strokeWidth={2.2} />
                  {rankLabel}
                </span>
                <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>
                  {comp.eventsCount} eventos
                </span>
              </div>
              <div className="inst-podium-title" title={comp.companyName}>
                {comp.companyName}
              </div>
              <div className="inst-podium-amount">
                {money(comp.totalAmount)}
              </div>
              <div className="inst-podium-footer">
                <span>PAX: <strong>{comp.totalPax.toLocaleString()}</strong></span>
                <span>Ticket Prom: <strong>{money(comp.avgTicket)}</strong></span>
              </div>
            </div>
          );
        })}
      </div>
    )}

    {/* ── Gráficas de Cartera (Top Empresas + Estados) ── */}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px', marginBottom: '24px' }}>
      {/* Top 8 Empresas por Facturación */}
      <div className="inst-chart-card">
        <div className="inst-chart-head">
          <div>
            <div className="inst-chart-title">Top Empresas por Facturación</div>
            <div className="inst-chart-subtitle">Participación proporcional sobre los ingresos de la cartera</div>
          </div>
        </div>
        <HorizontalBarRanking
          items={companyRanking.slice(0, 8).map((c) => ({
            label: c.companyName,
            amount: c.totalAmount,
            count: c.eventsCount,
          }))}
          maxVal={companyRanking[0]?.totalAmount || 1}
          emptyText="Sin empresas con facturación en el período."
        />
      </div>

      {/* Distribución por Estado de Reservas */}
      <div className="inst-chart-card">
        <div className="inst-chart-head">
          <div>
            <div className="inst-chart-title">Distribución por Estado de Reservas</div>
            <div className="inst-chart-subtitle">Eventos totales de empresas registrados en el sistema</div>
          </div>
        </div>
        <InteractiveDonutChart
          statusData={statusDistribution}
          totalEvents={filteredRows.length}
        />
      </div>
    </div>

    {/* ── Tabla Interactiva de Ranking de Empresas ── */}
    <div className="inst-chart-card" style={{ padding: '20px' }}>
      <div className="inst-table-toolbar">
        <div className="inst-search-wrapper">
          <Search size={15} strokeWidth={2} className="inst-search-icon" />
          <input
            type="text"
            placeholder="Buscar empresa por nombre, contacto o NIT..."
            value={rankingSearch}
            onChange={(e) => setRankingSearch(e.target.value)}
            style={{ background: '#ffffff', color: '#0f172a', colorScheme: 'light' }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            className="reports-btn-excel"
            onClick={() => exportRankingToExcel(filteredRanking, periodLabel, statusLabel)}
            title="Exportar tabla completa a Excel"
          >
            <FileSpreadsheet size={15} strokeWidth={2} />
            <span>Exportar Excel</span>
          </button>
        </div>
      </div>

      {/* Tabla con ordenamiento */}
      <div className="reports-table-wrap reports-desktop-table-wrap" style={{ maxHeight: '520px', overflowY: 'auto' }}>
        <table className="reports-table" style={{ minWidth: '940px' }}>
          <thead>
            <tr>
              <th style={{ width: '45px', textAlign: 'center' }}>Pos.</th>
              <th className="inst-th-sortable" onClick={() => toggleSort('name')}>
                <div className="inst-th-content">
                  Empresa / Institución
                  {sortField === 'name' ? (
                    sortDir === 'asc' ? <ArrowUp size={12} strokeWidth={2.5} style={{ color: '#2563eb' }} /> : <ArrowDown size={12} strokeWidth={2.5} style={{ color: '#2563eb' }} />
                  ) : (
                    <ArrowUpDown size={11} strokeWidth={1.8} style={{ color: '#94a3b8' }} />
                  )}
                </div>
              </th>
              <th className="inst-th-sortable" onClick={() => toggleSort('total')} style={{ textAlign: 'right' }}>
                <div className="inst-th-content" style={{ justifyContent: 'flex-end' }}>
                  Facturación Total
                  {sortField === 'total' ? (
                    sortDir === 'asc' ? <ArrowUp size={12} strokeWidth={2.5} style={{ color: '#2563eb' }} /> : <ArrowDown size={12} strokeWidth={2.5} style={{ color: '#2563eb' }} />
                  ) : (
                    <ArrowUpDown size={11} strokeWidth={1.8} style={{ color: '#94a3b8' }} />
                  )}
                </div>
              </th>
              <th className="inst-th-sortable" onClick={() => toggleSort('events')} style={{ textAlign: 'center' }}>
                <div className="inst-th-content" style={{ justifyContent: 'center' }}>
                  Visitas / Eventos
                  {sortField === 'events' ? (
                    sortDir === 'asc' ? <ArrowUp size={12} strokeWidth={2.5} style={{ color: '#2563eb' }} /> : <ArrowDown size={12} strokeWidth={2.5} style={{ color: '#2563eb' }} />
                  ) : (
                    <ArrowUpDown size={11} strokeWidth={1.8} style={{ color: '#94a3b8' }} />
                  )}
                </div>
              </th>
              <th className="inst-th-sortable" onClick={() => toggleSort('pax')} style={{ textAlign: 'right' }}>
                <div className="inst-th-content" style={{ justifyContent: 'flex-end' }}>
                  Total PAX
                  {sortField === 'pax' ? (
                    sortDir === 'asc' ? <ArrowUp size={12} strokeWidth={2.5} style={{ color: '#2563eb' }} /> : <ArrowDown size={12} strokeWidth={2.5} style={{ color: '#2563eb' }} />
                  ) : (
                    <ArrowUpDown size={11} strokeWidth={1.8} style={{ color: '#94a3b8' }} />
                  )}
                </div>
              </th>
              <th className="inst-th-sortable" onClick={() => toggleSort('ticket')} style={{ textAlign: 'right' }}>
                <div className="inst-th-content" style={{ justifyContent: 'flex-end' }}>
                  Ticket Promedio
                  {sortField === 'ticket' ? (
                    sortDir === 'asc' ? <ArrowUp size={12} strokeWidth={2.5} style={{ color: '#2563eb' }} /> : <ArrowDown size={12} strokeWidth={2.5} style={{ color: '#2563eb' }} />
                  ) : (
                    <ArrowUpDown size={11} strokeWidth={1.8} style={{ color: '#94a3b8' }} />
                  )}
                </div>
              </th>
              <th className="inst-th-sortable" onClick={() => toggleSort('lastVisit')} style={{ textAlign: 'center' }}>
                <div className="inst-th-content" style={{ justifyContent: 'center' }}>
                  Última Visita
                  {sortField === 'lastVisit' ? (
                    sortDir === 'asc' ? <ArrowUp size={12} strokeWidth={2.5} style={{ color: '#2563eb' }} /> : <ArrowDown size={12} strokeWidth={2.5} style={{ color: '#2563eb' }} />
                  ) : (
                    <ArrowUpDown size={11} strokeWidth={1.8} style={{ color: '#94a3b8' }} />
                  )}
                </div>
              </th>
              <th style={{ width: '110px', textAlign: 'center' }}>Acción</th>
            </tr>
          </thead>
          <tbody>
            {filteredRanking.length ? filteredRanking.map((row) => {
              const pillClass = row.rank === 1 ? 'inst-rank-pill--gold' : row.rank === 2 ? 'inst-rank-pill--silver' : row.rank === 3 ? 'inst-rank-pill--bronze' : 'inst-rank-pill--default';
              return (
                <tr key={row.companyToken} style={{ cursor: 'pointer' }} onClick={() => openCompanyProfile(row.companyToken)}>
                  <td style={{ textAlign: 'center' }}>
                    <span className={`inst-rank-pill ${pillClass}`}>
                      {row.rank}
                    </span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '13px' }}>{row.companyName}</div>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>
                      {row.contact ? `Contacto: ${row.contact}` : row.nit ? `NIT: ${row.nit}` : 'Sin contacto registrado'}
                    </div>
                  </td>
                  <td style={{ textAlign: 'right', fontWeight: 900, color: '#0f172a', fontSize: '13px' }}>
                    {money(row.totalAmount)}
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <span style={{ fontWeight: 800, color: '#2563eb' }}>{row.eventsCount}</span>
                    <span style={{ fontSize: '10px', color: '#64748b', display: 'block' }}>({row.confirmedCount} conf.)</span>
                  </td>
                  <td style={{ textAlign: 'right', fontWeight: 700, color: '#1e293b' }}>
                    {row.totalPax.toLocaleString()}
                  </td>
                  <td style={{ textAlign: 'right', fontWeight: 600, color: '#475569' }}>
                    {money(row.avgTicket)}
                  </td>
                  <td style={{ textAlign: 'center', fontSize: '12px', color: '#475569' }}>
                    {row.lastVisit || '-'}
                  </td>
                  <td style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="inst-btn-profile"
                      onClick={() => openCompanyProfile(row.companyToken)}
                    >
                      Ver Ficha
                      <ArrowRight size={12} strokeWidth={2.2} />
                    </button>
                  </td>
                </tr>
              );
            }) : (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                  No se encontraron empresas con los filtros aplicados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Vista Tarjetas Ejecutivas en Móvil */}
      <div className="reports-mobile-cards reports-mobile-cards--flush">
        {filteredRanking.length ? filteredRanking.map((row) => (
          <div
            key={`mob-${row.companyToken}`}
            className="reports-mobile-card"
            onClick={() => openCompanyProfile(row.companyToken)}
            style={{ cursor: 'pointer' }}
          >
            <div className="reports-mobile-card__top">
              <div className="reports-mobile-card__badges">
                <span className={`reports-mobile-card__pill ${row.rank <= 3 ? 'is-amber' : ''}`}>
                  #{row.rank}
                </span>
                <span className="reports-mobile-card__pill is-blue">
                  {row.eventsCount} eventos ({row.confirmedCount} conf.)
                </span>
              </div>
              <span className="reports-mobile-card__amount">{money(row.totalAmount)}</span>
            </div>

            <div>
              <div className="reports-mobile-card__title">{row.companyName}</div>
              <div className="reports-mobile-card__sub">
                {row.contact ? `Contacto: ${row.contact}` : row.nit ? `NIT: ${row.nit}` : 'Sin contacto registrado'}
              </div>
            </div>

            <div className="reports-mobile-card__meta-grid">
              <div className="reports-mobile-card__meta-item">
                <span className="reports-mobile-card__meta-label">Ticket Promedio</span>
                <span className="reports-mobile-card__meta-val">{money(row.avgTicket)}</span>
              </div>
              <div className="reports-mobile-card__meta-item">
                <span className="reports-mobile-card__meta-label">Total PAX · Última visita</span>
                <span className="reports-mobile-card__meta-val">{row.totalPax.toLocaleString()} · {row.lastVisit || '-'}</span>
              </div>
            </div>
          </div>
        )) : (
          <div style={{ textAlign: 'center', padding: '24px', color: '#94a3b8', fontSize: '13px' }}>
            No se encontraron empresas con los filtros aplicados.
          </div>
        )}
      </div>
    </div>
  </div>
)}
    </>
  );
}
