import React, { useState, useEffect, useCallback, useRef } from 'react';
import stateService from '../../services/stateService';

function uid() {
  return 'tpl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
}

const emptyItem = { serviceId: '', name: '', qty: 1, price: 0, quantityMode: 'MANUAL' };

export default function SettingsPlantillas({ inline, onBack }) {
  const [templates, setTemplates] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [draftName, setDraftName] = useState('');
  const [draftItems, setDraftItems] = useState([]);
  const [serviceSearch, setServiceSearch] = useState('');
  const [showServiceDropdown, setShowServiceDropdown] = useState(false);
  const searchRef = useRef(null);

  const getResolvedItem = useCallback((item, currentServices = services) => {
    const svcId = String(item.serviceId || item.id || '').trim();
    const svcName = (item.name || '').trim().toLowerCase();
    const svc = (svcId && currentServices.find(s => String(s.id).trim() === svcId)) ||
                (svcName && currentServices.find(s => (s.name || '').trim().toLowerCase() === svcName));
    return {
      ...item,
      serviceId: svc ? String(svc.id) : svcId,
      name: svc ? svc.name : (item.name || 'Servicio'),
      price: svc && (svc.price !== null && svc.price !== undefined) ? Number(svc.price) : Number(item.price || 0),
      quantityMode: svc ? (svc.quantityMode || 'MANUAL') : (item.quantityMode || 'MANUAL'),
      category: svc ? (svc.category || '') : (item.category || ''),
      subcategory: svc ? (svc.subcategory || '') : (item.subcategory || ''),
      isLinked: Boolean(svc),
    };
  }, [services]);

  const loadData = useCallback(async () => {
    try {
      const [data, plantillas] = await Promise.all([
        stateService.loadState(),
        stateService.getPlantillasApi().catch(() => null)
      ]);
      const currentSvcs = data?.services || [];
      setServices(currentSvcs);
      const rawTemplates = plantillas || data?.quoteServiceTemplates || data?.quickTemplates || [];
      setTemplates(rawTemplates);
    } catch { } finally { setLoading(false); }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    const handleEntityChanged = (e) => {
      const ent = e?.detail?.entity;
      if (ent === 'servicio' || ent === 'plantilla' || ent === 'subcategoria_servicio') {
        loadData();
      }
    };
    window.addEventListener('entity:changed', handleEntityChanged);
    return () => window.removeEventListener('entity:changed', handleEntityChanged);
  }, [loadData]);

  useEffect(() => {
    const handleClick = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setShowServiceDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const availableServices = services.filter(s => s.active !== false);
  const filteredServices = availableServices.filter(s =>
    (s.name || '').toLowerCase().includes(serviceSearch.toLowerCase())
  );

  const startCreate = () => {
    setEditingId('new');
    setDraftName('');
    setDraftItems([]);
    setServiceSearch('');
  };

  const startEdit = (tpl) => {
    setEditingId(tpl.id);
    setDraftName(tpl.name);
    setDraftItems((tpl.items || []).map(item => getResolvedItem(item)));
    setServiceSearch('');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraftName('');
    setDraftItems([]);
  };

  const addItem = (service) => {
    setDraftItems(prev => [...prev, {
      serviceId: String(service.id || ''),
      name: service.name || '',
      qty: 1,
      price: Number(service.price) || 0,
      quantityMode: service.quantityMode || 'MANUAL',
      isLinked: true,
      category: service.category || '',
      subcategory: service.subcategory || '',
    }]);
    setServiceSearch('');
    setShowServiceDropdown(false);
  };

  const removeItem = (idx) => {
    setDraftItems(prev => prev.filter((_, i) => i !== idx));
  };

  const updateItem = (idx, field, value) => {
    setDraftItems(prev => prev.map((item, i) =>
      i === idx ? { ...item, [field]: value } : item
    ));
  };

  const handleSave = async () => {
    if (!draftName.trim() || !draftItems.length) return;
    setSaving(true);
    try {
      const now = Date.now();
      const tplId = editingId === 'new' ? `tpl_${now}_${Math.random().toString(36).slice(2, 6)}` : editingId;
      const tplPayload = {
        id: tplId,
        name: draftName.trim(),
        items: draftItems.map(item => {
          const resolved = getResolvedItem(item);
          return {
            serviceId: resolved.serviceId,
            name: resolved.name,
            qty: Number(item.qty) || 1,
            price: item.price !== undefined && item.price !== null ? Number(item.price) : Number(resolved.price || 0),
            quantityMode: resolved.quantityMode || 'MANUAL',
          };
        }),
      };
      await stateService.savePlantillaApi(tplPayload);
      await loadData();
      cancelEdit();
    } catch (err) {
      console.error('Error guardando plantilla:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (tplId) => {
    try {
      await stateService.deletePlantillaApi(tplId);
      await loadData();
    } catch (err) {
      console.error('Error eliminando plantilla:', err);
    }
  };

  const cartSubtotal = draftItems.reduce((sum, item) => sum + (Number(item.qty) * Number(item.price || 0)), 0);

  if (loading) {
    return (
      <div className="settings-page" style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
        Cargando...
      </div>
    );
  }

  const content = (
    <>
      {editingId ? (
        <div className="settings-section-card" style={{ overflow: 'visible' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
                {editingId === 'new' ? 'Nueva plantilla' : 'Editar plantilla'}
              </div>
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                {editingId === 'new'
                  ? 'Selecciona los servicios y asigna cantidades para crear la plantilla.'
                  : 'Modifica los servicios y cantidades de la plantilla.'}
              </div>
            </div>
            <button className="settings-cancel-btn" type="button" onClick={cancelEdit}>
              Cancelar
            </button>
          </div>

          <div className="settings-modern-field" style={{ marginBottom: 14 }}>
            <span>Nombre de la plantilla</span>
            <input
              type="text"
              value={draftName}
              onChange={e => setDraftName(e.target.value)}
              placeholder="Ej: Banquete corporativo básico"
              style={{
                width: '100%',
                background: '#ffffff',
                backgroundColor: '#ffffff',
                color: '#0f172a',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '9px 12px',
                fontSize: '13px',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div style={{ marginBottom: 12 }} ref={searchRef}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Agregar servicio
            </div>
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                className="settings-input-compact"
                style={{
                  width: '100%',
                  background: '#ffffff',
                  backgroundColor: '#ffffff',
                  color: '#0f172a',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '9px 12px',
                  fontSize: '13px',
                  boxSizing: 'border-box',
                }}
                placeholder="Buscar servicio en el catálogo..."
                value={serviceSearch}
                onChange={e => { setServiceSearch(e.target.value); setShowServiceDropdown(true); }}
                onFocus={() => setShowServiceDropdown(true)}
              />
              {showServiceDropdown && (
                <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 100, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, maxHeight: 220, overflowY: 'auto', boxShadow: '0 8px 24px rgba(0,0,0,0.12)' }}>
                  {filteredServices.length > 0 ? (
                    filteredServices.map(s => {
                      const alreadyAdded = draftItems.some(item => String(item.serviceId) === String(s.id));
                      return (
                        <button
                          key={s.id}
                          type="button"
                          disabled={alreadyAdded}
                          style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 12px', border: 'none', borderBottom: '1px solid #f1f5f9', cursor: alreadyAdded ? 'not-allowed' : 'pointer', fontSize: 12, color: alreadyAdded ? '#94a3b8' : '#334155', background: 'transparent' }}
                          onClick={() => { if (!alreadyAdded) addItem(s); }}
                          onMouseEnter={e => { if (!alreadyAdded) e.currentTarget.style.background = '#f8fafc'; }}
                          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                        >
                          <strong>{s.name}</strong>
                          <span style={{ color: '#64748b', marginLeft: 8 }}>Q{Number(s.price || 0).toFixed(2)}</span>
                          <span style={{ color: '#94a3b8', marginLeft: 6, fontSize: 10 }}>{s.quantityMode}</span>
                          {alreadyAdded && <span style={{ float: 'right', color: '#10b981', fontSize: 10, fontWeight: 700 }}>AGREGADO</span>}
                        </button>
                      );
                    })
                  ) : (
                    <div style={{ padding: '12px 14px', color: '#94a3b8', fontSize: 12, textAlign: 'center' }}>
                      {services.length === 0
                        ? 'No hay servicios creados. Ve a Servicios y Catálogos para crear uno.'
                        : 'Ningún servicio coincide con la búsqueda.'}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="settings-table-wrap" style={{ marginBottom: 12 }}>
            <table className="settings-table">
              <thead>
                <tr>
                  <th style={{ width: '40%' }}>Servicio</th>
                  <th style={{ width: '15%' }}>Cantidad</th>
                  <th style={{ width: '18%' }}>Precio unitario</th>
                  <th style={{ width: '17%' }}>Total</th>
                  <th style={{ width: '10%' }}></th>
                </tr>
              </thead>
              <tbody>
                {draftItems.map((item, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 600 }}>
                      <div>{item.name}</div>
                      {item.serviceId ? (
                        <div style={{ fontSize: '10px', color: '#059669', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                          Sincronizado con catálogo {item.category ? `· ${item.category}` : ''}
                        </div>
                      ) : (
                        <div style={{ fontSize: '10px', color: '#94a3b8', marginTop: '2px' }}>
                          Manual
                        </div>
                      )}
                    </td>
                    <td>
                      <input
                        type="number"
                        className="settings-input-compact"
                        style={{
                          width: 80,
                          background: '#ffffff',
                          backgroundColor: '#ffffff',
                          color: '#0f172a',
                          border: '1px solid #cbd5e1',
                          borderRadius: '6px',
                          padding: '6px 8px',
                          textAlign: 'center',
                          boxSizing: 'border-box',
                        }}
                        min="1"
                        value={item.qty}
                        onChange={e => updateItem(i, 'qty', e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        className="settings-input-compact"
                        style={{
                          width: 100,
                          background: '#ffffff',
                          backgroundColor: '#ffffff',
                          color: '#0f172a',
                          border: '1px solid #cbd5e1',
                          borderRadius: '6px',
                          padding: '6px 8px',
                          textAlign: 'right',
                          boxSizing: 'border-box',
                        }}
                        min="0"
                        step="0.01"
                        value={item.price}
                        onChange={e => updateItem(i, 'price', e.target.value)}
                      />
                    </td>
                    <td style={{ fontWeight: 700 }}>
                      Q{(Number(item.qty || 1) * Number(item.price || 0)).toFixed(2)}
                    </td>
                    <td>
                      <div className="settings-table-actions">
                          <button type="button" onClick={() => removeItem(i)} title="Eliminar servicio">
                            <span className="material-symbols-outlined" style={{ fontSize: '18px', color: '#ef4444' }}>delete</span>
                          </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!draftItems.length && (
                  <tr>
                    <td colSpan={5} className="settings-empty-row">
                      No hay servicios agregados. Busca un servicio arriba para agregarlo.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {draftItems.length > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, padding: '8px 14px', background: '#f8fafc', borderRadius: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>
                {draftItems.length} servicio(s) · Subtotal estimado:
              </span>
              <span style={{ fontSize: 16, fontWeight: 900, color: '#0f172a' }}>
                Q{cartSubtotal.toFixed(2)}
              </span>
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button
              className="settings-primary-btn"
              type="button"
              disabled={saving || !draftName.trim() || !draftItems.length}
              onClick={handleSave}
            >
              {saving ? 'Guardando...' : (editingId === 'new' ? 'Crear plantilla' : 'Guardar cambios')}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>Plantillas de Cotización</div>
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                Crea plantillas con servicios predefinidos para agilizar la creación de cotizaciones.
              </div>
            </div>
            <button className="settings-accent-btn" type="button" onClick={startCreate}>
              + Nueva plantilla
            </button>
          </div>

          <div className="settings-table-wrap">
            <table className="settings-table">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Servicios</th>
                  <th>Subtotal estimado</th>
                  <th className="settings-td-center">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {templates.map(tpl => {
                  const resolvedItems = (tpl.items || []).map(it => getResolvedItem(it));
                  const subtotal = resolvedItems.reduce((s, item) => s + (Number(item.qty || 1) * Number(item.price || 0)), 0);
                  return (
                    <tr key={tpl.id}>
                      <td style={{ fontWeight: 700 }}>{tpl.name}</td>
                      <td>{resolvedItems.length} servicio(s)</td>
                      <td style={{ fontWeight: 600 }}>Q{subtotal.toFixed(2)}</td>
                      <td className="settings-td-center">
                        <div className="settings-table-actions">
                          <button type="button" onClick={() => startEdit(tpl)} title="Editar plantilla">
                            <span className="material-symbols-outlined" style={{ fontSize: '18px', color: '#0ea5e9' }}>edit</span>
                          </button>
                          <button type="button" onClick={() => handleDelete(tpl.id)} title="Eliminar plantilla">
                            <span className="material-symbols-outlined" style={{ fontSize: '18px', color: '#ef4444' }}>delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!templates.length && (
                  <tr>
                    <td colSpan={4} className="settings-empty-row">
                      No hay plantillas creadas. Presiona "+ Nueva plantilla" para crear una.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );

  if (inline) {
    return content;
  }

  return (
    <div className="settings-page">
      <div className="reports-page-header" style={{ flexShrink: 0 }}>
        <div className="reports-brand-header">
          <div className="reports-brand-badge">
            <img src="/Oficial_JDL_acua.png" alt="" className="reports-brand-logo" />
          </div>
          <div>
            <div className="reports-eyebrow">EMS Reservas | Jardines del Lago</div>
            <div className="reports-title">Panel de Configuración</div>
            <div className="reports-subtitle">Gestión de plantillas de cotización</div>
          </div>
        </div>
        {onBack && (
          <button className="reports-btn-back" type="button" onClick={onBack}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" /></svg>
            <span>Volver</span>
          </button>
        )}
      </div>
      <div className="settings-page-body" style={{ overflowY: 'auto' }}>
        {content}
      </div>
    </div>
  );
}
