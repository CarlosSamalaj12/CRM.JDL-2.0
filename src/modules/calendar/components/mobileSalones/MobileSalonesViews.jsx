import React from 'react';

/**
 * Vista timeline diario y vista de tarjetas operativas por salón en móvil.
 */
export default function MobileSalonesViews({
  activeViewMode,
  salonesWithBlocks,
  setActiveFilter,
  isTodaySelected,
  formattedHeaderDate,
  TIMELINE_BLOCKS,
  currentBlockId,
  setSelectedBlockInfo,
  filteredSalones,
  handleBookSalonFull,
  handleBookFreeSlot,
  handleOpenEvent
}) {
  return (
    <>
    {activeViewMode === 'timeline' ? (
      <div className="ms-timeline-container">
        {salonesWithBlocks.length === 0 ? (
          <div className="ms-empty-state">
            <div className="ms-empty-icon">
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
                <circle cx="12" cy="16" r="2" />
              </svg>
            </div>
            <div className="ms-empty-title">No hay salones bajo este filtro</div>
            <p className="ms-empty-sub">Prueba seleccionando "Todas" o cambiando la fecha arriba.</p>
            <button className="ms-empty-btn" onClick={() => setActiveFilter('todas')}>
              Ver todos los salones
            </button>
          </div>
        ) : (
          <div className="ms-timeline-card">
            <div className="ms-tl-header">
              <div className="ms-tl-title-wrap">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="ms-tl-icon">
                  <line x1="18" y1="20" x2="18" y2="4" />
                  <line x1="12" y1="20" x2="12" y2="4" />
                  <line x1="6" y1="20" x2="6" y2="4" />
                </svg>
                <span className="ms-tl-title">Timeline Diario — 6 Bloques</span>
              </div>
              <div className="ms-tl-badge-date">
                {isTodaySelected ? 'HOY' : formattedHeaderDate}
              </div>
            </div>

            <div className="ms-tl-grid-wrap">
              <div className="ms-tl-grid">
                {/* Fila encabezado de columnas */}
                <div className="ms-tl-row ms-tl-header-row">
                  <div className="ms-tl-col-salon ms-tl-header-cell">SALA</div>
                  {TIMELINE_BLOCKS.map(b => (
                    <div
                      key={b.id}
                      className={`ms-tl-col-block ms-tl-header-cell ${currentBlockId === b.id ? 'ms-tl-active-time' : ''}`}
                    >
                      <span>{b.label}</span>
                    </div>
                  ))}
                </div>

                {/* Filas de cada salón */}
                {salonesWithBlocks.map(s => (
                  <div key={s.salonName} className="ms-tl-row">
                    <div className="ms-tl-col-salon ms-tl-salon-cell" title={`${s.salonName} (Cap. ${s.capacity} Pax)`}>
                      <span className="ms-tl-salon-name">{s.salonName}</span>
                    </div>
                    {s.timelineBlocks.map(block => (
                      <div
                        key={block.blockId}
                        className="ms-tl-col-block ms-tl-block-cell"
                        onClick={() => setSelectedBlockInfo({
                          salonName: s.salonName,
                          capacity: s.capacity,
                          blockTitle: block.blockTitle,
                          blockLabel: block.blockId,
                          status: block.status,
                          event: block.event
                        })}
                      >
                        <div
                          className={`ms-tl-pill ms-tl-pill-${block.pillVariant || block.status}`}
                          title={`${s.salonName} • ${block.blockTitle}: ${block.status === 'free' ? 'Libre' : (block.event?.name || 'Ocupado')}`}
                        >
                          {block.status !== 'free' && (
                            <span className="ms-tl-pill-dot" />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {/* Leyenda de la matriz estilo referencia con colores del CRM */}
            <div className="ms-tl-legend-row">
              <div className="ms-tl-legend-item">
                <span className="ms-tl-legend-dot" style={{ background: '#d1fae5', borderTop: '2.5px solid #10b981' }}></span>
                <span>Libres</span>
              </div>
              <div className="ms-tl-legend-item">
                <span className="ms-tl-legend-dot" style={{ background: '#ffe4e6', borderTop: '2.5px solid #e11d48' }}></span>
                <span>Confirmado</span>
              </div>
              <div className="ms-tl-legend-item">
                <span className="ms-tl-legend-dot" style={{ background: '#fef3c7', borderTop: '2.5px solid #d97706' }}></span>
                <span>Cotizado</span>
              </div>
              <div className="ms-tl-legend-item">
                <span className="ms-tl-legend-dot" style={{ background: '#dbeafe', borderTop: '2.5px solid #2563eb' }}></span>
                <span>Pre-reserva</span>
              </div>
              <div className="ms-tl-legend-item">
                <span className="ms-tl-legend-dot" style={{ background: '#ede9fe', borderTop: '2.5px solid #7c3aed' }}></span>
                <span>Mant.</span>
              </div>
            </div>
          </div>
        )}
      </div>
    ) : (
      <div className="ms-salones-container">
      {filteredSalones.length === 0 ? (
        <div className="ms-empty-state">
          <div className="ms-empty-icon">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="3" ry="3" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
              <circle cx="12" cy="16" r="2" />
            </svg>
          </div>
          <div className="ms-empty-title">No hay salones bajo este filtro</div>
          <p className="ms-empty-sub">Prueba seleccionando "Todas" o cambiando la fecha arriba.</p>
          <button className="ms-empty-btn" onClick={() => setActiveFilter('todas')}>
            Ver todos los salones
          </button>
        </div>
      ) : (
        filteredSalones.map(salon => {
          return (
            <div 
              key={salon.salonName} 
              className="ms-salon-card"
              style={{ borderLeftColor: salon.accentColor }}
            >
              {/* Cabecera de Tarjeta del Salón */}
              <div className="ms-salon-header">
                <div className="ms-salon-title-row">
                  <h3 className="ms-salon-name">{salon.salonName}</h3>
                  <div className="ms-salon-badges">
                    {salon.capacity > 0 && (
                      <span className="ms-cap-badge">CAP. {salon.capacity} PAX</span>
                    )}
                    <span className={`ms-status-badge ${salon.badgeClass}`}>
                      {salon.badgeText}
                    </span>
                  </div>
                </div>
                <div className="ms-salon-meta-tags">
                  <span>{salon.capacity > 150 ? 'Área Principal' : 'Área para Eventos'} • Jardines del Lago</span>
                </div>
              </div>

              {/* CUERPO CASO 1: DISPONIBLE TODO EL DÍA */}
              {salon.statusType === 'libres' && (
                <div className="ms-salon-body-available">
                  <div className="ms-timeline-full-bar">
                    <div className="ms-timeline-hours-label">
                      <span>06:00</span>
                      <span className="ms-hours-middle">18 HORAS DISPONIBLES CONTINUAS</span>
                      <span>24:00</span>
                    </div>
                    <div className="ms-progress-track">
                      <div className="ms-progress-fill-available"></div>
                    </div>
                  </div>

                  <div className="ms-card-action-bar">
                    <button
                      type="button"
                      className="ms-btn-primary ms-btn-full"
                      onClick={() => handleBookSalonFull(salon.salonName)}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '6px' }}>
                        <line x1="12" y1="5" x2="12" y2="19" />
                        <line x1="5" y1="12" x2="19" y2="12" />
                      </svg>
                      <span>Reservar este salón</span>
                    </button>
                  </div>
                </div>
              )}

              {/* CUERPO CASO 2: MANTENIMIENTO */}
              {salon.statusType === 'mantenimiento' && (
                <div className="ms-salon-body-maintenance">
                  <div className="ms-maintenance-box">
                    <div className="ms-mant-icon">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#7c3aed" strokeWidth="2.2">
                        <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
                      </svg>
                    </div>
                    <div className="ms-mant-content">
                      <div className="ms-mant-title">{salon.maintenanceInfo.title}</div>
                      <div className="ms-mant-desc">{salon.maintenanceInfo.description}</div>
                    </div>
                  </div>

                  {salon.maintenanceInfo.hasReopen && (
                    <div className="ms-card-action-bar">
                      <button
                        type="button"
                        className="ms-btn-reopen"
                        onClick={() => handleBookFreeSlot(salon.salonName, salon.maintenanceInfo.reopenHour, '24:00')}
                      >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '6px' }}>
                          <circle cx="12" cy="12" r="10" />
                          <polyline points="12 6 12 12 16 14" />
                        </svg>
                        Reservar tarde ({salon.maintenanceInfo.reopenHour}+)
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* CUERPO CASO 3: OCUPACIÓN PARCIAL O COMPLETA */}
              {(salon.statusType === 'parcial' || salon.statusType === 'ocupados') && (
                <div className="ms-salon-body-occupied">
                  <div className="ms-timeline-list">
                    {salon.timeline.map((item, idx) => {
                      if (item.type === 'free') {
                        return (
                          <div key={`free-${idx}`} className="ms-slot-free-row">
                            <div className="ms-slot-free-left">
                              <span className="ms-slot-hours">{item.startTime} - {item.endTime}</span>
                              <span className="ms-slot-free-dot">● Libre</span>
                            </div>
                            <button
                              type="button"
                              className="ms-btn-reserve-slot"
                              onClick={() => handleBookFreeSlot(salon.salonName, item.startTime, item.endTime)}
                            >
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '4px' }}>
                                <line x1="12" y1="5" x2="12" y2="19" />
                                <line x1="5" y1="12" x2="19" y2="12" />
                              </svg>
                              Reservar
                            </button>
                          </div>
                        );
                      }

                      // Evento ocupado
                      return (
                        <div 
                          key={`evt-${item.id || idx}`} 
                          className="ms-event-card"
                          onClick={() => handleOpenEvent(item.id)}
                        >
                          <div className="ms-event-card-top">
                            <span className="ms-event-time">{item.startTime} - {item.endTime}</span>
                            <div className="ms-event-badges-right">
                              <span 
                                className="ms-event-status-pill"
                                style={{ backgroundColor: `${item.statusColor}18`, color: item.statusColor, borderColor: `${item.statusColor}40` }}
                              >
                                {item.status.toUpperCase()}
                              </span>
                              {item.quoteTotal > 0 && (
                                <span className="ms-event-quote">
                                  Cot. Q {Number(item.quoteTotal).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="ms-event-card-middle">
                            <span className="ms-event-name">{item.name}</span>
                            {item.pax > 0 && (
                              <span className="ms-event-pax">PAX {item.pax}</span>
                            )}
                          </div>

                          <div className="ms-event-card-bottom">
                            <span className="ms-event-seller">
                              Vendedor: <strong>{item.seller}</strong>
                              {item.client ? ` • Cliente: ${item.client}` : ''}
                              {item.notes ? ` • ${item.notes.slice(0, 55)}` : ''}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Botones inferiores para salones con eventos */}
                  <div className="ms-card-footer-actions">
                    {salon.events.length > 0 && (
                      <button
                        type="button"
                        className="ms-btn-secondary"
                        onClick={() => handleOpenEvent(salon.events[0].id)}
                      >
                        Ver detalle
                      </button>
                    )}
                    <button
                      type="button"
                      className="ms-btn-primary ms-btn-flex"
                      onClick={() => handleBookSalonFull(salon.salonName)}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '5px' }}>
                        <line x1="12" y1="5" x2="12" y2="19" />
                        <line x1="5" y1="12" x2="19" y2="12" />
                      </svg>
                      Añadir reserva
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
    )}
    </>
  );
}
