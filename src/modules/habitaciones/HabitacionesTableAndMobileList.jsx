import React from 'react';
import {
  Phone,
  Mail,
  ArrowRight,
  Bed,
  MessageSquare,
  Edit2,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Calendar
} from 'lucide-react';

// Generador armónico de iniciales y paleta para avatar
function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'H';
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getAvatarPalette(name = '') {
  const palettes = [
    { bg: '#eff6ff', text: '#2563eb', border: '#bfdbfe' }, // Blue
    { bg: '#ecfdf5', text: '#059669', border: '#a7f3d0' }, // Emerald
    { bg: '#f5f3ff', text: '#7c3aed', border: '#ddd6fe' }, // Purple
    { bg: '#fffbeb', text: '#d97706', border: '#fde68a' }, // Amber
    { bg: '#fdf2f8', text: '#db2777', border: '#fbcfe8' }, // Rose
    { bg: '#ecfeff', text: '#0891b2', border: '#a5f3fc' }, // Cyan
    { bg: '#f8fafc', text: '#475569', border: '#cbd5e1' }  // Slate
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  const idx = Math.abs(hash) % palettes.length;
  return palettes[idx];
}

/**
 * Listado desktop en tabla y vista móvil en tarjetas Bento para reservas de habitaciones.
 */
export default function HabitacionesTableAndMobileList({
  reservasFiltradas,
  estadoStats,
  loading,
  paginatedReservas,
  reservas,
  handleOpenContact,
  handleOpenEdit,
  handleOpenCancelModal,
  totalItems,
  currentPage,
  pageSize,
  nombreMesAno,
  setPageSize,
  setCurrentPage,
  totalPages
}) {
  return (
    <>
    <div className="hab-table-card">
      {/* Cabecera de la Tarjeta */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '16px 20px',
        borderBottom: '1px solid #f1f5f9',
        flexWrap: 'wrap',
        gap: 12
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h2 style={{ fontSize: 15, fontWeight: 900, color: '#0f172a', margin: 0 }}>
            Listado de Reservas y Ventas
          </h2>
          <span style={{
            background: '#e0f2fe',
            color: '#0369a1',
            padding: '3px 9px',
            borderRadius: 8,
            fontSize: 11,
            fontWeight: 800
          }}>
            {reservasFiltradas.length} activas en pantalla
          </span>
        </div>

        {/* Leyenda de Estados */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 12, fontWeight: 700 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#059669' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#059669' }} />
            {estadoStats.confirmadas} Confirmadas
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#2563eb' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#2563eb' }} />
            {estadoStats.enCasa} En Casa
          </span>
          {estadoStats.completadas > 0 && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#7c3aed' }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#7c3aed' }} />
              {estadoStats.completadas} Completadas
            </span>
          )}
        </div>
      </div>

      {/* Tabla */}
      <div className="hab-table-wrap">
        <table className="hab-table">
          <thead>
            <tr>
              <th>No. Folio</th>
              <th>Huésped & Contacto</th>
              <th>Empresa</th>
              <th>Fechas (In / Out)</th>
              <th>Habitación</th>
              <th>Vendedor & Canal</th>
              <th>Total / Pago</th>
              <th style={{ textAlign: 'right' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>
                  Cargando reservas de habitaciones...
                </td>
              </tr>
            ) : paginatedReservas.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: 44, color: '#94a3b8' }}>
                  No se encontraron reservas con los filtros seleccionados.
                </td>
              </tr>
            ) : (
              paginatedReservas.map(r => {
                const palette = getAvatarPalette(r.nombre_huesped);
                const isRecurrente = (r.telefono && reservas.filter(x => x.telefono === r.telefono).length > 1);
                const st = String(r.estado || 'Confirmada').toLowerCase();

                const isCancelada = st.includes('cancel');

                return (
                  <tr key={r.id} style={{ opacity: isCancelada ? 0.6 : 1 }}>
                    {/* No. Folio */}
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                        <span className="hab-folio-pill">
                          #{r.no_folio || r.id.substring(4, 9)}
                        </span>
                        <span className={`hab-status-pill ${
                          isCancelada ? 'cancelada' :
                          st.includes('casa') || st.includes('check-in') ? 'encasa' :
                          st.includes('completada') || st.includes('check-out') ? 'completada' :
                          st.includes('pendiente') ? 'pendiente' : 'confirmada'
                        }`} style={{ fontSize: 10, padding: '2px 7px' }}>
                          ● {r.estado || 'Confirmada'}
                        </span>
                      </div>
                    </td>

                    {/* Huésped & Contacto */}
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div
                          className="hab-avatar"
                          style={{
                            background: palette.bg,
                            color: palette.text,
                            borderColor: palette.border
                          }}
                        >
                          {getInitials(r.nombre_huesped)}
                        </div>
                        <div>
                          <div style={{ fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span>{r.nombre_huesped}</span>
                            {isRecurrente && (
                              <span style={{
                                background: '#fffbeb',
                                color: '#d97706',
                                border: '1px solid #fde68a',
                                fontSize: 9,
                                fontWeight: 800,
                                padding: '1px 5px',
                                borderRadius: 5
                              }}>
                                VIP
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 11, color: '#64748b', marginTop: 2, display: 'flex', alignItems: 'center', gap: 8 }}>
                            {r.telefono && (
                              <a
                                href={`tel:${r.telefono}`}
                                style={{ color: '#64748b', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 3 }}
                              >
                                <Phone size={11} />
                                <span>{r.telefono}</span>
                              </a>
                            )}
                            {r.correo && (
                              <a
                                href={`mailto:${r.correo}`}
                                style={{ color: '#64748b', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 3 }}
                              >
                                <Mail size={11} />
                                <span>{r.correo}</span>
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Empresa */}
                    <td>
                      {r.empresa_nombre ? (
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          background: '#f5f3ff',
                          color: '#7c3aed',
                          border: '1px solid #ddd6fe',
                          padding: '3px 8px',
                          borderRadius: 7,
                          fontSize: 11,
                          fontWeight: 800
                        }}>
                          {r.empresa_nombre}
                        </span>
                      ) : (
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          background: '#f8fafc',
                          color: '#64748b',
                          border: '1px solid #e2e8f0',
                          padding: '3px 8px',
                          borderRadius: 7,
                          fontSize: 11,
                          fontWeight: 700
                        }}>
                          Particular
                        </span>
                      )}
                    </td>

                    {/* Fechas (In / Out) */}
                    <td>
                      <div style={{ fontWeight: 700, color: '#0f172a', fontSize: 12, display: 'flex', alignItems: 'center', gap: 5 }}>
                        <span>{r.fecha_check_in}</span>
                        <ArrowRight size={12} color="#94a3b8" />
                        <span>{r.fecha_check_out}</span>
                      </div>
                      <div style={{ marginTop: 3 }}>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          background: '#ecfdf5',
                          color: '#059669',
                          border: '1px solid #a7f3d0',
                          padding: '2px 7px',
                          borderRadius: 6,
                          fontSize: 10,
                          fontWeight: 800
                        }}>
                          {r.noches} noche(s)
                        </span>
                      </div>
                    </td>

                    {/* Habitación */}
                    <td>
                      <div style={{ fontWeight: 800, color: '#0f172a', fontSize: 13, display: 'flex', alignItems: 'center', gap: 5 }}>
                        <Bed size={14} color="#0284c7" />
                        <span>{r.cantidad_habitaciones}x {r.tipo_habitacion_nombre || 'Habitación'}</span>
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                        {r.modulo || 'Hotel Principal'}
                      </div>
                    </td>

                    {/* Vendedor & Canal */}
                    <td>
                      <div style={{ fontWeight: 800, color: '#1e293b' }}>
                        {r.vendedor_nombre || 'Sin asignar'}
                      </div>
                      <div style={{ marginTop: 2 }}>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          background: '#eff6ff',
                          color: '#2563eb',
                          border: '1px solid #bfdbfe',
                          padding: '2px 7px',
                          borderRadius: 6,
                          fontSize: 10,
                          fontWeight: 700
                        }}>
                          {r.medio_contacto_nombre || 'Recepción Directa'}
                        </span>
                      </div>
                    </td>

                    {/* Total / Pago */}
                    <td>
                      <div style={{ fontWeight: 900, color: '#059669', fontSize: 14 }}>
                        Q {Number(r.monto_total || 0).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                      <div style={{ marginTop: 2 }}>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          background: '#f1f5f9',
                          color: '#334155',
                          border: '1px solid #cbd5e1',
                          padding: '2px 7px',
                          borderRadius: 6,
                          fontSize: 10,
                          fontWeight: 700
                        }}>
                          {r.forma_pago_nombre || 'Efectivo'}
                        </span>
                      </div>
                    </td>

                    {/* Acciones Bento */}
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div className="hab-action-group">
                        {/* WhatsApp */}
                        <button
                          type="button"
                          className="hab-action-btn whatsapp"
                          title="Enviar WhatsApp al huésped"
                          onClick={() => handleOpenContact(r, 'whatsapp')}
                        >
                          <MessageSquare size={15} strokeWidth={2.4} />
                        </button>

                        {/* Correo */}
                        <button
                          type="button"
                          className="hab-action-btn email"
                          title="Enviar Correo Electrónico"
                          onClick={() => handleOpenContact(r, 'email')}
                        >
                          <Mail size={15} strokeWidth={2.4} />
                        </button>

                        {/* Editar */}
                        <button
                          type="button"
                          className="hab-action-btn edit"
                          title="Editar detalles de la reserva"
                          onClick={() => handleOpenEdit(r)}
                        >
                          <Edit2 size={14} strokeWidth={2.4} />
                        </button>

                        {/* Cancelar / Eliminar */}
                        <button
                          type="button"
                          className="hab-action-btn delete"
                          title="Cancelar o eliminar reserva"
                          onClick={() => handleOpenCancelModal(r)}
                        >
                          <Trash2 size={14} strokeWidth={2.4} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Barra de Paginación Numérica */}
      {totalItems > 0 && (
        <div className="hab-pagination-container">
          <div className="hab-pagination-info">
            Mostrando {(currentPage - 1) * pageSize + 1} - {Math.min(currentPage * pageSize, totalItems)} de {totalItems} reservas registradas en {nombreMesAno}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            {/* Selector de Tamaño */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#64748b' }}>
              <span>Mostrar:</span>
              <select
                className="hab-select"
                value={pageSize}
                onChange={e => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                style={{ height: 30, padding: '0 8px', fontSize: 12 }}
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>

            {/* Botones Numéricos */}
            <div className="hab-pagination-nav">
              <button
                type="button"
                className="hab-page-btn"
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                title="Página anterior"
              >
                <ChevronLeft size={14} />
              </button>

              {Array.from({ length: totalPages }).map((_, i) => {
                const pNum = i + 1;
                // Si hay muchas páginas, mostrar sólo las relevantes
                if (totalPages > 7) {
                  if (pNum !== 1 && pNum !== totalPages && Math.abs(pNum - currentPage) > 1) {
                    if (pNum === 2 || pNum === totalPages - 1) {
                      return <span key={pNum} style={{ padding: '0 4px', color: '#94a3b8' }}>...</span>;
                    }
                    return null;
                  }
                }

                return (
                  <button
                    key={pNum}
                    type="button"
                    className={`hab-page-btn ${currentPage === pNum ? 'active' : ''}`}
                    onClick={() => setCurrentPage(pNum)}
                  >
                    {pNum}
                  </button>
                );
              })}

              <button
                type="button"
                className="hab-page-btn"
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                title="Página siguiente"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>

    {/* ─────────────────────────────────────────────────────────────
        5. Vista Móvil Automática (< 768px): Bento Folios Activos
        ───────────────────────────────────────────────────────────── */}
    <div className="hab-mobile-folios-card">
      <div className="hab-mobile-header-box">
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 900, color: '#0f172a', margin: 0 }}>
            Folios Activos
          </h2>
          <span style={{ fontSize: 11, color: '#64748b' }}>Ordenado por No. Folio (mayor a menor) · {reservasFiltradas.length} reservas</span>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <span className="hab-status-pill confirmada">
            {estadoStats.confirmadas} Conf.
          </span>
          <span className="hab-status-pill encasa">
            {estadoStats.enCasa} En Casa
          </span>
        </div>
      </div>

      {paginatedReservas.length === 0 ? (
        <div style={{ background: '#ffffff', borderRadius: 16, padding: 30, textAlign: 'center', color: '#94a3b8' }}>
          No hay folios registrados con estos filtros.
        </div>
      ) : (
        paginatedReservas.map(r => {
          const palette = getAvatarPalette(r.nombre_huesped);
          const st = String(r.estado || 'Confirmada').toLowerCase();
          const isCancelada = st.includes('cancel');
          const isEnCasa = st.includes('casa') || st.includes('check-in');
          const isCompletada = st.includes('completada') || st.includes('check-out');
          const isPendiente = st.includes('pendiente');

          return (
            <div key={r.id} className="hab-mobile-item-card" style={{ opacity: isCancelada ? 0.6 : 1 }}>
              {/* Fila 1: Folio, Estado y Monto */}
              <div className="hab-mobile-card-row1">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="hab-folio-pill" style={{ fontSize: 11, padding: '3px 8px' }}>
                    #{r.no_folio || r.id.substring(4, 9)}
                  </span>
                  <span className={`hab-status-pill ${
                    isCancelada ? 'cancelada' :
                    isEnCasa ? 'encasa' :
                    isCompletada ? 'completada' :
                    isPendiente ? 'pendiente' : 'confirmada'
                  }`}>
                    ● {r.estado || 'Confirmada'}
                  </span>
                </div>

                <div style={{ fontWeight: 900, color: '#059669', fontSize: 15 }}>
                  Q {Number(r.monto_total || 0).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </div>

              {/* Fila 2: Huésped con Avatar y Botones de Acción Directa */}
              <div className="hab-mobile-card-row2">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    className="hab-avatar"
                    style={{
                      background: palette.bg,
                      color: palette.text,
                      borderColor: palette.border,
                      width: 36,
                      height: 36
                    }}
                  >
                    {getInitials(r.nombre_huesped)}
                  </div>
                  <div>
                    <div style={{ fontWeight: 800, color: '#0f172a', fontSize: 13 }}>
                      {r.nombre_huesped}
                    </div>
                    {r.telefono && (
                      <div style={{ fontSize: 11, color: '#64748b', marginTop: 1 }}>
                        {r.telefono}
                      </div>
                    )}
                  </div>
                </div>

                {/* Acciones directas (Llamar, WhatsApp) */}
                <div style={{ display: 'flex', gap: 6 }}>
                  {r.telefono && (
                    <a
                      href={`tel:${r.telefono}`}
                      className="hab-action-btn edit"
                      style={{ width: 32, height: 32, minWidth: 32, minHeight: 32 }}
                      title="Llamar al huésped"
                    >
                      <Phone size={14} />
                    </a>
                  )}
                  <button
                    type="button"
                    className="hab-action-btn whatsapp"
                    style={{ width: 32, height: 32, minWidth: 32, minHeight: 32 }}
                    title="Enviar WhatsApp"
                    onClick={() => handleOpenContact(r, 'whatsapp')}
                  >
                    <MessageSquare size={14} strokeWidth={2.4} />
                  </button>
                </div>
              </div>

              {/* Fila 3: Habitación y Fechas */}
              <div className="hab-mobile-card-row3">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Bed size={13} color="#0284c7" />
                    {r.cantidad_habitaciones}x {r.tipo_habitacion_nombre || 'Habitación'}
                  </span>
                  <span style={{ fontSize: 11, color: '#64748b' }}>
                    {r.modulo || 'Ppal.'}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                  <span style={{ fontSize: 11, color: '#475569', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Calendar size={12} color="#64748b" />
                    {r.fecha_check_in} → {r.fecha_check_out}
                  </span>
                  <span style={{
                    background: '#ecfdf5',
                    color: '#059669',
                    border: '1px solid #a7f3d0',
                    padding: '1px 6px',
                    borderRadius: 5,
                    fontSize: 10,
                    fontWeight: 800
                  }}>
                    {r.noches} noche(s)
                  </span>
                </div>
              </div>

              {/* Fila 4: Footer de Tarjeta (Vendedor, Forma de Pago, Botón Detalles) */}
              <div className="hab-mobile-card-footer">
                <div style={{ fontSize: 11, color: '#64748b' }}>
                  <span>{r.vendedor_nombre || 'Recepción'} · </span>
                  <span style={{ fontWeight: 700, color: '#334155' }}>{r.forma_pago_nombre || 'Efectivo'}</span>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenEdit(r)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    background: '#eff6ff',
                    color: '#2563eb',
                    border: '1px solid #bfdbfe',
                    borderRadius: 7,
                    padding: '5px 10px',
                    fontSize: 11,
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  <span>Detalles</span>
                  <ChevronRight size={13} />
                </button>
              </div>
            </div>
          );
        })
      )}

      {/* Paginación Mobile */}
      {totalItems > pageSize && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 8 }}>
          <button
            type="button"
            className="hab-page-btn"
            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
            disabled={currentPage === 1}
          >
            <ChevronLeft size={14} />
          </button>
          <span style={{ fontSize: 12, fontWeight: 700, alignSelf: 'center', color: '#475569' }}>
            Pág. {currentPage} de {totalPages}
          </span>
          <button
            type="button"
            className="hab-page-btn"
            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
          >
            <ChevronRight size={14} />
          </button>
        </div>
      )}
    </div>
    </>
  );
}
