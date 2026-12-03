import { IconCheckCircle, IconFileText, IconHistory, IconPlus, IconX } from '../../components/Icons.jsx';
import { METODOS_PREPARACION } from './constructorUtils';

export default function ConstructorModals({ agregarItem, cargarVersion, creatingIng, handleCreateIngrediente, historial, modalHistorial, modalNotas, modalOpc, modalOpciones, modalPrep, modalQty, newIngNombre, newIngTipo, opcionesIng, setModalHistorial, setModalNotas, setModalOpc, setModalOpciones, setModalPrep, setModalQty, setNewIngNombre, setNewIngTipo, setShowNewIngModal, setShowVersionSelector, showNewIngModal, showVersionSelector, versiones }) {
  return (
    <>
      {showNewIngModal && (
        <div className="pos-modal-overlay">
          <div className="pos-modal" onClick={e => e.stopPropagation()} style={{maxWidth:'380px'}}>
            <div className="pos-modal-header">
              <h3>📦 Nuevo Ingrediente</h3>
              <button onClick={() => setShowNewIngModal(false)}><IconX size={16} /></button>
            </div>
            <div className="pos-modal-body">
              <label>Nombre del ingrediente</label>
              <input
                type="text"
                value={newIngNombre}
                onChange={e => setNewIngNombre(e.target.value)}
                placeholder="Ej: Pechuga de pollo, Arroz, Frijol..."
                autoFocus
                onKeyDown={e => {
                  if (e.key === 'Enter') handleCreateIngrediente();
                  if (e.key === 'Escape') setShowNewIngModal(false);
                }}
              />
              <label>Tipo</label>
              <select value={newIngTipo} onChange={e => setNewIngTipo(e.target.value)}>
                <option value="entradas">🍲 Entradas</option>
                <option value="proteina">🥩 Proteína</option>
                <option value="guarnicion">🥗 Guarnición</option>
                <option value="salsa">🫗 Salsa</option>
                <option value="postre">🍰 Postre</option>
                <option value="tortilla_pan">🌮 Tortilla/Pan</option>
                <option value="bebida">🥤 Bebida</option>
                <option value="refaccion">🥪 Refacción</option>
                <option value="boquita">🍿 Boquita</option>
                <option value="desayuno">🌅 Desayuno</option>
                <option value="otros">📦 Otros</option>
              </select>
            </div>
            <div className="pos-modal-footer">
              <button className="btn-secondary" onClick={() => setShowNewIngModal(false)}>Cancelar</button>
              <button
                className="btn-primary"
                disabled={!newIngNombre.trim() || creatingIng}
                onClick={handleCreateIngrediente}
              >
                {creatingIng ? 'Creando...' : <><IconCheckCircle size={14} /> Crear Ingrediente</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL OPCIONES ─── */}
      {modalOpciones && (
        <div className="pos-modal-overlay">
          <div className="pos-modal" onClick={e => e.stopPropagation()}>
            <div className="pos-modal-header">
              <h3>🍽️ {modalOpciones.nombre}</h3>
              <button onClick={() => setModalOpciones(null)}><IconX size={16} /></button>
            </div>
            <div className="pos-modal-body">
              <label>Método de preparación</label>
              <select value={modalPrep} onChange={e => setModalPrep(e.target.value)}>
                <option value="">Sin especificar</option>
                {METODOS_PREPARACION.map(m => <option key={m} value={m}>{m}</option>)}
              </select>

              {/* Opciones de ingrediente */}
              {opcionesIng[modalOpciones.id]?.length > 0 && (
                <>
                  <label>Opción</label>
                  <select value={modalOpc} onChange={e => setModalOpc(e.target.value)}>
                    <option value="">Sin especificar</option>
                    {opcionesIng[modalOpciones.id].map(o => (
                      <option key={o.id} value={o.id}>{o.nombre_opcion}</option>
                    ))}
                  </select>
                </>
              )}

              <label>Cantidad</label>
              <input type="number" min="0.5" max="99999999" step="0.5" value={modalQty} onChange={e => setModalQty(e.target.value)} />

              <label>Notas</label>
              <input type="text" value={modalNotas} onChange={e => setModalNotas(e.target.value)} placeholder="Ej: Sin cebolla, bien cocido..." />
            </div>
            <div className="pos-modal-footer">
              <button className="btn-secondary" onClick={() => setModalOpciones(null)}>Cancelar</button>
              <button className="btn-primary" onClick={() => {
                const parsedOpc = modalOpc !== '' && modalOpc !== null && modalOpc !== undefined ? Number(modalOpc) : null;
                const safeOpc = Number.isSafeInteger(parsedOpc) && parsedOpc > 0 ? parsedOpc : null;
                const parsedQty = parseFloat(modalQty);
                const safeQty = Number.isFinite(parsedQty) && parsedQty > 0 ? Math.min(parsedQty, 99999999.99) : 1;
                agregarItem(modalOpciones, safeOpc, String(modalPrep || '').trim().slice(0, 100), safeQty, modalNotas);
                setModalOpciones(null);
              }}><IconCheckCircle size={14} /> Agregar</button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL SELECCIÓN DE VERSIÓN ─── */}
      {showVersionSelector && (
        <div className="pos-modal-overlay" style={{padding:'1rem', overflowY:'auto'}}>
          <div className="pos-modal" onClick={e => e.stopPropagation()} style={{maxWidth:'480px', maxHeight:'85vh', display:'flex', flexDirection:'column'}}>
            <div className="pos-modal-header">
              <h3><IconFileText size={16} /> Versiones del Informe</h3>
              <button onClick={() => setShowVersionSelector(false)}><IconX size={16} /></button>
            </div>
            <div className="pos-modal-body" style={{overflowY:'auto'}}>
              <p style={{fontSize:'0.85rem',color:'var(--text-secondary)',marginBottom:'0.5rem'}}>
                Ya existen {versiones.length} versión(es) de informe para esta ocupación.
                ¿Qué deseas hacer?
              </p>
              {versiones.map((v, i) => (
                <button
                  key={v.id}
                  className="pos-bottom-btn"
                  style={{
                    width:'100%', justifyContent:'flex-start', padding:'0.7rem 1rem',
                    border: '1px solid var(--primary)', marginBottom:'0.35rem'
                  }}
                  onClick={() => cargarVersion(v)}
                >
                  <span style={{
                    background:'var(--primary)', color:'white', borderRadius:'var(--radius-full)',
                    padding:'0.1rem 0.5rem', fontSize:'0.72rem', fontWeight:700, marginRight:'0.5rem'
                  }}>v{v.version}</span>
                  <span style={{flex:1, textAlign:'left'}}>
                    <strong>{new Date(v.fecha_creacion).toLocaleDateString('es-ES', {
                      day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit'
                    })}</strong>
                    {i === 0 && (
                      <span style={{
                        background:'var(--success)', color:'white',
                        borderRadius:'var(--radius-full)',
                        padding:'0.05rem 0.5rem', fontSize:'0.65rem', fontWeight:700,
                        marginLeft:'0.4rem', verticalAlign:'middle'
                      }}>Última</span>
                    )}
                    <br />
                    <small style={{color:'var(--text-muted)'}}>{v.total_dias} día(s)</small>
                  </span>
                </button>
              ))}
              <button
                className="pos-bottom-btn pos-bottom-btn-primary"
                style={{width:'100%', justifyContent:'center', marginTop:'0.5rem'}}
                onClick={() => setShowVersionSelector(false)}
              >
                <IconPlus size={15} /> Crear Nueva Versión
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL HISTORIAL ─── */}
      {modalHistorial && (
        <div className="pos-modal-overlay">
          <div className="pos-modal" onClick={e => e.stopPropagation()}>
            <div className="pos-modal-header">
              <h3><IconHistory size={16} /> Historial</h3>
              <button onClick={() => setModalHistorial(false)}><IconX size={16} /></button>
            </div>
            <div className="pos-modal-body">
              {historial.length === 0 && <p className="pos-empty-msg">Sin historial</p>}
              {historial.map(h => (
                <div key={h.id} className="pos-historial-item">
                  <strong>{h.usuario_nombre}</strong> {h.accion}
                  {h.descripcion && <p>{h.descripcion}</p>}
                  <small>{new Date(h.created_at).toLocaleString()}</small>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
