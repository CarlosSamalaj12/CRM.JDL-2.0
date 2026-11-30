import React from 'react';
import {
  ShieldAlert,
  Lock,
  CheckCircle2,
  X,
  Trash2
} from 'lucide-react';

/**
 * Modal de confirmación de borrado con protección de integridad referencial.
 */
export default function SettingsHabitacionesDeleteModal({
  deleteModal,
  tabLabel,
  handleCloseDeleteModal,
  handleConfirmDelete
}) {
  return (
    <>
    {deleteModal.isOpen && deleteModal.item && (
      <div
        className="hab-modal-backdrop"
        onClick={handleCloseDeleteModal}
        style={{ animation: 'habModalFadeIn 0.15s ease-out' }}
      >
        <div
          className="hab-modal-card"
          onClick={e => e.stopPropagation()}
          style={{
            maxWidth: 480,
            borderRadius: 20,
            padding: 0,
            overflow: 'hidden',
            boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
            border: '1px solid #e2e8f0'
          }}
        >
          {/* Si está protegido por tener uso en reservas */}
          {deleteModal.usageCount > 0 ? (
            <div>
              {/* Cabecera de Alerta de Integridad */}
              <div style={{
                background: 'linear-gradient(180deg, #fff1f2 0%, #ffffff 100%)',
                padding: '24px 24px 16px',
                borderBottom: '1px solid #fecdd3',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 16
              }}>
                <div style={{
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  background: '#fee2e2',
                  color: '#e11d48',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  boxShadow: '0 4px 12px rgba(225, 29, 72, 0.15)'
                }}>
                  <ShieldAlert size={26} strokeWidth={2.4} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: '#fee2e2',
                    color: '#be123c',
                    fontSize: 10,
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    marginBottom: 6
                  }}>
                    <Lock size={10} strokeWidth={2.6} /> Protección de Integridad
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 900, color: '#0f172a', letterSpacing: '-0.01em', lineHeight: 1.25 }}>
                    No es posible eliminar este elemento
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 3 }}>
                    El registro cuenta con dependencias activas en el CRM
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCloseDeleteModal}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    padding: 4,
                    borderRadius: 6
                  }}
                  title="Cerrar"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Contenido Informativo */}
              <div style={{ padding: '20px 24px' }}>
                {/* Ficha del registro */}
                <div style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 12,
                  padding: '14px 16px',
                  marginBottom: 16
                }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    {tabLabel || 'Catálogo'}
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>
                    {deleteModal.item.nombre}
                  </div>
                  <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    marginTop: 8,
                    padding: '4px 10px',
                    borderRadius: 8,
                    background: '#eff6ff',
                    color: '#1d4ed8',
                    border: '1px solid #bfdbfe',
                    fontSize: 12,
                    fontWeight: 800
                  }}>
                    <Lock size={12} strokeWidth={2.4} />
                    <span>Vinculado a {deleteModal.usageCount} reserva(s) de habitación</span>
                  </div>
                </div>

                {/* Explicación de seguridad */}
                <p style={{ fontSize: 12.5, color: '#334155', lineHeight: 1.55, margin: '0 0 12px 0' }}>
                  Para proteger la consistencia de los datos históricos, trazabilidad contable y reportes de ventas, <strong>los registros que ya han sido utilizados no pueden eliminarse</strong> del sistema.
                </p>

                <div style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  fontSize: 12,
                  color: '#166534'
                }}>
                  <span style={{ fontSize: 14 }}>💡</span>
                  <span>
                    <strong>Sugerencia:</strong> Si no deseas ofrecer más este elemento, puedes usar el botón de <strong>Editar</strong> para modificar su descripción o nombre.
                  </span>
                </div>
              </div>

              {/* Pie de acción */}
              <div style={{
                padding: '14px 24px 20px',
                background: '#f8fafc',
                borderTop: '1px solid #f1f5f9',
                display: 'flex',
                justifyContent: 'flex-end'
              }}>
                <button
                  type="button"
                  onClick={handleCloseDeleteModal}
                  style={{
                    width: '100%',
                    padding: '11px 18px',
                    borderRadius: 10,
                    background: '#0f172a',
                    color: '#ffffff',
                    border: 'none',
                    fontSize: 13,
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: '0 2px 8px rgba(15,23,42,0.15)',
                    transition: 'background 0.2s'
                  }}
                >
                  Entendido, conservar registro
                </button>
              </div>
            </div>
          ) : (
            /* Si está libre de dependencias y es seguro eliminar */
            <div>
              {/* Cabecera de Confirmación */}
              <div style={{
                background: 'linear-gradient(180deg, #fef2f2 0%, #ffffff 100%)',
                padding: '24px 24px 16px',
                borderBottom: '1px solid #fee2e2',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 16
              }}>
                <div style={{
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  background: '#fee2e2',
                  color: '#ef4444',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  boxShadow: '0 4px 12px rgba(239, 68, 68, 0.15)'
                }}>
                  <Trash2 size={24} strokeWidth={2.4} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: '#ecfdf5',
                    color: '#059669',
                    fontSize: 10,
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    marginBottom: 6
                  }}>
                    <CheckCircle2 size={10} strokeWidth={2.6} /> Sin dependencias
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 900, color: '#0f172a', letterSpacing: '-0.01em', lineHeight: 1.25 }}>
                    ¿Eliminar elemento del catálogo?
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 3 }}>
                    Esta acción removerá el registro de las opciones de selección
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCloseDeleteModal}
                  disabled={deleteModal.loading}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    padding: 4,
                    borderRadius: 6
                  }}
                  title="Cerrar"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Contenido */}
              <div style={{ padding: '20px 24px' }}>
                <div style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 12,
                  padding: '14px 16px',
                  marginBottom: 16
                }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    {tabLabel || 'Catálogo'}
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>
                    {deleteModal.item.nombre}
                  </div>
                  {deleteModal.item.descripcion && (
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                      {deleteModal.item.descripcion}
                    </div>
                  )}
                </div>

                <p style={{ fontSize: 13, color: '#334155', lineHeight: 1.5, margin: '0 0 12px 0' }}>
                  ¿Confirmas que deseas eliminar este elemento? El registro no cuenta con reservas asociadas, por lo que su eliminación es segura para el sistema.
                </p>
              </div>

              {/* Pie con botones */}
              <div style={{
                padding: '14px 24px 20px',
                background: '#f8fafc',
                borderTop: '1px solid #f1f5f9',
                display: 'flex',
                gap: 12,
                justifyContent: 'flex-end'
              }}>
                <button
                  type="button"
                  onClick={handleCloseDeleteModal}
                  disabled={deleteModal.loading}
                  style={{
                    flex: 1,
                    padding: '10px 16px',
                    borderRadius: 10,
                    background: '#ffffff',
                    border: '1px solid #cbd5e1',
                    color: '#475569',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: deleteModal.loading ? 'not-allowed' : 'pointer'
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={deleteModal.loading}
                  style={{
                    flex: 1,
                    padding: '10px 18px',
                    borderRadius: 10,
                    background: '#ef4444',
                    color: '#ffffff',
                    border: 'none',
                    fontSize: 13,
                    fontWeight: 800,
                    cursor: deleteModal.loading ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    boxShadow: '0 2px 8px rgba(239, 68, 68, 0.25)'
                  }}
                >
                  <Trash2 size={15} />
                  <span>{deleteModal.loading ? 'Eliminando...' : 'Eliminar Elemento'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    )}
    </>
  );
}
