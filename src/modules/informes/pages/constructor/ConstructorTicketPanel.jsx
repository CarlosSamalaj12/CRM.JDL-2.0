import { IconBuilding, IconCalendar, IconClock, IconFileText, IconGripVertical, IconSettings, IconX } from '../../components/Icons.jsx';
import { TC_ITEM } from './constructorUtils';

export default function ConstructorTicketPanel({ activeDay, cambiarItem, crmFechas, diaActivo, dias, dragIdx, dragOverIdx, eliminarItem, handleDragEnd, handleDragOver, handleDragStart, handleDrop, handleItemTiempoComida, informeId, openTcPopover, salonesList, setDias, setOpenTcPopover, setShowOrdenModal, trasladarDiaAFecha }) {
  return (
        <div className="pos-ticket">
          <div className="pos-ticket-header">
            <IconFileText size={14} />
            Informe {informeId ? `#${informeId}` : '—'}
          </div>
          <div className="pos-ticket-body">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
              <div className="pos-ticket-dia-tag">DÍA {activeDay + 1}</div>
              <button
                type="button"
                onClick={() => setShowOrdenModal(true)}
                title="Ordenar tiempos de comida"
                style={{
                  padding: '4px 8px',
                  borderRadius: '6px',
                  border: '1px solid var(--border)',
                  background: 'var(--bg-card)',
                  color: 'var(--text-muted)',
                  fontSize: '11px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <IconSettings size={12} /> Orden
              </button>
            </div>

            {/* Fecha, Salón y Horario del día */}
            <div className="pos-ticket-dia-info" style={{
              display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '10px',
              padding: '8px 10px',
              background: 'var(--bg-elevated)',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border)',
            }}>
              {/* Selector / Indicador de Fecha del Día */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <label style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <IconCalendar size={12} /> Fecha del Día
                  </label>
                  {crmFechas.length > 0 && !crmFechas.includes(String(diaActivo.fecha || '').slice(0, 10)) && (
                    <span style={{ fontSize: '0.62rem', fontWeight: 800, color: '#b45309', background: '#fef3c7', padding: '1px 5px', borderRadius: '4px', border: '1px solid #fde68a' }}>
                      Fuera de reserva
                    </span>
                  )}
                </div>
                {crmFechas.length > 0 ? (
                  <select
                    value={String(diaActivo.fecha || '').slice(0, 10)}
                    onChange={e => {
                      const newF = e.target.value;
                      if (!newF) return;
                      trasladarDiaAFecha(activeDay, newF);
                    }}
                    style={{
                      width: '100%', padding: '0.35rem 0.5rem',
                      border: crmFechas.includes(String(diaActivo.fecha || '').slice(0, 10)) ? '1px solid var(--border)' : '1.5px solid #d97706',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      background: 'var(--bg-card)',
                      color: 'var(--text-primary)',
                      boxSizing: 'border-box',
                    }}
                  >
                    {!crmFechas.includes(String(diaActivo.fecha || '').slice(0, 10)) && (
                      <option value={String(diaActivo.fecha || '').slice(0, 10)}>
                        ⚠️ {String(diaActivo.fecha || '').slice(0, 10)} (Fecha previa)
                      </option>
                    )}
                    {crmFechas.map(f => (
                      <option key={f} value={f}>
                        {f} (Fecha de reserva)
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="date"
                    value={String(diaActivo.fecha || '').slice(0, 10)}
                    onChange={e => {
                      const val = e.target.value;
                      setDias(prev => {
                        if (!prev[activeDay]) return prev;
                        const nd = [...prev];
                        nd[activeDay] = { ...nd[activeDay], fecha: val };
                        return nd;
                      });
                    }}
                    style={{
                      width: '100%', padding: '0.35rem 0.5rem',
                      border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)',
                      fontSize: '0.82rem',
                      background: 'var(--bg-card)',
                      color: 'var(--text-primary)',
                      boxSizing: 'border-box',
                    }}
                  />
                )}
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <IconBuilding size={12} /> Salón
                  </label>
                  <input
                    type="text"
                    value={diaActivo.salon || ''}
                    onChange={e => {
                      const val = e.target.value;
                      setDias(prev => {
                        if (!prev[activeDay]) return prev;
                        const nd = [...prev];
                        nd[activeDay] = { ...nd[activeDay], salon: val };
                        return nd;
                      });
                    }}
                    placeholder="Salón..."
                    list="salones-dia-list"
                    style={{
                      width: '100%', padding: '0.35rem 0.5rem',
                      border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)',
                      fontSize: '0.82rem',
                      background: 'var(--bg-card)',
                      color: 'var(--text-primary)',
                      boxSizing: 'border-box',
                    }}
                  />
                  <datalist id="salones-dia-list">
                    {salonesList.map(s => <option key={s} value={s} />)}
                  </datalist>
                </div>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <IconClock size={12} /> Horario
                  </label>
                  <input
                    type="text"
                    value={diaActivo.horario || ''}
                    onChange={e => {
                      const val = e.target.value;
                      setDias(prev => {
                        if (!prev[activeDay]) return prev;
                        const nd = [...prev];
                        nd[activeDay] = { ...nd[activeDay], horario: val };
                        return nd;
                      });
                    }}
                    placeholder="Horario..."
                    style={{
                      width: '100%', padding: '0.35rem 0.5rem',
                      border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)',
                      fontSize: '0.82rem',
                      background: 'var(--bg-card)',
                      color: 'var(--text-primary)',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Menú asignado */}
            {diaActivo.menuAsignado && (
              <div className="pos-ticket-menu">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <IconFileText size={12} /> {diaActivo.menuAsignado.nombre_menu}
                  {diaActivo.menuAsignado.categoria_nombre && (
                    <span style={{
                      fontSize:'0.6rem',padding:'0.05rem 0.3rem',
                      borderRadius:'var(--radius-full)',background:'var(--primary-bg)',
                      color:'var(--primary)',fontWeight:600,marginLeft:'0.3rem',
                      verticalAlign:'middle'
                    }}>
                      {diaActivo.menuAsignado.categoria_nombre}
                    </span>
                  )}
                </span>
                <button className="pos-ticket-remove" onClick={() => {
                  setDias(prev => {
                    const nd = [...prev];
                    if (nd[activeDay]) nd[activeDay] = { ...nd[activeDay], menuAsignado: null };
                    return nd;
                  });
                }}><IconX size={12} /></button>
              </div>
            )}

            {/* Platillo seleccionado */}
            {diaActivo.platillo && (
              <div className="pos-ticket-platillo">
                <span>
                  🍽️ {diaActivo.platillo.nombre_platillo}
                  {diaActivo.platillo.categoria_nombre && (
                    <span style={{
                      fontSize:'0.6rem',padding:'0.05rem 0.3rem',
                      borderRadius:'var(--radius-full)',background:'var(--primary-bg)',
                      color:'var(--primary)',fontWeight:600,marginLeft:'0.3rem',
                      verticalAlign:'middle'
                    }}>
                      {diaActivo.platillo.categoria_nombre}
                    </span>
                  )}
                </span>
                <button className="pos-ticket-remove" onClick={() => {
                  setDias(prev => {
                    const nd = [...prev];
                    if (nd[activeDay]) {
                      nd[activeDay] = { ...nd[activeDay], platillo: null, platilloDetalle: null, selectedItems: [] };
                    }
                    return nd;
                  });
                }}><IconX size={12} /></button>
              </div>
            )}

            {/* Items seleccionados */}
            {diaActivo.selectedItems.length > 0 ? (
              <div className="pos-ticket-items">
                {diaActivo.selectedItems.map((item, idx) => {
                  const tipoItem = (item.tipo || '').toLowerCase();
                  const esSimple = tipoItem !== 'carne' && tipoItem !== 'proteina' && tipoItem !== 'proteína' && tipoItem !== 'proteinas' && tipoItem !== 'proteínas';
                  return (
                    <div
                      key={item.comp_id}
                      className={`pos-ticket-item ${dragIdx === idx ? 'pos-ticket-item-dragging' : ''} ${dragOverIdx === idx ? 'pos-ticket-item-drag-over' : ''}`}
                      draggable
                      onDragStart={() => handleDragStart(idx)}
                      onDragOver={(e) => handleDragOver(e, idx)}
                      onDrop={handleDrop}
                      onDragEnd={handleDragEnd}
                    >
                      <div className="pos-ticket-item-top">
                        <span className="pos-ticket-item-drag" data-tooltip="Arrastrar para reordenar">
                          <IconGripVertical size={14} />
                        </span>
                        <span className="pos-ticket-item-nombre">{item.ingrediente_nombre}</span>
                        {!esSimple && (
                          <div
                            className={`pos-ticket-item-qty-control ${
                              ['proteina', 'proteína', 'carne', 'carnes', 'aves', 'plato fuerte'].includes(String(item.tipo || '').toLowerCase())
                                ? 'pos-ticket-item-qty-control--protein'
                                : ''
                            }`}
                            onClick={e => e.stopPropagation()}
                            onMouseDown={e => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              className="pos-ticket-qty-btn"
                              onClick={() => {
                                const curr = Number(item.cantidad) || 1;
                                if (curr > 1) cambiarItem(item.comp_id, 'cantidad', curr - 1);
                              }}
                              title="Restar 1"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              min="1"
                              max="99999999"
                              className="pos-ticket-qty-input"
                              value={item.cantidad ?? 1}
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (raw === '') {
                                  cambiarItem(item.comp_id, 'cantidad', '');
                                  return;
                                }
                                const parsed = Number(raw);
                                if (!Number.isFinite(parsed)) return;
                                const val = Math.min(99999999, Math.max(1, parsed));
                                cambiarItem(item.comp_id, 'cantidad', val);
                              }}
                              onBlur={(e) => {
                                const raw = e.target.value;
                                const parsed = Number(raw);
                                if (raw === '' || !Number.isFinite(parsed) || parsed < 1) {
                                  cambiarItem(item.comp_id, 'cantidad', 1);
                                }
                              }}
                              title="Editar cantidad"
                            />
                            <button
                              type="button"
                              className="pos-ticket-qty-btn"
                              onClick={() => {
                                const curr = Number(item.cantidad) || 0;
                                cambiarItem(item.comp_id, 'cantidad', curr + 1);
                              }}
                              title="Sumar 1"
                            >
                              +
                            </button>
                          </div>
                        )}
                        <div className="pos-ticket-item-tc-popover-wrapper">
                          <button
                            type="button"
                            className={`pos-ticket-item-tc-badge ${item.tiempoComida ? '' : 'pos-ticket-item-tc-badge--none'}`}
                            onClick={() => setOpenTcPopover(openTcPopover === item.comp_id ? null : item.comp_id)}
                            title={TC_ITEM.find(tc => tc.id === item.tiempoComida)?.label || 'Sin tiempo de comida'}
                            style={item.tiempoComida ? {
                              '--tc-color': TC_ITEM.find(tc => tc.id === item.tiempoComida)?.color,
                              '--tc-bg': `${TC_ITEM.find(tc => tc.id === item.tiempoComida)?.color}15`,
                            } : {}}
                          >
                            {item.tiempoComida
                              ? TC_ITEM.find(tc => tc.id === item.tiempoComida)?.icon
                              : '⏱️'}
                          </button>

                          {openTcPopover === item.comp_id && (
                            <div className="pos-ticket-item-tc-popover">
                              <div className="pos-ticket-item-tc-popover-title">Tiempo de comida</div>
                              {TC_ITEM.map(tc => {
                                const selected = item.tiempoComida === tc.id;
                                return (
                                  <button
                                    key={tc.id}
                                    type="button"
                                    className={`pos-ticket-item-tc-popover-option ${selected ? 'selected' : ''}`}
                                    onClick={() => {
                                      handleItemTiempoComida(item.comp_id, selected ? '' : tc.id);
                                      setOpenTcPopover(null);
                                    }}
                                    style={{
                                      '--tc-color': tc.color,
                                      '--tc-bg': `${tc.color}15`,
                                    }}
                                  >
                                    <span className="pos-ticket-item-tc-popover-icon">{tc.icon}</span>
                                    <span className="pos-ticket-item-tc-popover-label">{tc.label}</span>
                                    {selected && <span className="pos-ticket-item-tc-popover-check">✓</span>}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                        <button className="pos-ticket-item-del" onClick={() => eliminarItem(item.comp_id)}>
                          <IconX size={11} />
                        </button>
                      </div>
                      {(item.metodo_preparacion || item.opcion_nombre || item.notas) && (
                        <div className="pos-ticket-item-opts">
                          {item.metodo_preparacion && <span className="pos-ticket-item-prep">Prep: {item.metodo_preparacion}</span>}
                          {item.opcion_nombre && <span className="pos-ticket-item-opc">{item.opcion_nombre}</span>}
                          {item.notas && <span className="pos-ticket-item-notes">📝 {item.notas}</span>}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="pos-ticket-empty">Selecciona un platillo o ingrediente</div>
            )}

            {/* Montaje resumido */}
            {(diaActivo.montaje || []).length > 0 && (
              <div className="pos-ticket-montaje">
                <span>🔧 {diaActivo.montaje.length} montaje(s)</span>
                <div style={{fontSize:'0.68rem',color:'var(--text-muted)',marginTop:'0.15rem'}}>
                  {diaActivo.montaje.map((m, i) => (
                    <div key={i}>• {m.salon || 'Salón ' + (i+1)}{m.tipo_montaje ? ` — ${m.tipo_montaje}` : ''}</div>
                  ))}
                </div>
              </div>
            )}

            {/* Comentarios del Menú */}
            <div className="pos-ticket-comentario-menu">
              <label style={{fontSize:'0.72rem',fontWeight:600,color:'var(--text-muted)',display:'block',marginBottom:'0.25rem'}}>
                💬 Comentarios del Menú
              </label>
              <textarea
                value={diaActivo.comentarioMenu || ''}
                onChange={e => {
                  const val = e.target.value;
                  setDias(prev => {
                    if (!prev[activeDay]) return prev;
                    const nd = [...prev];
                    nd[activeDay] = { ...nd[activeDay], comentarioMenu: val };
                    return nd;
                  });
                }}
                placeholder="Notas, observaciones o comentarios sobre el menú..."
                rows={2}
                style={{
                  width:'100%', padding:'0.4rem 0.5rem',
                  border:'1px solid var(--border)', borderRadius:'var(--radius-sm)',
                  fontSize:'0.78rem', resize:'vertical',
                  background:'var(--bg-elevated)',
                  color:'var(--text-primary)',
                  boxSizing:'border-box',
                }}
              />
            </div>
          </div>
          <div className="pos-ticket-footer">
            {diaActivo.selectedItems.length} ítem(s) · Día {activeDay + 1}
          </div>
        </div>
  );
}
