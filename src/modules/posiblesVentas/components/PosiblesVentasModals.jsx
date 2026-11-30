import MultiSelect from '../../reports/components/MultiSelect';
import { SERVICIOS_FIJOS } from './posiblesVentasUtils';
import { EstadoPill, Icon } from './PosiblesVentasCards';

export default function PosiblesVentasModals({ availableEventsList, editing, form, formSalones, formServicios, handleSave, inputStyle, linkedEventObj, modalOpen, salones, saving, setForm, setFormSalones, setFormServicios, setModalOpen, suggestedMatch, vendedores }) {
  return (
    <>
      {modalOpen && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)',
          backdropFilter: 'blur(3px)', zIndex: 999,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '16px',
        }} onClick={() => setModalOpen(false)}>
          <div style={{
            background: '#ffffff', borderRadius: '16px', border: '1px solid #cbd5e1',
            maxWidth: '560px', width: '100%', maxHeight: '90vh', overflowY: 'auto',
            padding: '24px', boxShadow: '0 20px 40px rgba(15,23,42,0.2)',
          }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '36px', height: '36px', borderRadius: '10px',
                  background: '#f0fdfa', color: '#0f766e',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Icon name={editing ? 'pencil' : 'plus'} size={20} color="#0f766e" strokeWidth={2.3} />
                </div>
                <div>
                  <h3 style={{ fontSize: '17px', fontWeight: 900, color: '#0f172a', margin: 0 }}>
                    {editing ? 'Editar evento asignado' : 'Asignar nuevo evento'}
                  </h3>
                  <p style={{ fontSize: '11.5px', color: '#64748b', margin: '2px 0 0' }}>
                    {editing ? 'Modifica los datos y asignación del prospecto' : 'Ingresa la información básica para notificar al vendedor'}
                  </p>
                </div>
              </div>
              <button onClick={() => setModalOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', padding: '4px', borderRadius: '6px' }}>
                <Icon name="x" size={20} color="#94a3b8" strokeWidth={2.3} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>Nombre del cliente / Empresa *</span>
                <input value={form.nombreCliente} onChange={e => setForm({ ...form, nombreCliente: e.target.value })}
                  style={inputStyle} placeholder="Ej. Juan Pérez / Banco Industrial" autoFocus />
              </label>

              <div className="pv-modal-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>Teléfono</span>
                  <input value={form.telefono} onChange={e => setForm({ ...form, telefono: e.target.value })}
                    style={inputStyle} placeholder="55554444" />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>Correo electrónico</span>
                  <input type="email" value={form.correo} onChange={e => setForm({ ...form, correo: e.target.value })}
                    style={inputStyle} placeholder="cliente@correo.com" />
                </label>
              </div>

              <div className="pv-modal-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>Fecha tentativa del evento</span>
                  <input type="date" value={form.fechaEvento} onChange={e => setForm({ ...form, fechaEvento: e.target.value })}
                    style={inputStyle} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>Cantidad de personas (PAX)</span>
                  <input type="number" value={form.pax} onChange={e => setForm({ ...form, pax: e.target.value })}
                    style={inputStyle} placeholder="Ej. 150" min="1" />
                </label>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>Salones requeridos</span>
                <MultiSelect
                  options={salones.map(s => {
                    const name = typeof s === 'string' ? s : (s?.name || s?.nombre || String(s));
                    return { value: name, label: name };
                  })}
                  selected={formSalones}
                  onChange={vals => setFormSalones(new Set(vals))}
                  placeholder="Seleccionar salones..."
                  emptyLabel="Seleccionar salones..."
                  width="100%"
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>Servicios requeridos</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {SERVICIOS_FIJOS.map(s => {
                    const sel = formServicios.has(s);
                    return (
                      <button key={s} type="button"
                        onClick={() => {
                          setFormServicios(prev => {
                            const next = new Set(prev);
                            if (next.has(s)) next.delete(s); else next.add(s);
                            return next;
                          });
                        }}
                        style={{
                          padding: '5px 12px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 700,
                          border: sel ? '1.5px solid #0284c7' : '1px solid #cbd5e1',
                          background: sel ? '#e0f2fe' : '#ffffff',
                          color: sel ? '#0369a1' : '#475569',
                          cursor: 'pointer', transition: 'all 0.12s',
                        }}>
                        {s}
                      </button>
                    );
                  })}
                </div>
                {[...formServicios].filter(s => !SERVICIOS_FIJOS.includes(s)).length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '6px' }}>
                    {[...formServicios].filter(s => !SERVICIOS_FIJOS.includes(s)).map((s, i) => (
                      <span key={i} style={{ fontSize: '10.5px', fontWeight: 700, color: '#0369a1', padding: '2px 8px', borderRadius: '999px', background: '#e0f2fe', border: '1px solid #bae6fd' }}>
                        {s}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>Requisitos del cliente</span>
                <textarea value={form.notas} onChange={e => setForm({ ...form, notas: e.target.value })}
                  rows={2} style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }} placeholder="Ej. tipo de cocina, restricciones o preferencias del cliente" />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>
                  Vendedor asignado
                </span>
                <select value={form.vendedorId} onChange={e => setForm({ ...form, vendedorId: e.target.value })}
                  style={inputStyle}>
                  <option value="">— Sin asignar —</option>
                  {vendedores.map(v => (
                    <option key={v.id} value={v.id}>{v.fullName || v.name}</option>
                  ))}
                </select>
              </label>

              {editing && (
                <div style={{
                  padding: '12px', borderRadius: '10px',
                  background: '#f8fafc', border: '1px solid #cbd5e1',
                  display: 'flex', flexDirection: 'column', gap: '8px',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', fontWeight: 800, color: '#334155', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <Icon name="link" size={13} color="#0d9488" strokeWidth={2.4} />
                      Reserva vinculada en Calendario
                    </span>
                    {form.eventoId && (
                      <button
                        type="button"
                        onClick={() => setForm(f => ({ ...f, eventoId: '' }))}
                        style={{
                          background: '#fee2e2', border: '1px solid #fca5a5', color: '#b91c1c',
                          fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '6px',
                          cursor: 'pointer',
                        }}
                        title="Desvincular reserva del calendario"
                      >
                        ✕ Desvincular
                      </button>
                    )}
                  </div>

                  {form.eventoId ? (
                    <div style={{
                      background: '#ffffff', border: '1px solid #99f6e4', borderRadius: '8px',
                      padding: '8px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 800, color: '#0f766e' }}>
                          {linkedEventObj ? (linkedEventObj.name || linkedEventObj.nombre) : `Reserva ID: ${form.eventoId}`}
                        </span>
                        <span style={{ fontSize: '11px', color: '#64748b' }}>
                          {linkedEventObj ? `${linkedEventObj.date || linkedEventObj.fecha_evento || ''} · ${linkedEventObj.status || linkedEventObj.estado || ''} · Salón: ${linkedEventObj.salon || linkedEventObj.nombre_salon || '—'}` : 'Reserva conectada'}
                        </span>
                      </div>
                      <span style={{ fontSize: '10.5px', background: '#ccfbf1', color: '#0f766e', fontWeight: 800, padding: '2px 8px', borderRadius: '999px' }}>
                        Conectada
                      </span>
                    </div>
                  ) : (
                    <div>
                      {suggestedMatch && (
                        <div style={{
                          background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '8px',
                          padding: '8px 10px', marginBottom: '8px', display: 'flex', alignItems: 'center',
                          justifyContent: 'space-between', gap: '8px',
                        }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                            <span style={{ fontSize: '11px', fontWeight: 800, color: '#065f46' }}>
                              💡 Reserva coincidente detectada:
                            </span>
                            <span style={{ fontSize: '11.5px', color: '#047857', fontWeight: 600 }}>
                              {suggestedMatch.name || suggestedMatch.nombre} ({suggestedMatch.date || suggestedMatch.fecha_evento || '—'})
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setForm(f => ({ ...f, eventoId: suggestedMatch.id }))}
                            style={{
                              background: '#059669', color: '#ffffff', border: 'none',
                              borderRadius: '6px', padding: '4px 10px', fontSize: '11.5px', fontWeight: 800,
                              cursor: 'pointer', flexShrink: 0,
                            }}
                          >
                            ✓ Vincular
                          </button>
                        </div>
                      )}

                      <select
                        value={form.eventoId || ''}
                        onChange={e => setForm(f => ({ ...f, eventoId: e.target.value }))}
                        style={{ ...inputStyle, fontSize: '12px' }}
                      >
                        <option value="">— Ninguna reserva vinculada (Sin vincular) —</option>
                        {availableEventsList.map(ev => (
                          <option key={ev.id} value={ev.id}>
                            {ev.name || ev.nombre} ({ev.date || ev.fecha_evento || 'Sin fecha'}) — {ev.status || ev.estado || 'Sin estado'}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {editing && (
                <div style={{
                  padding: '8px 12px', borderRadius: '8px',
                  background: '#f8fafc', border: '1px solid #cbd5e1',
                  display: 'flex', alignItems: 'center', gap: '8px',
                }}>
                  <Icon name="lock" size={14} color="#64748b" strokeWidth={2.5} />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', flex: 1 }}>
                    <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#475569' }}>
                      Estado: <EstadoPill estado={editing.estado} />
                    </span>
                    <span style={{ fontSize: '10.5px', color: '#64748b' }}>
                      Se calcula automáticamente del calendario y fecha.
                    </span>
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
                <button onClick={() => setModalOpen(false)}
                  style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#64748b', fontWeight: 700, cursor: 'pointer', fontSize: '12.5px' }}>
                  Cancelar
                </button>
                <button onClick={handleSave} disabled={saving}
                  style={{
                    padding: '8px 20px', borderRadius: '8px', border: 'none',
                    background: 'linear-gradient(135deg, #14b8a6, #0f766e)', color: '#ffffff',
                    fontWeight: 800, cursor: saving ? 'default' : 'pointer', opacity: saving ? 0.6 : 1, fontSize: '12.5px',
                  }}>
                  {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Registrar y notificar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
