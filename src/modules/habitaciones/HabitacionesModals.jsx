import React from 'react';
import { SlidersHorizontal, X, Check, Trash2, AlertTriangle } from 'lucide-react';

/**
 * Modal Bento de filtros avanzados y modal de confirmación/cancelación de reserva.
 */
export default function HabitacionesModals({
  isFilterModalOpen,
  setIsFilterModalOpen,
  filterDesde,
  setFilterDesde,
  filterHasta,
  setFilterHasta,
  filterModulo,
  setFilterModulo,
  catalogos,
  filterFormaPago,
  setFilterFormaPago,
  filterEmpresa,
  setFilterEmpresa,
  companies,
  filterSegmento,
  setFilterSegmento,
  cancelModal,
  handleCloseCancelModal,
  handleConfirmCancelReserva
}) {
  return (
    <>
    {isFilterModalOpen && (
      <div className="hab-modal-backdrop" onClick={() => setIsFilterModalOpen(false)}>
        <div
          className="hab-modal-card"
          onClick={e => e.stopPropagation()}
          style={{ maxWidth: 540 }}
        >
          <div className="hab-modal-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <SlidersHorizontal size={20} color="#059669" />
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 900, color: '#0f172a' }}>
                Filtros Avanzados de Búsqueda
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setIsFilterModalOpen(false)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
            >
              <X size={18} />
            </button>
          </div>

          <div className="hab-modal-body" style={{ gap: 16 }}>
            {/* Rango de Fechas Específico */}
            <div>
              <label className="hab-label">Rango Específico de Check-In / Check-Out</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Desde:</span>
                  <input
                    type="date"
                    className="hab-input"
                    value={filterDesde}
                    onChange={e => setFilterDesde(e.target.value)}
                  />
                </div>
                <div>
                  <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Hasta:</span>
                  <input
                    type="date"
                    className="hab-input"
                    value={filterHasta}
                    onChange={e => setFilterHasta(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* Módulo / Sector */}
            <div>
              <label className="hab-label">Módulo / Sector</label>
              <select
                className="hab-select"
                value={filterModulo}
                onChange={e => setFilterModulo(e.target.value)}
              >
                <option value="">Todos los Módulos</option>
                {(catalogos.modulos || []).map(m => (
                  <option key={m.id} value={m.nombre}>{m.nombre}</option>
                ))}
              </select>
            </div>

            {/* Forma de Pago */}
            <div>
              <label className="hab-label">Forma de Pago</label>
              <select
                className="hab-select"
                value={filterFormaPago}
                onChange={e => setFilterFormaPago(e.target.value)}
              >
                <option value="">Todas las Formas de Pago</option>
                {(catalogos.formasPago || []).map(fp => (
                  <option key={fp.id} value={fp.nombre}>{fp.nombre}</option>
                ))}
              </select>
            </div>

            {/* Empresa o Razón Social */}
            <div>
              <label className="hab-label">Empresa</label>
              <select
                className="hab-select"
                value={filterEmpresa}
                onChange={e => setFilterEmpresa(e.target.value)}
              >
                <option value="">Todas las Empresas</option>
                <option value="particular">Solo Huéspedes Particulares</option>
                {companies.map(c => (
                  <option key={c.id} value={c.name || c.nombre}>{c.name || c.nombre}</option>
                ))}
              </select>
            </div>

            {/* Segmento de Cliente (Bancos, ONGs, etc.) */}
            <div>
              <label className="hab-label">Segmento de Cliente</label>
              <select
                className="hab-select"
                value={filterSegmento}
                onChange={e => setFilterSegmento(e.target.value)}
              >
                <option value="">Todos los Segmentos</option>
                {(catalogos.tiposCliente || []).map(tc => (
                  <option key={tc.id} value={tc.id}>{tc.nombre}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="hab-modal-footer">
            <button
              type="button"
              className="hab-btn-cancel"
              onClick={() => {
                setFilterDesde('');
                setFilterHasta('');
                setFilterModulo('');
                setFilterFormaPago('');
                setFilterEmpresa('');
                setFilterSegmento('');
              }}
            >
              Limpiar Filtros
            </button>

            <button
              type="button"
              className="hab-btn-submit"
              onClick={() => setIsFilterModalOpen(false)}
            >
              <Check size={16} strokeWidth={2.4} />
              <span>Aplicar Filtros</span>
            </button>
          </div>
        </div>
      </div>
    )}

    {cancelModal.isOpen && cancelModal.reserva && (
      <div className="hab-modal-backdrop" onClick={handleCloseCancelModal}>
        <div
          className="hab-modal-card"
          onClick={e => e.stopPropagation()}
          style={{
            maxWidth: 460,
            borderRadius: 20,
            padding: 0,
            overflow: 'hidden',
            boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
            border: '1px solid #e2e8f0'
          }}
        >
          <div style={{
            background: 'linear-gradient(180deg, #fef2f2 0%, #ffffff 100%)',
            padding: '24px 24px 16px',
            borderBottom: '1px solid #fee2e2',
            display: 'flex',
            alignItems: 'flex-start',
            gap: 16
          }}>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: '#fee2e2',
              color: '#dc2626',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <Trash2 size={22} strokeWidth={2.2} />
            </div>
            <div style={{ flex: 1 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: '#991b1b' }}>
                ¿Cancelar esta reserva?
              </h3>
              <p style={{ margin: '6px 0 0 0', fontSize: 13, color: '#7f1d1d', lineHeight: 1.4 }}>
                La reserva del huésped <strong>{cancelModal.reserva.nombre_huesped}</strong> (Folio: <strong>#{cancelModal.reserva.no_folio || 'S/N'}</strong>) será cancelada y las habitaciones quedarán liberadas.
              </p>
            </div>
          </div>

          <div style={{ padding: '16px 24px', background: '#ffffff', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#475569' }}>
              <span>Habitación:</span>
              <span style={{ fontWeight: 700, color: '#0f172a' }}>{cancelModal.reserva.tipo_habitacion_nombre}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#475569' }}>
              <span>Estancia:</span>
              <span style={{ fontWeight: 700, color: '#0f172a' }}>{cancelModal.reserva.fecha_check_in} al {cancelModal.reserva.fecha_check_out} ({cancelModal.reserva.noches} noches)</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#475569' }}>
              <span>Monto Total:</span>
              <span style={{ fontWeight: 800, color: '#059669' }}>Q {Number(cancelModal.reserva.monto_total || 0).toFixed(2)}</span>
            </div>
          </div>

          <div style={{
            padding: '16px 24px',
            background: '#f8fafc',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10
          }}>
            <button
              type="button"
              className="hab-btn-delete-hard"
              onClick={() => handleConfirmCancelReserva(true)}
              disabled={cancelModal.loading}
              title="Elimina permanentemente el registro de la base de datos (ideal si se duplicó por error)"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                height: 38,
                padding: '0 14px',
                borderRadius: 11,
                fontSize: 12,
                fontWeight: 700,
                background: '#ffffff',
                color: '#dc2626',
                border: '1px solid #fca5a5',
                cursor: cancelModal.loading ? 'not-allowed' : 'pointer',
                opacity: cancelModal.loading ? 0.6 : 1
              }}
            >
              <Trash2 size={14} />
              <span>{cancelModal.loading && cancelModal.loadingHard ? 'Eliminando...' : 'Eliminar Duplicado'}</span>
            </button>

            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <button
                type="button"
                className="hab-btn-cancel"
                onClick={handleCloseCancelModal}
                disabled={cancelModal.loading}
                style={{
                  height: 38,
                  padding: '0 16px',
                  borderRadius: 11,
                  fontSize: 13,
                  fontWeight: 700,
                  background: '#f1f5f9',
                  color: '#475569',
                  border: '1px solid #cbd5e1',
                  cursor: cancelModal.loading ? 'not-allowed' : 'pointer'
                }}
              >
                No cancelar
              </button>
              <button
                type="button"
                className="hab-btn-confirm-cancel"
                onClick={() => handleConfirmCancelReserva(false)}
                disabled={cancelModal.loading}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  height: 38,
                  padding: '0 18px',
                  borderRadius: 11,
                  fontWeight: 800,
                  fontSize: 13,
                  background: '#dc2626',
                  color: '#ffffff',
                  border: '1px solid #b91c1c',
                  cursor: cancelModal.loading ? 'not-allowed' : 'pointer',
                  boxShadow: '0 2px 8px rgba(220, 38, 38, 0.25)',
                  opacity: cancelModal.loading ? 0.7 : 1
                }}
              >
                <AlertTriangle size={15} />
                <span>{cancelModal.loading && !cancelModal.loadingHard ? 'Cancelando...' : 'Sí, cancelar reserva'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
