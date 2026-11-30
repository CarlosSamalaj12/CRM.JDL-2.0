import React from 'react';
import { Tag, Megaphone, Image as ImageIcon, Upload, Trash } from 'lucide-react';

const TEMPLATE_VARIABLES_CONFIRMACION = [
  '{nombre_huesped}',
  '{no_folio}',
  '{check_in}',
  '{check_out}',
  '{noches}',
  '{tipo_habitacion}',
  '{cantidad_habitaciones}',
  '{monto_total}'
];

const TEMPLATE_VARIABLES_PROMOCION = [
  '{nombre_huesped}',
  '{segmento}',
  '{descuento}',
  '{vigencia}',
  '{enlace_promo}',
  '{tipo_habitacion}'
];

/**
 * Formulario inline de creación y edición de catálogos y plantillas promocionales de habitaciones.
 */
export default function SettingsHabitacionesCatalogForm({
  isEditing,
  handleSaveCatalogItem,
  editFormData,
  setEditFormData,
  activeTab,
  uploadingImage,
  handleUploadFlyer,
  handleInsertVariable,
  setIsEditing,
  currentTab
}) {
  return (
    <>
    {isEditing && (
      <form
        onSubmit={handleSaveCatalogItem}
        style={{
          background: '#f8fafc',
          border: '1px solid #cbd5e1',
          borderRadius: 12,
          padding: 18,
          marginBottom: 20
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a', marginBottom: 14 }}>
          {editFormData.id ? 'Editar Elemento' : 'Nuevo Elemento del Catálogo'}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', display: 'block', marginBottom: 4 }}>
              Nombre *
            </label>
            <input
              type="text"
              className="hab-input"
              value={editFormData.nombre}
              onChange={e => setEditFormData({ ...editFormData, nombre: e.target.value })}
              required
              style={{ width: '100%' }}
            />
          </div>

          {activeTab === 'tipos_habitacion' && (
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', display: 'block', marginBottom: 4 }}>
                Tarifa Base Sugerida (Q)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="hab-input"
                value={editFormData.tarifa_base ?? ''}
                onFocus={e => e.target.select()}
                onChange={e => setEditFormData({ ...editFormData, tarifa_base: e.target.value })}
                onBlur={e => setEditFormData({ ...editFormData, tarifa_base: e.target.value === '' ? 0 : (parseFloat(e.target.value) || 0) })}
                style={{ width: '100%' }}
              />
            </div>
          )}

          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', display: 'block', marginBottom: 4 }}>
              Orden
            </label>
            <input
              type="number"
              className="hab-input"
              value={editFormData.orden ?? ''}
              onFocus={e => e.target.select()}
              onChange={e => setEditFormData({ ...editFormData, orden: e.target.value })}
              onBlur={e => setEditFormData({ ...editFormData, orden: e.target.value === '' ? 0 : (parseInt(e.target.value, 10) || 0) })}
              style={{ width: '100%' }}
            />
          </div>
        </div>

        <div style={{ marginTop: 12 }}>
          <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', display: 'block', marginBottom: 4 }}>
            Descripción
          </label>
          <input
            type="text"
            className="hab-input"
            value={editFormData.descripcion}
            onChange={e => setEditFormData({ ...editFormData, descripcion: e.target.value })}
            placeholder="Breve nota interna o descripción..."
            style={{ width: '100%' }}
          />
        </div>

        {/* Campos específicos para plantillas */}
        {activeTab === 'plantillas' && (
          <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Tipo de Plantilla (Confirmación vs Promoción) */}
            <div>
              <label style={{ fontSize: 11, fontWeight: 800, color: '#475569', display: 'block', marginBottom: 6 }}>
                Propósito de la Plantilla *
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setEditFormData({ ...editFormData, tipo_plantilla: 'confirmacion' })}
                  style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    border: editFormData.tipo_plantilla === 'confirmacion' ? '2px solid #0284c7' : '1px solid #cbd5e1',
                    background: editFormData.tipo_plantilla === 'confirmacion' ? '#f0f9ff' : '#ffffff',
                    color: editFormData.tipo_plantilla === 'confirmacion' ? '#0369a1' : '#64748b',
                    fontWeight: 800,
                    fontSize: 12,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6
                  }}
                >
                  <Tag size={15} />
                  <span>Confirmación de Reserva</span>
                </button>

                <button
                  type="button"
                  onClick={() => setEditFormData({ ...editFormData, tipo_plantilla: 'promocion' })}
                  style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    border: editFormData.tipo_plantilla === 'promocion' ? '2px solid #e11d48' : '1px solid #cbd5e1',
                    background: editFormData.tipo_plantilla === 'promocion' ? '#fff1f2' : '#ffffff',
                    color: editFormData.tipo_plantilla === 'promocion' ? '#be123c' : '#64748b',
                    fontWeight: 800,
                    fontSize: 12,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6
                  }}
                >
                  <Megaphone size={15} />
                  <span>Oferta / Promoción de Marketing</span>
                </button>
              </div>
            </div>

            {/* Fotografía / Flyer Promocional */}
            <div style={{
              background: '#f8fafc',
              border: '1px dashed #cbd5e1',
              borderRadius: 12,
              padding: '12px 16px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <span style={{ fontSize: 11, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <ImageIcon size={14} color="#e11d48" />
                    <span>Flyer / Imagen Promocional Asociada</span>
                  </span>
                  <span style={{ fontSize: 10, color: '#64748b' }}>
                    Para compartir con el cliente por WhatsApp y correo electrónico
                  </span>
                </div>

                <label style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '6px 12px',
                  borderRadius: 8,
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  fontSize: 11,
                  fontWeight: 800,
                  color: '#334155',
                  cursor: 'pointer'
                }}>
                  <Upload size={13} />
                  <span>{uploadingImage ? 'Cargando...' : 'Subir Imagen / Flyer'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUploadFlyer}
                    disabled={uploadingImage}
                    style={{ display: 'none' }}
                  />
                </label>
              </div>

              {editFormData.imagen_url ? (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: '8px 12px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <img
                      src={editFormData.imagen_url}
                      alt="Flyer preview"
                      style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 6, border: '1px solid #cbd5e1' }}
                    />
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 800, color: '#059669' }}>
                        ✓ Flyer cargado correctamente
                      </div>
                      <div style={{ fontSize: 10, color: '#64748b' }}>
                        Se incluirá enlace y opción de copiar al portapapeles
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setEditFormData({ ...editFormData, imagen_url: '' })}
                    style={{
                      background: '#fef2f2',
                      border: '1px solid #fecaca',
                      color: '#ef4444',
                      borderRadius: 6,
                      padding: '4px 8px',
                      fontSize: 10,
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4
                    }}
                  >
                    <Trash size={12} />
                    <span>Quitar</span>
                  </button>
                </div>
              ) : (
                <div style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic', textAlign: 'center', padding: '6px 0' }}>
                  No hay flyer adjunto. Puedes subir una imagen JPG, PNG o WebP.
                </div>
              )}
            </div>

            {/* Variables Disponibles */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', marginBottom: 6 }}>
                Variables dinámicas disponibles (haz clic para insertar):
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                {(editFormData.tipo_plantilla === 'promocion'
                  ? TEMPLATE_VARIABLES_PROMOCION
                  : TEMPLATE_VARIABLES_CONFIRMACION
                ).map(v => (
                  <span
                    key={v}
                    onClick={() => handleInsertVariable(v, 'plantilla_whatsapp')}
                    title="Haz clic para agregar a WhatsApp"
                    style={{
                      fontSize: 10,
                      fontWeight: 800,
                      background: editFormData.tipo_plantilla === 'promocion' ? '#fff1f2' : '#e0f2fe',
                      color: editFormData.tipo_plantilla === 'promocion' ? '#be123c' : '#0284c7',
                      border: editFormData.tipo_plantilla === 'promocion' ? '1px solid #fecdd3' : '1px solid #bae6fd',
                      padding: '3px 8px',
                      borderRadius: 6,
                      cursor: 'pointer'
                    }}
                  >
                    {v}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', display: 'block', marginBottom: 4 }}>
                Mensaje WhatsApp
              </label>
              <textarea
                rows={4}
                className="hab-input"
                value={editFormData.plantilla_whatsapp}
                onChange={e => setEditFormData({ ...editFormData, plantilla_whatsapp: e.target.value })}
                placeholder={editFormData.tipo_plantilla === 'promocion'
                  ? '¡Hola {nombre_huesped}! En Jardines del Lago tenemos una tarifa especial exclusiva para {segmento}: {descuento}% de descuento...'
                  : 'Hola {nombre_huesped}, te confirmamos tu reserva...'}
                style={{
                  width: '100%',
                  fontFamily: 'inherit'
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', display: 'block', marginBottom: 4 }}>
                Asunto de Correo Electrónico
              </label>
              <input
                type="text"
                className="hab-input"
                value={editFormData.plantilla_correo_asunto}
                onChange={e => setEditFormData({ ...editFormData, plantilla_correo_asunto: e.target.value })}
                placeholder={editFormData.tipo_plantilla === 'promocion'
                  ? 'Oferta Especial Exclusiva ({segmento}) - Jardines del Lago'
                  : 'Confirmación de Reserva Folio #{no_folio}'}
                style={{ width: '100%' }}
              />
            </div>

            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', display: 'block', marginBottom: 4 }}>
                Cuerpo del Correo Electrónico
              </label>
              <textarea
                rows={5}
                className="hab-input"
                value={editFormData.plantilla_correo_cuerpo}
                onChange={e => setEditFormData({ ...editFormData, plantilla_correo_cuerpo: e.target.value })}
                placeholder="Estimado/a {nombre_huesped}..."
                style={{
                  width: '100%',
                  fontFamily: 'inherit'
                }}
              />
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
          <button
            type="button"
            onClick={() => setIsEditing(false)}
            style={{
              padding: '6px 14px',
              borderRadius: 8,
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              fontSize: 12,
              fontWeight: 700,
              color: '#64748b',
              cursor: 'pointer'
            }}
          >
            Cancelar
          </button>
          <button
            type="submit"
            style={{
              padding: '7px 18px',
              borderRadius: 8,
              background: currentTab.color,
              border: 'none',
              fontSize: 12,
              fontWeight: 800,
              color: '#ffffff',
              cursor: 'pointer',
              boxShadow: `0 2px 8px ${currentTab.color}35`
            }}
          >
            Guardar Elemento
          </button>
        </div>
      </form>
    )}
    </>
  );
}
