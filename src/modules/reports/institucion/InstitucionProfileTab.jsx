import {
  Building2,
  ArrowRight,
  ArrowLeft,
  Phone,
  Mail,
  FileText,
  ExternalLink
} from 'lucide-react';
import { STATUS_META } from '../../calendar/constants';
import { money } from './institucionUtils';
import { SmoothAreaChart, InteractiveDonutChart, HorizontalBarRanking } from './InstitucionCharts';

/**
 * Pestaña de Ficha Institucional 360°: identidad, KPIs, gráficas mensuales, salones, menú e historial.
 */
export default function InstitucionProfileTab({
  activeTab,
  selectedCompanyInfo,
  selectedCompanyToken,
  setSelectedCompanyToken,
  companyRanking,
  setActiveTab,
  selectedCompanyRows,
  companySummary,
  monthlyTrendData,
  statusDistribution,
  salonRankingData,
  subcategoryRankingData,
  menuLoading,
  menuRankings,
  managersRanking,
  handleOpenReservation,
  filteredRanking,
  openCompanyProfile
}) {
  return (
    <>
{activeTab === 'institucion' && (
  <div>
    {/* Banner de Identidad Corporativa */}
    <div className="inst-company-banner">
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: 1, minWidth: '280px' }}>
        <div className="inst-company-avatar">
          {selectedCompanyInfo ? selectedCompanyInfo.companyName.substring(0, 2).toUpperCase() : <Building2 size={24} strokeWidth={1.8} />}
        </div>
        <div>
          <div style={{ fontSize: '11px', fontWeight: 800, color: '#93c5fd', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Perfil Institucional
          </div>
          <h2 style={{ fontSize: '20px', fontWeight: 900, color: '#ffffff', margin: '2px 0 6px' }}>
            {selectedCompanyInfo?.companyName || 'Todas las instituciones'}
          </h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {selectedCompanyInfo?.nit && <span className="inst-meta-tag"><FileText size={11} /> NIT: {selectedCompanyInfo.nit}</span>}
            {selectedCompanyInfo?.contact && <span className="inst-meta-tag"><Phone size={11} /> Contacto: {selectedCompanyInfo.contact}</span>}
            {selectedCompanyInfo?.contactPhone && <span className="inst-meta-tag"><Phone size={11} /> Tel: {selectedCompanyInfo.contactPhone}</span>}
            {selectedCompanyInfo?.contactEmail && <span className="inst-meta-tag"><Mail size={11} /> {selectedCompanyInfo.contactEmail}</span>}
          </div>
        </div>
      </div>

      {/* Selector de Empresa y Retorno */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <select
          value={selectedCompanyToken}
          onChange={(e) => setSelectedCompanyToken(e.target.value)}
          className="inst-select-input"
          style={{ padding: '9px 14px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.2)', background: '#1e293b', color: '#fff', fontSize: '13px', fontWeight: 700 }}
        >
          <option value="all">Todas las instituciones (General)</option>
          {companyRanking.map((comp) => (
            <option key={comp.companyToken} value={comp.companyToken}>
              #{comp.rank} - {comp.companyName} ({money(comp.totalAmount)})
            </option>
          ))}
        </select>

        <button
          type="button"
          className="inst-btn-back"
          onClick={() => setActiveTab('ranking')}
        >
          <ArrowLeft size={14} strokeWidth={2.2} />
          Volver al Ranking
        </button>
      </div>
    </div>

    {/* KPIs de la Institución */}
    <div className="bento-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginBottom: '24px' }}>
      <div className="bento-tile reports-kpi-tile" style={{ borderTop: '4px solid #2563eb' }}>
        <span className="reports-eyebrow">Eventos Registrados</span>
        <strong>{selectedCompanyRows.length}</strong>
        <span style={{ fontSize: '11px', color: '#16a34a', fontWeight: 700 }}>
          {companySummary.confirmed} confirmados
        </span>
      </div>
      <div className="bento-tile reports-kpi-tile" style={{ borderTop: '4px solid #10b981' }}>
        <span className="reports-eyebrow">Facturación Total</span>
        <strong>{money(companySummary.total)}</strong>
        <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
          Abonado {money(companySummary.advances)}
        </span>
      </div>
      <div className="bento-tile reports-kpi-tile" style={{ borderTop: companySummary.pending > 0 ? '4px solid #dc2626' : '4px solid #16a34a' }}>
        <span className="reports-eyebrow">Saldo Pendiente</span>
        <strong style={{ color: companySummary.pending > 0 ? '#dc2626' : '#16a34a' }}>
          {money(companySummary.pending)}
        </strong>
        <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
          {companySummary.pending > 0 ? 'por cobrar' : 'al día'}
        </span>
      </div>
      <div className="bento-tile reports-kpi-tile" style={{ borderTop: '4px solid #f59e0b' }}>
        <span className="reports-eyebrow">PAX Totales</span>
        <strong>{companySummary.pax.toLocaleString()}</strong>
        <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
          Promedio: {selectedCompanyRows.length ? Math.round(companySummary.pax / selectedCompanyRows.length) : 0} pax
        </span>
      </div>
    </div>

    {/* ── Gráficos de la Institución ── */}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '16px', marginBottom: '24px' }}>
      {/* Consumo Mensual (Área suave SVG) */}
      <div className="inst-chart-card">
        <div className="inst-chart-head">
          <div>
            <div className="inst-chart-title">Evolución de Consumo Mensual</div>
            <div className="inst-chart-subtitle">Historial de montos facturados por mes</div>
          </div>
        </div>
        <SmoothAreaChart data={monthlyTrendData} height={220} />
      </div>

      {/* Distribución por Estado (Donut SVG) */}
      <div className="inst-chart-card">
        <div className="inst-chart-head">
          <div>
            <div className="inst-chart-title">Estado de las Reservas</div>
            <div className="inst-chart-subtitle">Confirmadas vs Cotizaciones en negociación</div>
          </div>
        </div>
        <InteractiveDonutChart statusData={statusDistribution} totalEvents={selectedCompanyRows.length} />
      </div>
    </div>

    {/* ── Salones y Subcategorías ── */}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px', marginBottom: '24px' }}>
      {/* Salones Preferidos */}
      <div className="inst-chart-card">
        <div className="inst-chart-head">
          <div>
            <div className="inst-chart-title">Salones Más Utilizados</div>
            <div className="inst-chart-subtitle">Espacios preferidos para sus eventos</div>
          </div>
        </div>
        <HorizontalBarRanking
          items={salonRankingData}
          showAmount={false}
          emptyText="Sin salones registrados."
        />
      </div>

      {/* Servicios por Subcategoría */}
      <div className="inst-chart-card">
        <div className="inst-chart-head">
          <div>
            <div className="inst-chart-title">Servicios por Subcategoría</div>
            <div className="inst-chart-subtitle">Desayunos, almuerzos, refacciones y coffee breaks</div>
          </div>
        </div>
        <HorizontalBarRanking
          items={subcategoryRankingData}
          showAmount={true}
          emptyText="Sin consumo de alimentos o servicios catalogados."
        />
      </div>
    </div>

    {/* ── Menú Preferido (Bento Cards) ── */}
    <div className="inst-chart-card" style={{ marginBottom: '24px' }}>
      <div className="inst-chart-head">
        <div>
          <div className="inst-chart-title">Menú Preferido de la Institución</div>
          <div className="inst-chart-subtitle">Proteínas, guarniciones, bebidas y postres más solicitados en sus eventos</div>
        </div>
      </div>
      {menuLoading ? (
        <div style={{ padding: '30px', textAlign: 'center', color: '#64748b', fontWeight: 700 }}>
          Cargando preferencias culinarias...
        </div>
      ) : menuRankings && Object.keys(menuRankings).length > 0 ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          {Object.entries(menuRankings).map(([tipo, items]) => (
            <div key={tipo} style={{ background: '#f8fafc', borderRadius: '14px', padding: '14px', border: '1px solid #e2e8f0' }}>
              <span className="reports-eyebrow" style={{ textTransform: 'capitalize', color: '#2563eb', display: 'block', marginBottom: '8px' }}>
                {tipo}
              </span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {items.slice(0, 5).map((it) => (
                  <div key={it.nombre} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', padding: '3px 0', borderBottom: '1px solid #f1f5f9' }}>
                    <span style={{ fontWeight: 700, color: '#1e293b' }}>{it.nombre}</span>
                    <span style={{ fontWeight: 800, color: '#2563eb' }}>{it.total}x</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ padding: '24px', border: '1px dashed #cbd5e1', borderRadius: '12px', color: '#64748b', background: '#f8fafc', fontWeight: 700, textAlign: 'center' }}>
          No se registran elecciones específicas de menú para esta institución.
        </div>
      )}
    </div>

    {/* ── Encargados Principales ── */}
    {managersRanking.length > 0 && (
      <div className="inst-chart-card" style={{ marginBottom: '24px' }}>
        <div className="inst-chart-head">
          <div>
            <div className="inst-chart-title">Encargados con Más Actividad</div>
            <div className="inst-chart-subtitle">Quién gestiona las reservas dentro de esta institución</div>
          </div>
        </div>
        <HorizontalBarRanking items={managersRanking} showAmount={true} />
      </div>
    )}

    {/* ── Historial de Eventos de la Institución ── */}
    <div className="inst-chart-card">
      <div className="inst-chart-head" style={{ marginBottom: '4px' }}>
        <div>
          <div className="inst-chart-title">Historial Detallado de Eventos</div>
          <div className="inst-chart-subtitle">Listado de reservas correspondientes a la institución</div>
        </div>
      </div>
      <div className="reports-table-wrap" style={{ maxHeight: '420px', overflowY: 'auto' }}>
        <table className="reports-table" style={{ minWidth: '880px' }}>
          <thead>
            <tr>
              <th>Estado</th>
              <th>Reserva</th>
              <th>Fecha</th>
              <th>Nombre del Evento</th>
              <th>Salón</th>
              <th>Encargado</th>
              <th style={{ textAlign: 'right' }}>PAX</th>
              <th style={{ textAlign: 'right' }}>Total</th>
              <th style={{ textAlign: 'center', width: '105px' }}>Acción</th>
            </tr>
          </thead>
          <tbody>
            {selectedCompanyRows.length ? selectedCompanyRows.map((row) => {
              const color = STATUS_META[row.status]?.color || '#64748b';
              return (
                <tr
                  key={row.reservationKey || row.id}
                  className="inst-clickable-row"
                  onClick={() => handleOpenReservation(row)}
                  title="Haga clic para abrir los detalles de esta reserva en el calendario"
                >
                  <td>
                    <span style={{ color, background: `${color}18`, border: `1px solid ${color}40`, borderRadius: '999px', padding: '3px 10px', fontSize: '11px', fontWeight: 900, whiteSpace: 'nowrap' }}>
                      {row.status}
                    </span>
                  </td>
                  <td style={{ fontWeight: 700, color: '#2563eb' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <span>#{row.reservationKey || row.id}</span>
                      <ExternalLink size={12} strokeWidth={2.2} style={{ opacity: 0.7 }} />
                    </div>
                  </td>
                  <td style={{ whiteSpace: 'nowrap', color: '#475569', fontSize: '12px' }}>{row.eventDate || '-'}</td>
                  <td style={{ fontWeight: 700, color: '#0f172a' }}>{row.name}</td>
                  <td style={{ fontSize: '12px' }}>{row.salon}</td>
                  <td style={{ color: '#475569', fontSize: '12px' }}>{row.contact || row.userName}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{row.pax}</td>
                  <td style={{ textAlign: 'right', fontWeight: 800, color: '#0f172a' }}>{money(row.total)}</td>
                  <td style={{ textAlign: 'center' }} onClick={(e) => { e.stopPropagation(); handleOpenReservation(row); }}>
                    <button
                      type="button"
                      className="inst-btn-profile"
                      style={{ padding: '5px 10px', fontSize: '11px', borderRadius: '8px' }}
                      title="Abrir reserva en Calendario"
                    >
                      Ver Reserva
                      <ArrowRight size={11} strokeWidth={2.2} />
                    </button>
                  </td>
                </tr>
              );
            }) : (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: '30px', color: '#94a3b8' }}>
                  Sin eventos registrados para los filtros seleccionados.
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
