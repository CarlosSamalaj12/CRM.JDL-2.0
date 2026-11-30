import { STATUS_COLORS, formatDateShort, formatMoney, getAvatarColor, getInitials } from './ventasUtils';

export default function VentasTableSection({ currentPage, handleExportExcel, handlePrint, isAnyHidden, navigate, pageSize, pageSubtotal, paginatedRows, reportData, setCurrentPage, setPageSize, setShowColModal, summary, totalColumns, totalPages, visibleColumns, visibleCount }) {
  return (
    <>
        <div style={{
          background: '#ffffff',
          borderRadius: '14px',
          border: '1px solid #e2e8f0',
          padding: '20px 24px',
          boxShadow: '0 1px 3px rgba(15,23,42,0.04)',
        }}>
          {/* Header de la Tabla */}
          <div className="reports-section-intro" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '8px' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                Detalle de Operaciones y Reservas
              </h3>
              <span style={{ fontSize: '12px', color: '#64748b' }}>
                Visualizando {reportData.length > 0 ? (pageSize === 'all' ? reportData.length : Math.min(reportData.length, (currentPage - 1) * pageSize + 1)) : 0} a {pageSize === 'all' ? reportData.length : Math.min(reportData.length, currentPage * pageSize)} de {reportData.length} registros totales
              </span>
            </div>

            {/* Acciones de la tabla: Imprimir / PDF, Exportar Excel y Columnas con el mismo tamaño */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handlePrint}
                className="rv-btn-print"
                style={{
                  height: '34px',
                  minHeight: '34px',
                  maxHeight: '34px',
                  padding: '0 14px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  background: '#dc2626',
                  border: '1px solid #b91c1c',
                  borderRadius: '8px',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  boxShadow: '0 1px 2px rgba(220, 38, 38, 0.2)',
                  boxSizing: 'border-box',
                  lineHeight: 1,
                  transition: 'all 0.15s ease',
                  whiteSpace: 'nowrap',
                }}
                title="Imprimir reporte oficial o guardar como PDF"
              >
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="6 9 6 2 18 2 18 9" />
                  <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                  <rect x="6" y="14" width="12" height="8" />
                </svg>
                <span>Imprimir / PDF</span>
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                className="rv-btn-excel"
                style={{
                  height: '34px',
                  minHeight: '34px',
                  maxHeight: '34px',
                  padding: '0 14px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  background: '#059669',
                  border: '1px solid #047857',
                  borderRadius: '8px',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  boxShadow: '0 1px 2px rgba(5, 150, 105, 0.2)',
                  boxSizing: 'border-box',
                  lineHeight: 1,
                  transition: 'all 0.15s ease',
                  whiteSpace: 'nowrap',
                }}
                title="Descargar datos en formato Excel (.xlsx)"
              >
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="8" y1="13" x2="16" y2="13" />
                  <line x1="8" y1="17" x2="16" y2="17" />
                  <line x1="10" y1="9" x2="8" y2="9" />
                </svg>
                <span>Exportar Excel</span>
              </button>

              <button
                type="button"
                onClick={() => setShowColModal(true)}
                style={{
                  height: '34px',
                  minHeight: '34px',
                  maxHeight: '34px',
                  padding: '0 14px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  borderRadius: '8px',
                  border: isAnyHidden ? '1px solid #93c5fd' : '1px solid #cbd5e1',
                  background: isAnyHidden ? '#eff6ff' : '#ffffff',
                  color: isAnyHidden ? '#1d4ed8' : '#334155',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  boxSizing: 'border-box',
                  lineHeight: 1,
                  transition: 'all 0.15s ease',
                  boxShadow: isAnyHidden ? '0 1px 3px rgba(37, 99, 235, 0.12)' : 'none',
                  whiteSpace: 'nowrap',
                }}
                title="Configurar qué columnas se muestran en la tabla"
              >
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="4" y1="21" x2="4" y2="14" />
                  <line x1="4" y1="10" x2="4" y2="3" />
                  <line x1="12" y1="21" x2="12" y2="12" />
                  <line x1="12" y1="8" x2="12" y2="3" />
                  <line x1="20" y1="21" x2="20" y2="16" />
                  <line x1="20" y1="12" x2="20" y2="3" />
                  <line x1="1" y1="14" x2="7" y2="14" />
                  <line x1="9" y1="8" x2="15" y2="8" />
                  <line x1="17" y1="16" x2="23" y2="16" />
                </svg>
                <span>Columnas</span>
                <span style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '1px 7px',
                  borderRadius: '9999px',
                  background: isAnyHidden ? '#2563eb' : '#f1f5f9',
                  color: isAnyHidden ? '#ffffff' : '#64748b',
                }}>
                  {visibleCount}/{totalColumns}
                </span>
              </button>
            </div>
          </div>

          {/* Tabla de Registros */}
          <div className="reports-desktop-table-wrap" style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ borderBottom: '1.5px solid #e2e8f0', background: '#f8fafc' }}>
                  {visibleColumns.estado && <th style={{ padding: '10px 10px', textAlign: 'left', color: '#64748b', fontWeight: 800 }}>ESTADO</th>}
                  {visibleColumns.cotizacion && <th style={{ padding: '10px 10px', textAlign: 'left', color: '#64748b', fontWeight: 800 }}>COTIZACIÓN</th>}
                  {visibleColumns.folio && <th style={{ padding: '10px 10px', textAlign: 'left', color: '#64748b', fontWeight: 800 }}>NO. FOLIO / NOG</th>}
                  {visibleColumns.institucion && <th style={{ padding: '10px 10px', textAlign: 'left', color: '#64748b', fontWeight: 800 }}>INSTITUCIÓN / CLIENTE</th>}
                  {visibleColumns.vendedor && <th style={{ padding: '10px 10px', textAlign: 'left', color: '#64748b', fontWeight: 800 }}>VENDEDOR ASIGNADO</th>}
                  {visibleColumns.fechas && <th style={{ padding: '10px 10px', textAlign: 'left', color: '#64748b', fontWeight: 800 }}>FECHAS (I / F)</th>}
                  {visibleColumns.salon && <th style={{ padding: '10px 10px', textAlign: 'left', color: '#64748b', fontWeight: 800 }}>SALÓN / ESPACIO</th>}
                  {visibleColumns.pax && <th style={{ padding: '10px 10px', textAlign: 'center', color: '#64748b', fontWeight: 800 }}>PAX</th>}
                  {visibleColumns.monto && <th style={{ padding: '10px 10px', textAlign: 'right', color: '#64748b', fontWeight: 800 }}>MONTO TOTAL</th>}
                </tr>
              </thead>
              <tbody>
                {paginatedRows.length === 0 ? (
                  <tr>
                    <td colSpan={visibleCount || 1} style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                      Sin eventos registrados para los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  paginatedRows.map((r) => {
                    const conf = STATUS_COLORS[r.status] || { color: '#475569', bg: '#f1f5f9', border: '#cbd5e1' };
                    const sellerInitials = getInitials(r.userName);
                    const sellerColor = getAvatarColor(r.userName);

                    return (
                      <tr
                        key={r.id}
                        onClick={() => navigate(`/reserva/${r.id}`)}
                        style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer', transition: 'background 0.12s ease' }}
                        onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                        title="Click para abrir la reserva"
                      >
                        {/* Estado */}
                        {visibleColumns.estado && (
                          <td style={{ padding: '12px 10px' }}>
                            <span style={{
                              background: conf.bg,
                              border: `1px solid ${conf.border}`,
                              color: conf.color,
                              padding: '3px 9px',
                              borderRadius: '9999px',
                              fontSize: '10px',
                              fontWeight: 800,
                              letterSpacing: '0.3px',
                              textTransform: 'uppercase',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}>
                              <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: conf.color }} />
                              {r.status || 'Confirmado'}
                            </span>
                          </td>
                        )}

                        {/* Cotización */}
                        {visibleColumns.cotizacion && (
                          <td style={{ padding: '12px 10px', fontWeight: 800, color: '#2563eb' }}>
                            {r.refId || '—'}
                          </td>
                        )}

                        {/* No. Folio / NOG */}
                        {visibleColumns.folio && (
                          <td style={{ padding: '12px 10px', color: '#475569' }}>
                            {r.folio ? (
                              <span style={{ background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: 700, color: '#334155' }}>
                                NOG: {r.folio}
                              </span>
                            ) : (
                              <span style={{ color: '#94a3b8' }}>0</span>
                            )}
                          </td>
                        )}

                        {/* Institución / Cliente */}
                        {visibleColumns.institucion && (
                          <td style={{ padding: '12px 10px', maxWidth: '320px' }}>
                            <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase' }}>
                              {r.institucion || r.clientName || r.name}
                            </div>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {r.eventType || r.name || 'Servicio de Banquetes y Eventos'}
                            </div>
                          </td>
                        )}

                        {/* Vendedor Asignado */}
                        {visibleColumns.vendedor && (
                          <td style={{ padding: '12px 10px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <div style={{
                                width: '26px',
                                height: '26px',
                                borderRadius: '50%',
                                background: sellerColor,
                                color: '#ffffff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '10px',
                                fontWeight: 800,
                                flexShrink: 0,
                              }}>
                                {sellerInitials}
                              </div>
                              <span style={{ fontSize: '12px', fontWeight: 600, color: '#334155' }}>
                                {r.userName}
                              </span>
                            </div>
                          </td>
                        )}

                        {/* Fechas (I / F) */}
                        {visibleColumns.fechas && (
                          <td style={{ padding: '12px 10px', color: '#334155', fontWeight: 600, whiteSpace: 'nowrap' }}>
                            {formatDateShort(r.eventDate)} <span style={{ color: '#94a3b8' }}>→</span> {formatDateShort(r.endDate || r.eventDate)}
                          </td>
                        )}

                        {/* Salón / Espacio */}
                        {visibleColumns.salon && (
                          <td style={{ padding: '12px 10px', color: '#334155', fontWeight: 600 }}>
                            {r.salon}
                          </td>
                        )}

                        {/* PAX */}
                        {visibleColumns.pax && (
                          <td style={{ padding: '12px 10px', textAlign: 'center', fontWeight: 800, color: '#0f172a' }}>
                            {r.pax}
                          </td>
                        )}

                        {/* Monto Total */}
                        {visibleColumns.monto && (
                          <td style={{ padding: '12px 10px', textAlign: 'right', fontWeight: 800, color: '#059669', fontSize: '12.5px' }}>
                            <div>{formatMoney(r.total)}</div>
                            {r.tip > 0 && (
                              <div style={{ marginTop: '3px' }}>
                                <span style={{
                                  fontSize: '9.5px',
                                  color: '#0284c7',
                                  background: '#e0f2fe',
                                  padding: '2px 6px',
                                  borderRadius: '4px',
                                  border: '1px solid #bae6fd',
                                  fontWeight: 700,
                                  display: 'inline-block',
                                  whiteSpace: 'nowrap'
                                }} title={`Propina acordada para empleados: ${formatMoney(r.tip)}`}>
                                  + Propina: {formatMoney(r.tip)}
                                </span>
                              </div>
                            )}
                            {r.isUsd && (
                              <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 600, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px', marginTop: '2px' }}>
                                <span>${Number(r.rawTotal || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} USD</span>
                                <span style={{
                                  fontSize: '9px',
                                  color: '#0369a1',
                                  background: '#f0f9ff',
                                  padding: '1px 5px',
                                  borderRadius: '4px',
                                  border: '1px solid #bae6fd',
                                  display: 'inline-block',
                                  whiteSpace: 'nowrap'
                                }}>
                                  TC Q {Number(r.exchangeRate || 7.75).toFixed(2)}{r.exchangeRateDate ? ` (${String(r.exchangeRateDate).slice(8,10)}/${String(r.exchangeRateDate).slice(5,7)}/${String(r.exchangeRateDate).slice(0,4)})` : ''}
                                </span>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Vista Tarjetas Ejecutivas en Móvil */}
          <div className="reports-mobile-cards reports-mobile-cards--flush">
            {paginatedRows.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '28px', color: '#94a3b8', fontSize: '13px' }}>
                Sin eventos registrados para los filtros seleccionados.
              </div>
            ) : (
              paginatedRows.map((r) => {
                const conf = STATUS_COLORS[r.status] || { color: '#475569', bg: '#f1f5f9', border: '#cbd5e1' };
                return (
                  <div
                    key={`mob-${r.id}`}
                    className="reports-mobile-card"
                    onClick={() => navigate(`/reserva/${r.id}`)}
                    style={{ cursor: 'pointer' }}
                  >
                    <div className="reports-mobile-card__top">
                      <div className="reports-mobile-card__badges">
                        <span style={{
                          background: conf.bg,
                          border: `1px solid ${conf.border}`,
                          color: conf.color,
                          padding: '2px 8px',
                          borderRadius: '9999px',
                          fontSize: '10px',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}>
                          {r.status || 'Confirmado'}
                        </span>
                        {r.refId && (
                          <span className="reports-mobile-card__pill is-blue">{r.refId}</span>
                        )}
                      </div>
                      <span className="reports-mobile-card__amount">
                        {formatMoney(r.total)}
                      </span>
                    </div>

                    <div>
                      <div className="reports-mobile-card__title" style={{ textTransform: 'uppercase' }}>
                        {r.institucion || r.clientName || r.name}
                      </div>
                      <div className="reports-mobile-card__sub">
                        {r.eventType || r.name || 'Servicio de Banquetes y Eventos'}
                      </div>
                    </div>

                    <div className="reports-mobile-card__meta-grid">
                      <div className="reports-mobile-card__meta-item">
                        <span className="reports-mobile-card__meta-label">Fechas</span>
                        <span className="reports-mobile-card__meta-val">
                          {formatDateShort(r.eventDate)} → {formatDateShort(r.endDate || r.eventDate)}
                        </span>
                      </div>
                      <div className="reports-mobile-card__meta-item">
                        <span className="reports-mobile-card__meta-label">Salón · PAX</span>
                        <span className="reports-mobile-card__meta-val">
                          {r.salon} · {r.pax} pax
                        </span>
                      </div>
                      <div className="reports-mobile-card__meta-item">
                        <span className="reports-mobile-card__meta-label">Vendedor</span>
                        <span className="reports-mobile-card__meta-val">
                          {r.userName}
                        </span>
                      </div>
                      {r.folio && (
                        <div className="reports-mobile-card__meta-item">
                          <span className="reports-mobile-card__meta-label">Folio / NOG</span>
                          <span className="reports-mobile-card__meta-val">{r.folio}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Fila de Subtotal de Página */}
          <div style={{
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'center',
            gap: '18px',
            padding: '12px 10px',
            borderTop: '2px solid #e2e8f0',
            marginTop: '4px',
          }}>
            {summary.totalPropinas > 0 && (
              <span style={{ fontSize: '11px', color: '#0369a1', background: '#f0f9ff', border: '1px solid #bae6fd', padding: '3px 8px', borderRadius: '6px', fontWeight: 700 }}>
                Propina (periodo): <strong>{formatMoney(summary.totalPropinas)}</strong>
              </span>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '11px', fontWeight: 800, color: '#64748b', letterSpacing: '0.6px', textTransform: 'uppercase' }}>
                SUBTOTAL PÁGINA:
              </span>
              <span style={{ fontSize: '14px', fontWeight: 900, color: '#059669' }}>
                {formatMoney(pageSubtotal)}
              </span>
            </div>
          </div>

          {/* Paginación Inferior */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '14px',
            marginTop: '12px',
            paddingTop: '12px',
            borderTop: '1px solid #f1f5f9',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#64748b' }}>
              <span>Mostrar</span>
              <select
                value={pageSize}
                onChange={e => {
                  const val = e.target.value === 'all' ? 'all' : Number(e.target.value);
                  setPageSize(val);
                  setCurrentPage(1);
                }}
                style={{
                  height: '30px',
                  padding: '0 8px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  fontSize: '12px',
                  color: '#0f172a',
                  outline: 'none',
                }}
              >
                <option value={10}>10 filas</option>
                <option value={25}>25 filas</option>
                <option value={50}>50 filas</option>
                <option value={100}>100 filas</option>
                <option value="all">Todas</option>
              </select>
              <span>de {reportData.length} registros</span>
            </div>

            {pageSize !== 'all' && totalPages > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <button
                  type="button"
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: currentPage === 1 ? '#cbd5e1' : '#334155',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                  }}
                >
                  ‹
                </button>

                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let pNum;
                  if (totalPages <= 5) pNum = i + 1;
                  else if (currentPage <= 3) pNum = i + 1;
                  else if (currentPage >= totalPages - 2) pNum = totalPages - 4 + i;
                  else pNum = currentPage - 2 + i;

                  return (
                    <button
                      key={pNum}
                      type="button"
                      onClick={() => setCurrentPage(pNum)}
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '6px',
                        border: currentPage === pNum ? '1px solid #2563eb' : '1px solid #cbd5e1',
                        background: currentPage === pNum ? '#2563eb' : '#ffffff',
                        color: currentPage === pNum ? '#ffffff' : '#334155',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {pNum}
                    </button>
                  );
                })}

                {totalPages > 5 && currentPage < totalPages - 2 && (
                  <span style={{ padding: '0 4px', color: '#94a3b8' }}>...</span>
                )}

                {totalPages > 5 && (
                  <button
                    type="button"
                    onClick={() => setCurrentPage(totalPages)}
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '6px',
                      border: currentPage === totalPages ? '1px solid #2563eb' : '1px solid #cbd5e1',
                      background: currentPage === totalPages ? '#2563eb' : '#ffffff',
                      color: currentPage === totalPages ? '#ffffff' : '#334155',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {totalPages}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: currentPage === totalPages ? '#cbd5e1' : '#334155',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                  }}
                >
                  ›
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ── DICTAMEN EJECUTIVO DE VENTAS ── */}
        <div style={{
          background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
          borderRadius: '14px',
          padding: '20px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '18px',
          boxShadow: '0 4px 12px rgba(15,23,42,0.15)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: '1 1 500px' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              background: 'rgba(37, 99, 235, 0.2)',
              border: '1px solid rgba(37, 99, 235, 0.4)',
              color: '#60a5fa',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <span style={{ fontSize: '13.5px', fontWeight: 800, color: '#ffffff' }}>
                  Dictamen Ejecutivo de Ventas
                </span>
                <span style={{
                  background: '#059669',
                  color: '#ffffff',
                  fontSize: '10px',
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: '9999px',
                }}>
                  Meta Cumplida: 108%
                </span>
              </div>
              <p style={{ fontSize: '12px', color: '#cbd5e1', margin: 0, lineHeight: 1.45 }}>
                La cartera actual asciende a <strong style={{ color: '#ffffff' }}>{formatMoney(summary.totalVentas)}</strong> distribuidos en <strong style={{ color: '#ffffff' }}>{summary.totalEvents} eventos</strong>.
                El segmento institucional representa una parte sustancial de los fondos comprometidos en los salones principales, con una proyección de cierre positiva para el trimestre en curso.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              onClick={() => navigate('/informes')}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                background: 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.2)',
                color: '#ffffff',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'background 0.15s ease',
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.18)'}
              onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
            >
              Auditoría de Checklist
            </button>

            <button
              type="button"
              onClick={() => navigate('/calendar')}
              style={{
                padding: '8px 18px',
                borderRadius: '8px',
                background: '#2563eb',
                border: 'none',
                color: '#ffffff',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 2px 6px rgba(37,99,235,0.4)',
                transition: 'background 0.15s ease',
              }}
              onMouseEnter={e => e.currentTarget.style.background = '#1d4ed8'}
              onMouseLeave={e => e.currentTarget.style.background = '#2563eb'}
            >
              Ver Pipeline Kanban
            </button>
          </div>
        </div>
    </>
  );
}
