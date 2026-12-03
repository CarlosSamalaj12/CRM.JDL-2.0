import { IconCheckCircle, IconPlus, IconSearch, IconX } from '../../components/Icons.jsx';
import { imagenUrl } from '../../services/api.js';
import { ALERTAS_PREDEFINIDAS, CATEGORIAS, MONTAJE_CAMPOS } from './constructorUtils';

export default function ConstructorElementsPanel({ activeDay, categoriaActiva, configEquipos, configMesas, configSillas, configTiposMontaje, diaActivo, dias, editarMontaje, elementosFiltrados, eliminarMontaje, fileInputRef, handleAddImagen, handleDeleteImagen, handleGuardarMontaje, handleUpdateImagenDescripcion, handleUploadImagen, imagenDesc, imagenes, montajeData, montajeEditIdx, previewUrl, salonesList, searchElemento, seleccionarMenu, seleccionarPlatillo, selectedFile, setDias, setImagenDesc, setLightboxIndex, setLightboxOpen, setMontajeData, setMontajeEditIdx, setNewIngNombre, setNewIngTipo, setSearchElemento, setSelectedFile, setShowNewIngModal, setUrlInput, toggleIngrediente, uploadingImg, urlInput }) {
  return (
        <div className="pos-elementos">
          <div className="pos-elem-search">
            <IconSearch size={14} />
            <input
              type="text" placeholder={`Buscar en ${CATEGORIAS.find(c => c.id === categoriaActiva)?.label || 'elementos'}...`}
              value={searchElemento} onChange={e => setSearchElemento(e.target.value)}
            />
            {searchElemento && <button className="pos-elem-clear" onClick={() => setSearchElemento('')}><IconX size={14} /></button>}
            {['entradas', 'carnes', 'guarniciones', 'salsas', 'postres', 'bebidas', 'refacciones', 'boquitas', 'desayunos'].includes(categoriaActiva) && (
              <button
                className="pos-elem-add-btn"
                onClick={() => {
                              const tipoMap = { entradas:'entradas', carnes:'proteina', guarniciones:'guarnicion', salsas:'salsa', postres:'postre', bebidas:'bebida', refacciones:'refaccion', boquitas:'boquita', desayunos:'desayuno' };
                              setShowNewIngModal(true);
                              setNewIngNombre('');
                              setNewIngTipo(tipoMap[categoriaActiva] || 'proteina');
                            }}
                title="Agregar nuevo ingrediente"
              >
                <IconPlus size={13} /> Nvo
              </button>
            )}
          </div>

          <div className="pos-elem-grid">
            {/* Categoría: Menús */}
            {categoriaActiva === 'menus' && (
              <>
                {elementosFiltrados.map(menu => {
                  const selected = diaActivo.menuAsignado?.id === menu.id;
                  return (
                    <button
                      key={menu.id}
                      className={`pos-elem-btn ${selected ? 'pos-elem-btn-selected' : ''}`}
                      onClick={() => seleccionarMenu(menu)}
                    >
                      <span className="pos-elem-icon">📋</span>
                      <span className="pos-elem-name">
                        {menu.nombre_menu}
                      </span>
                      {selected && <span className="pos-elem-check"><IconCheckCircle size={14} /></span>}
                    </button>
                  );
                })}
              </>
            )}

            {/* Categoría: Platillos */}
            {categoriaActiva === 'platillos' && (
              <>
                {elementosFiltrados.map(p => {
                  const selected = diaActivo.platillo?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      className={`pos-elem-btn ${selected ? 'pos-elem-btn-selected' : ''}`}
                      onClick={() => seleccionarPlatillo(p)}
                    >
                      <span className="pos-elem-icon">🍽️</span>
                      <span className="pos-elem-name">
                        {p.nombre_platillo}
                      </span>
                      {selected && <span className="pos-elem-check"><IconCheckCircle size={14} /></span>}
                    </button>
                  );
                })}
              </>
            )}

            {/* Categorías: Ingredientes */}
            {['entradas', 'carnes', 'guarniciones', 'salsas', 'postres', 'bebidas', 'refacciones', 'boquitas', 'desayunos'].includes(categoriaActiva) && elementosFiltrados.map(ing => {
              const selected = diaActivo.selectedItems.some(i => i.ingrediente_id === ing.id);
              return (
                <button
                  key={ing.id}
                  className={`pos-elem-btn ${selected ? 'pos-elem-btn-selected' : ''}`}
                  onClick={() => toggleIngrediente(ing)}
                >
                  <span className="pos-elem-icon">{CATEGORIAS.find(c => c.id === categoriaActiva)?.icon || '📦'}</span>
                  <span className="pos-elem-name">{ing.nombre}</span>
                  {selected && <span className="pos-elem-check"><IconCheckCircle size={14} /></span>}
                </button>
              );
            })}

            {/* Categoría: Alertas */}
            {categoriaActiva === 'alertas' && (
              <div className="pos-alertas-form">
                <h4>Alertas / Restricciones</h4>
                <p className="pos-alertas-desc">
                  Marca las alertas importantes para que todos las vean en el informe.
                </p>
                <div className="pos-alertas-grid">
                  {ALERTAS_PREDEFINIDAS.map(a => {
                    const active = (diaActivo.alertas || []).includes(a.label);
                    return (
                      <button
                        key={a.label}
                        type="button"
                        className={`pos-alerta-btn ${active ? 'active' : ''}`}
                        onClick={() => {
                          setDias(prev => {
                            const nd = [...prev];
                            if (!nd[activeDay]) return prev;
                            const current = nd[activeDay].alertas || [];
                            const updated = current.includes(a.label)
                              ? current.filter(x => x !== a.label)
                              : [...current, a.label];
                            nd[activeDay] = { ...nd[activeDay], alertas: updated };
                            return nd;
                          });
                        }}
                      >
                        <span className="pos-alerta-emoji">{a.emoji}</span>
                        <span className="pos-alerta-label">{a.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Alerta personalizada */}
                <div className="pos-alerta-custom">
                  <label>Alerta personalizada</label>
                  <div className="pos-alerta-custom-row">
                    <input
                      type="text"
                      placeholder="Ej: Alérgico al maní, Diabetes, Hipertensión..."
                      value={diaActivo.alertaCustom || ''}
                      onChange={e => {
                        const val = e.target.value;
                        setDias(prev => {
                          const nd = [...prev];
                          if (!nd[activeDay]) return prev;
                          nd[activeDay] = { ...nd[activeDay], alertaCustom: val };
                          return nd;
                        });
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Categoría: Montaje — multi-salón */}
            {categoriaActiva === 'montaje' && (
              <div className="pos-montaje-form">
                <h4>Configuración de Montaje</h4>

                {/* ─── LISTA DE MONTAJES EXISTENTES ─── */}
                {(diaActivo.montaje || []).length > 0 && (
                  <div className="pos-montaje-list">
                    {(diaActivo.montaje || []).map((m, i) => (
                      <div key={i} className={`pos-montaje-list-item ${montajeEditIdx === i ? 'active' : ''}`}>
                        <div className="pos-montaje-list-info" onClick={() => editarMontaje(i)}>
                          <span className="pos-montaje-list-icon">🏛️</span>
                          <div>
                            <span className="pos-montaje-list-name">{m.salon || 'Sin salón'}</span>
                            {m.tipo_montaje && <span className="pos-montaje-list-meta">{m.tipo_montaje}</span>}
                          </div>
                        </div>
                        <button className="pos-montaje-list-del" onClick={() => eliminarMontaje(i)} title="Eliminar">✕</button>
                      </div>
                    ))}
                  </div>
                )}

                {/* ─── NUEVO/EDITAR FORMULARIO ─── */}
                <div className="pos-montaje-form-card">
                  <div className="pos-montaje-form-header">
                    {montajeEditIdx !== null ? `Editando: ${montajeData.salon || ''}` : 'Nuevo montaje'}
                  </div>

                  {/* Campo Salón con autocompletado */}
                  <div className="pos-montaje-campo">
                    <label>Salón *</label>
                    <input
                      type="text" value={montajeData.salon || ''}
                      onChange={e => setMontajeData({...montajeData, salon: e.target.value})}
                      placeholder="Escribe o selecciona un salón..."
                      list="salones-list"
                    />
                    <datalist id="salones-list">
                      {salonesList.map(s => <option key={s} value={s} />)}
                    </datalist>
                  </div>

                  {MONTAJE_CAMPOS.map(campo => {
                    // Helper para renderizar toggle buttons de config con input de texto sincronizado
                    if (campo.type === 'config-equipo' || campo.type === 'config-silla' || campo.type === 'config-mesa') {
                      const items = campo.type === 'config-equipo' ? configEquipos
                        : campo.type === 'config-silla' ? configSillas : configMesas;
                      const current = montajeData[campo.key] || '';
                      const selected = current ? current.split(',').map(s => s.trim()).filter(Boolean) : [];
                      const toggle = (nombre) => {
                        const exists = selected.includes(nombre);
                        const updated = exists
                          ? selected.filter(s => s !== nombre)
                          : [...selected, nombre];
                        setMontajeData({...montajeData, [campo.key]: updated.join(', ')});
                      };
                      const handleTextChange = (val) => {
                        setMontajeData({...montajeData, [campo.key]: val});
                      };
                      return (
                        <div key={campo.key} className="pos-montaje-campo">
                          <label>{campo.label}</label>
                          <div className="pos-montaje-config-btns">
                            {items.map(item => (
                              <button
                                key={item.id}
                                type="button"
                                className={`pos-montaje-config-btn ${selected.includes(item.nombre) ? 'active' : ''}`}
                                onClick={() => toggle(item.nombre)}
                              >
                                {item.nombre}
                              </button>
                            ))}
                            {items.length === 0 && (
                              <span className="pos-montaje-config-empty">
                                Sin opciones configuradas. Ve a Configuración para agregar.
                              </span>
                            )}
                          </div>
                          <div className="pos-montaje-config-input-row">
                            <input
                              type="text"
                              className="pos-montaje-config-input"
                              placeholder="Selecciona arriba o escribe aquí..."
                              value={current}
                              onChange={e => handleTextChange(e.target.value)}
                            />
                            {current && (
                              <button
                                type="button"
                                className="pos-montaje-config-clear"
                                onClick={() => setMontajeData({...montajeData, [campo.key]: ''})}
                                title="Limpiar selección"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div key={campo.key} className="pos-montaje-campo">
                        <label>{campo.label}</label>
                        {campo.type === 'select' ? (
                          <select value={montajeData[campo.key] || ''} onChange={e => setMontajeData({...montajeData, [campo.key]: e.target.value})}>
                            <option value="">Seleccionar...</option>
                            {(campo.key === 'tipo_montaje' && configTiposMontaje.length > 0
                              ? configTiposMontaje.map(t => t.nombre)
                              : campo.options
                            ).map(o => <option key={o} value={o}>{o}</option>)}
                          </select>
                        ) : campo.type === 'textarea' ? (
                          <textarea value={montajeData[campo.key] || ''} onChange={e => setMontajeData({...montajeData, [campo.key]: e.target.value})} rows={2} />
                        ) : (
                          <input type={campo.type} value={montajeData[campo.key] || ''} onChange={e => setMontajeData({...montajeData, [campo.key]: e.target.value})} />
                        )}
                      </div>
                    );
                  })}

                  <div style={{display:'flex', gap:'0.4rem', marginTop:'0.5rem'}}>
                    {montajeEditIdx !== null && (
                      <button className="btn-secondary" onClick={() => { setMontajeData({}); setMontajeEditIdx(null); }} style={{flex:1}}>
                        Cancelar
                      </button>
                    )}
                    <button className="btn-primary" onClick={handleGuardarMontaje} style={{flex:1}}>
                      <IconCheckCircle size={14} /> {montajeEditIdx !== null ? 'Actualizar' : 'Agregar Montaje'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Categoría: Imágenes */}
            {categoriaActiva === 'imagenes' && (
              <div className="pos-comentarios-panel">
                {imagenes.length === 0 && <p className="pos-empty-msg">Sin imágenes de referencia aún</p>}
                <div style={{display:'flex',flexWrap:'wrap',gap:'0.5rem'}}>
                  {imagenes.map((img, idx) => (
                    <div key={img.id} style={{
                      width:'250px', border:'1px solid var(--border)', borderRadius:'var(--radius-sm)',
                      background:'var(--bg-card)', position:'relative', display:'flex', flexDirection:'column'
                    }}>
                      {/* Contenedor cuadrado fijo 250x250 — imagen completa sin recorte */}
                      <div
                        onClick={() => {
                          setLightboxIndex(idx);
                          setLightboxOpen(true);
                        }}
                        title="Toca para ver en grande (carrusel)"
                        style={{
                          width:'250px', height:'250px', borderRadius:'var(--radius-sm) var(--radius-sm) 0 0',
                          overflow:'hidden', background:'var(--bg-elevated)', display:'flex', alignItems:'center',
                          justifyContent:'center', flexShrink:0, cursor:'pointer'
                        }}
                      >
                        <img src={imagenUrl(img.url)} alt={img.descripcion || ''}
                          style={{maxWidth:'100%', maxHeight:'100%', objectFit:'contain', display:'block'}}
                          onError={e => { e.target.style.display='none'; }}
                        />
                      </div>
                      <div style={{padding:'0.4rem'}}>
                        <textarea
                          defaultValue={img.descripcion || ''}
                          placeholder="Agregar descripción..."
                          rows={Math.max(2, (img.descripcion || '').split('\n').length + 1)}
                          onInput={e => {
                            e.target.style.height = 'auto';
                            e.target.style.height = `${e.target.scrollHeight}px`;
                          }}
                          onBlur={e => handleUpdateImagenDescripcion(img.id, e.target.value)}
                          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.target.blur(); } }}
                          style={{
                            width: '100%',
                            minHeight: '80px',
                            fontSize: '0.75rem',
                            color: 'var(--text)',
                            textAlign: 'center',
                            border: '1px solid var(--border)',
                            borderRadius: 'var(--radius-sm)',
                            background: 'var(--bg-elevated)',
                            padding: '0.5rem',
                            resize: 'vertical',
                            fontFamily: 'inherit',
                            lineHeight: 1.5,
                            overflow: 'auto',
                            boxSizing: 'border-box',
                          }}
                          onFocus={e => {
                            e.target.style.height = 'auto';
                            e.target.style.height = `${e.target.scrollHeight}px`;
                          }}
                        />
                      </div>
                      <button onClick={() => handleDeleteImagen(img.id)}
                        style={{position:'absolute',top:'4px',right:'4px',background:'rgba(0,0,0,0.5)',color:'white',border:'none',borderRadius:'50%',width:'22px',height:'22px',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'12px'}}>
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
                <div style={{display:'flex',flexDirection:'column',gap:'0.4rem',marginTop:'0.5rem'}}>
                  <div style={{fontSize:'0.72rem',fontWeight:600,color:'var(--text-muted)',marginBottom:'0.15rem'}}>Subir archivo</div>
                  {previewUrl && (
                    <div style={{ position: 'relative', width: '120px', height: '90px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', overflow: 'hidden', marginBottom: '0.4rem', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
                      <img src={previewUrl} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="Vista previa" />
                      <button type="button" onClick={() => { setSelectedFile(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}
                        style={{ position: 'absolute', top: '2px', right: '2px', background: 'rgba(0,0,0,0.6)', color: '#fff', border: 'none', borderRadius: '50%', width: '18px', height: '18px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', cursor: 'pointer', fontWeight: 'bold' }}>
                        ✕
                      </button>
                    </div>
                  )}
                  <div style={{display:'flex',gap:'0.35rem',alignItems:'center',flexWrap:'wrap'}}>
                    <input ref={fileInputRef} type="file" accept="image/*" onChange={e => setSelectedFile(e.target.files?.[0] || null)}
                      style={{display:'none'}} />
                    <button className="btn-secondary btn-sm" onClick={() => fileInputRef.current?.click()} style={{whiteSpace:'nowrap'}}>
                      📁 Seleccionar
                    </button>
                    <span style={{fontSize:'0.75rem',color:'var(--text-muted)',flex:1,minWidth:'100px',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
                      {selectedFile?.name || 'Ningún archivo'}
                    </span>
                    <input type="text" value={imagenDesc} onChange={e => setImagenDesc(e.target.value)}
                      placeholder="Descripción" style={{width:'120px',fontSize:'0.78rem'}} />
                    <button className="btn-primary btn-sm" onClick={handleUploadImagen}
                      disabled={!selectedFile || uploadingImg}>
                      {uploadingImg ? 'Subiendo...' : 'Subir'}
                    </button>
                  </div>
                  <div style={{display:'flex',alignItems:'center',gap:'0.5rem',marginTop:'0.15rem'}}>
                    <span style={{flex:1,height:'1px',background:'var(--border)'}} />
                    <span style={{fontSize:'0.7rem',color:'var(--text-muted)'}}>o pegar URL</span>
                    <span style={{flex:1,height:'1px',background:'var(--border)'}} />
                  </div>
                  <div style={{display:'flex',gap:'0.35rem',flexWrap:'wrap'}}>
                    <input type="text" value={urlInput} onChange={e => setUrlInput(e.target.value)}
                      placeholder="https://..." style={{flex:1,minWidth:'150px'}} />
                    <input type="text" value={imagenDesc} onChange={e => setImagenDesc(e.target.value)}
                      placeholder="Descripción" style={{width:'140px',fontSize:'0.78rem'}} />
                    <button className="btn-primary btn-sm" onClick={handleAddImagen} disabled={!urlInput.trim()}>
                      Agregar URL
                    </button>
                  </div>
                </div>
              </div>
            )}

            {elementosFiltrados.length === 0 && !['montaje', 'imagenes'].includes(categoriaActiva) && (
              <div className="pos-empty-msg">Sin resultados</div>
            )}
          </div>
        </div>
  );
}
