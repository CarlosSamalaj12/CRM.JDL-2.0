import { loadState as loadCrmState, saveSettingApi } from '../../../services/stateService';
import { modernConfirm, toast } from '../../../utils/toast';
import { useEffect, useRef, useState } from 'react';
import { SECTION_TYPE_OPTIONS } from './checklistUtils';

export default function ChecklistTemplateEditor() {
  const [templates, setTemplates] = useState([]);
  const [saving, setSaving] = useState(false);
  const [selTplId, setSelTplId] = useState('');
  const [tplName, setTplName] = useState('');
  const [tplActive, setTplActive] = useState(true);
  const [secName, setSecName] = useState('');
  const [secType, setSecType] = useState('operativa');
  const [editSecId, setEditSecId] = useState('');
  const [pointTextBySec, setPointTextBySec] = useState({});
  const [pointTypeBySec, setPointTypeBySec] = useState({});
  const [dragOverSecId, setDragOverSecId] = useState(null);
  const [dragOverItemKey, setDragOverItemKey] = useState(null);
  const dragSecIdx = useRef(null);
  const dragItemKey = useRef(null);

  const selTpl = templates.find(t => t.id === Number(selTplId)) || null;

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const state = await loadCrmState();
      setTemplates(Array.isArray(state.checklistTemplates) ? state.checklistTemplates : []);
    } catch (err) { console.error(err); toast('Error al cargar plantillas'); }
  };

  const persist = async (updated) => {
    await saveSettingApi('checklistTemplates', updated);
  };

  const getPointText = (secId) => pointTextBySec[secId] || '';

  const selectTemplate = (id) => {
    setSelTplId(id);
    setPointTextBySec({});
    setSecName(''); setEditSecId(''); setSecType('operativa');
    if (id) {
      const tpl = templates.find(t => t.id === Number(id));
      if (tpl) { setTplName(tpl.name); setTplActive(tpl.active !== false); }
    } else {
      setTplName(''); setTplActive(true);
    }
  };

  /* ─── GUARDAR PLANTILLA ─── */
  const handleSaveTpl = async () => {
    if (!tplName.trim()) { toast('Escribe un nombre para la plantilla'); return; }
    const nameTrimmed = tplName.trim();
    const tplExists = selTplId
      ? templates.some(t => t.name.trim().toLowerCase() === nameTrimmed.toLowerCase() && t.id !== Number(selTplId))
      : templates.some(t => t.name.trim().toLowerCase() === nameTrimmed.toLowerCase());
    if (tplExists) { toast('Ya existe una plantilla con ese nombre'); return; }
    setSaving(true);
    try {
      let updated;
      if (!selTplId) {
        const nt = { id: Date.now(), name: tplName.trim(), active: tplActive, sections: [] };
        updated = [...templates, nt];
        setSelTplId(String(nt.id));
      } else {
        updated = templates.map(t => t.id === Number(selTplId) ? { ...t, name: tplName.trim(), active: tplActive } : t);
      }
      await persist(updated);
      setTemplates(updated);
      toast(selTplId ? 'Plantilla guardada ✓' : 'Plantilla creada ✓');
    } catch (err) { console.error(err); toast('Error al guardar'); }
    finally { setSaving(false); }
  };

  /* ─── INHABILITAR ─── */
  const handleDisable = async () => {
    if (!selTpl) return;
    const ok = await modernConfirm({ title: 'Inhabilitar', message: `¿Inhabilitar "${selTpl.name}"?`, confirmText: 'Inhabilitar', cancelText: 'Cancelar' });
    if (!ok) return;
    const updated = templates.map(t => t.id === selTpl.id ? { ...t, active: false } : t);
    await persist(updated); setTemplates(updated); setTplActive(false);
    toast('Plantilla inhabilitada');
  };

  const handleDeleteTpl = async () => {
    if (!selTpl) return;
    const ok = await modernConfirm({ title: 'Eliminar plantilla', message: `¿Eliminar "${selTpl.name}" y todas sus secciones?`, confirmText: 'Eliminar', cancelText: 'Cancelar' });
    if (!ok) return;
    const updated = templates.filter(t => t.id !== selTpl.id);
    await persist(updated); setTemplates(updated);
    setSelTplId(''); setTplName(''); setTplActive(true);
    toast('Plantilla eliminada');
  };

  /* ─── SECCIÓN CRUD ─── */
  const handleSaveSection = () => {
    const name = secName.trim();
    if (!name) { toast('Escribe un nombre para la sección'); return; }
    if (!selTpl) { toast('Primero selecciona o crea una plantilla'); return; }
    const secExists = selTpl.sections.some(s =>
      s.name.trim().toLowerCase() === name.toLowerCase() &&
      String(s.id) !== String(editSecId)
    );
    if (secExists) { toast('Ya existe una seccion con ese nombre en esta plantilla'); return; }
    let updated;
    if (editSecId) {
      updated = templates.map(t => t.id !== selTpl.id ? t : {
        ...t, sections: t.sections.map(s => s.id === Number(editSecId) ? { ...s, name } : s)
      });
    } else {
      updated = templates.map(t => t.id !== selTpl.id ? t : {
        ...t, sections: [...t.sections, { id: Date.now(), name, type: secType, items: [] }]
      });
    }
    setTemplates(updated);
    setSecName(''); setEditSecId(''); setSecType('operativa');
    persist(updated);
    toast(editSecId ? 'Sección actualizada' : 'Sección agregada');
  };

  const handleDeleteSection = async (sid) => {
    const ok = await modernConfirm({ title: 'Eliminar sección', message: '¿Eliminar esta sección y todos sus puntos?', confirmText: 'Eliminar', cancelText: 'Cancelar' });
    if (!ok) return;
    const updated = templates.map(t => t.id !== selTpl.id ? t : { ...t, sections: t.sections.filter(s => s.id !== sid) });
    setTemplates(updated);
    persist(updated);
    if (String(sid) === editSecId) { setSecName(''); setEditSecId(''); }
    toast('Sección eliminada');
  };

  /* ─── PUNTO CRUD ─── */
  const handleAddPoint = (secId, secType) => {
    const text = getPointText(secId).trim();
    if (!text) { toast('Escribe el texto del punto'); return; }
    if (!selTpl) { toast('Selecciona una plantilla'); return; }
    const type = secType === 'evaluacion' ? (pointTypeBySec[secId] || 'calificable') : undefined;
    const updated = templates.map(t => {
      if (t.id !== selTpl.id) return t;
      return { ...t, sections: t.sections.map(s => {
        if (s.id !== secId) return s;
        const newItem = { id: Date.now(), text, order: s.items.length + 1 };
        if (type) newItem.type = type;
        return { ...s, items: [...s.items, newItem] };
      }) };
    });
    setTemplates(updated);
    persist(updated);
    setPointTextBySec(prev => ({ ...prev, [secId]: '' }));
    toast('Punto agregado');
  };

  const handleDeletePoint = async (secId, itemId) => {
    const ok = await modernConfirm({ title: 'Eliminar punto', message: '¿Eliminar este punto?', confirmText: 'Eliminar', cancelText: 'Cancelar' });
    if (!ok) return;
    const updated = templates.map(t => {
      if (t.id !== selTpl.id) return t;
      return { ...t, sections: t.sections.map(s => {
        if (s.id !== secId) return s;
        const filtered = s.items.filter(i => i.id !== itemId);
        return { ...s, items: filtered.map((i, idx) => ({ ...i, order: idx + 1 })) };
      }) };
    });
    setTemplates(updated);
    persist(updated);
    toast('Punto eliminado');
  };

  const showEditor = !!(selTpl);

  return (
    <div>
      {/* ── Row: Select + Actions ── */}
      <div className="settings-field-group">
        <label className="settings-modern-field">
          <span>Plantilla existente</span>
          <select value={selTplId} onChange={e => selectTemplate(e.target.value)}>
            <option value="">-- Crear nueva plantilla --</option>
            {templates.map(t => (
              <option key={t.id} value={t.id}>{t.name} {t.active !== false ? '' : '(inactiva)'}</option>
            ))}
          </select>
        </label>
        <label className="settings-modern-field">
          <span>Estado</span>
          <label className="settings-switch-inline" style={{ cursor: 'pointer' }}>
            <input type="checkbox" checked={tplActive} onChange={e => setTplActive(e.target.checked)} />
            <span>{tplActive ? 'Plantilla activa' : 'Plantilla inactiva'}</span>
          </label>
        </label>
      </div>

      {/* ── Row: Nombre + Acciones ── */}
      <div className="settings-field-group" style={{ marginBottom: '14px' }}>
        <label className="settings-modern-field">
          <span>O escribe el nombre de la plantilla</span>
          <input type="text" value={tplName} onChange={e => setTplName(e.target.value)}
            placeholder="Ej: Check List Salón de Eventos" />
        </label>
        <div className="settings-modern-field">
          <span>&nbsp;</span>
          <div style={{ display: 'flex', gap: '6px', height: '40px', alignItems: 'center' }}>
            <button className="settings-primary-btn" type="button" onClick={handleSaveTpl}
              disabled={saving || !tplName.trim()}>
              {saving ? 'Guardando...' : (selTplId ? '💾 Guardar plantilla' : '✓ Crear plantilla')}
            </button>
            {selTpl && (
              <>
                <button className="settings-danger-btn" type="button" onClick={handleDisable}>
                  Inhabilitar
                </button>
                <button className="settings-danger-btn" type="button" onClick={handleDeleteTpl}
                  style={{ borderColor: '#fecaca', background: '#fef2f2', color: '#dc2626' }}>
                  Eliminar
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── Editor de secciones y puntos ── */}
      {!showEditor ? (
        <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem', fontStyle: 'italic', border: '1px dashed #e2e8f0', borderRadius: '10px', background: '#f8fafc' }}>
          📋 Selecciona una plantilla existente o escribe el nombre y presiona "Crear plantilla" para empezar.
        </div>
      ) : (
        <>
          {/* Agregar sección */}
          <div style={{ marginBottom: '12px' }}>
            <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '6px' }}>
              {editSecId ? '✎ Editar sección' : '➕ Agregar sección'}
            </span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input type="text" value={secName} onChange={e => setSecName(e.target.value)}
                placeholder="Ej: Salón, Cocina, Baños, Jardín..."
                style={{ flex: 1, padding: '8px 12px', borderRadius: '8px', border: '1.5px solid #d1d9e6', fontSize: '0.82rem', color: '#0f172a', outline: 'none', background: '#fff', fontFamily: 'inherit' }}
                onKeyDown={e => { if (e.key === 'Enter') handleSaveSection(); }} />
              {!editSecId && (
                <div style={{ display: 'flex', gap: '3px', background: '#e2e8f0', borderRadius: '6px', padding: '2px', flexShrink: 0, alignSelf: 'center' }}>
                  {SECTION_TYPE_OPTIONS.map(opt => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSecType(opt.value)}
                      title={opt.desc}
                      style={{
                        padding: '6px 10px', borderRadius: '5px', border: 'none',
                        fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer',
                        background: secType === opt.value ? '#fff' : 'transparent',
                        color: secType === opt.value ? '#0f172a' : '#94a3b8',
                        boxShadow: secType === opt.value ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                        transition: 'all 0.12s', whiteSpace: 'nowrap',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
              <button className={editSecId ? 'settings-cancel-btn' : 'settings-accent-btn'} type="button" onClick={handleSaveSection}>
                {editSecId ? 'Actualizar' : '+ Sección'}
              </button>
              {editSecId && (
                <button className="settings-cancel-btn" type="button" onClick={() => { setSecName(''); setEditSecId(''); setSecType('operativa'); }}>
                  Cancelar
                </button>
              )}
            </div>
          </div>

          {/* Lista de secciones con sus puntos */}
          {selTpl.sections.length === 0 ? (
            <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontSize: '0.82rem', fontStyle: 'italic', border: '1px dashed #e2e8f0', borderRadius: '10px', background: '#fff' }}>
              Sin secciones aún. Escribe el nombre de la primera área y presiona "+ Sección".
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {selTpl.sections.map((sec, secIdx) => (
                <div
                  key={sec.id}
                  onDragOver={e => {
                    e.preventDefault();
                    setDragOverSecId(sec.id);
                  }}
                  onDragLeave={() => setDragOverSecId(null)}
                  onDrop={e => {
                    e.preventDefault();
                    setDragOverSecId(null);
                    const fromIdx = dragSecIdx.current;
                    if (fromIdx === null || fromIdx === secIdx) return;
                    const reordered = [...selTpl.sections];
                    const [moved] = reordered.splice(fromIdx, 1);
                    reordered.splice(secIdx, 0, moved);
                    const updated = templates.map(t => t.id !== selTpl.id ? t : { ...t, sections: reordered });
                    setTemplates(updated);
                    persist(updated);
                    dragSecIdx.current = null;
                  }}
                  style={{
                    border: dragOverSecId === sec.id
                      ? '2px dashed #6366f1'
                      : (editSecId === String(sec.id) ? '2px solid #6366f1' : '1px solid #e2e8f0'),
                    borderRadius: '10px', overflow: 'hidden', background: '#fff',
                    transition: 'border 0.15s ease',
                  }}>
                  {/* Header sección */}
                  <div
                    draggable
                    onDragStart={e => {
                      dragSecIdx.current = secIdx;
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', '');
                    }}
                    onDragEnd={() => { dragSecIdx.current = null; setDragOverSecId(null); }}
                    style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '9px 12px', background: '#f1f5f9', borderBottom: '1px solid #e2e8f0', cursor: 'grab', userSelect: 'none' }}
                  >
                    <span style={{ color: '#94a3b8', fontSize: '0.85rem', cursor: 'grab', lineHeight: 1, flexShrink: 0 }}>⠿</span>
                    <span style={{ fontWeight: 700, fontSize: '0.82rem', color: '#0f172a', flex: 1 }}>
                      {sec.type === 'evaluacion' ? '📊' : '📂'} {sec.name}
                    </span>
                    {/* Toggle tipo de sección */}
                    <div style={{ display: 'flex', gap: '3px', background: '#e2e8f0', borderRadius: '6px', padding: '2px', flexShrink: 0 }}>
                      {SECTION_TYPE_OPTIONS.map(opt => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            const updated = templates.map(t =>
                              t.id !== selTpl.id ? t : {
                                ...t,
                                sections: t.sections.map(s =>
                                  s.id !== sec.id ? s : { ...s, type: opt.value }
                                ),
                              }
                            );
                            setTemplates(updated);
                            persist(updated);
                            toast(`Sección cambiada a "${opt.label}"`);
                          }}
                          title={opt.desc}
                          style={{
                            padding: '2px 6px', borderRadius: '5px', border: 'none',
                            fontSize: '0.62rem', fontWeight: 700, cursor: 'pointer',
                            background: (sec.type || 'operativa') === opt.value ? '#fff' : 'transparent',
                            color: (sec.type || 'operativa') === opt.value ? '#0f172a' : '#94a3b8',
                            boxShadow: (sec.type || 'operativa') === opt.value ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                            transition: 'all 0.12s', whiteSpace: 'nowrap',
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <span style={{
                      fontSize: '0.72rem', fontWeight: 800, color: '#fff',
                      background: sec.items.length > 0 ? '#6366f1' : '#cbd5e1',
                      padding: '2px 10px', borderRadius: '999px',
                    }}>
                      {sec.items.length} punto{sec.items.length !== 1 ? 's' : ''}
                    </span>
                    <button type="button" onClick={() => { setEditSecId(String(sec.id)); setSecName(sec.name); }}
                      className="settings-usr-icon-btn" style={{ color: '#6366f1' }}>✎</button>
                    <button type="button" onClick={() => handleDeleteSection(sec.id)}
                      className="settings-usr-icon-btn" style={{ color: '#dc2626' }}>✕</button>
                  </div>

                  {/* Items */}
                  <div style={{ padding: '8px 12px' }}>
                    {sec.items.length === 0 ? (
                      <div style={{ fontSize: '0.73rem', color: '#94a3b8', fontStyle: 'italic', padding: '4px 0' }}>Sin puntos. Escribe abajo y presiona + Punto.</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', marginBottom: '8px' }}>
                        {sec.items.map((item, idx) => {
                          const itemKey = `${sec.id}_${item.id}`;
                          return (
                            <div
                              key={item.id}
                              draggable
                              onDragStart={e => {
                                dragItemKey.current = itemKey;
                                e.dataTransfer.effectAllowed = 'move';
                                e.dataTransfer.setData('text/plain', '');
                              }}
                              onDragEnd={() => { dragItemKey.current = null; setDragOverItemKey(null); }}
                              onDragOver={e => {
                                e.preventDefault();
                                setDragOverItemKey(itemKey);
                              }}
                              onDragLeave={() => setDragOverItemKey(null)}
                              onDrop={e => {
                                e.preventDefault();
                                setDragOverItemKey(null);
                                const fromKey = dragItemKey.current;
                                if (!fromKey || fromKey === itemKey) return;
                                const [fromSecId, fromItemId] = fromKey.split('_').map(Number);
                                const toIdx = idx;
                                const updated = templates.map(t => {
                                  if (t.id !== selTpl.id) return t;
                                  return {
                                    ...t,
                                    sections: t.sections.map(s => {
                                      if (s.id !== sec.id) return s;
                                      // Only reorder if same section
                                      if (s.id !== fromSecId) return s;
                                      const items = [...s.items];
                                      const fromPos = items.findIndex(i => i.id === fromItemId);
                                      if (fromPos === -1) return s;
                                      const [moved] = items.splice(fromPos, 1);
                                      items.splice(toIdx, 0, moved);
                                      return { ...s, items: items.map((i, pos) => ({ ...i, order: pos + 1 })) };
                                    }),
                                  };
                                });
                                setTemplates(updated);
                                persist(updated);
                                dragItemKey.current = null;
                              }}
                              style={{
                                display: 'flex', alignItems: 'center', gap: '6px', padding: '5px 8px', borderRadius: '6px',
                                background: dragOverItemKey === itemKey ? '#eef2ff' : '#f8fafd',
                                border: dragOverItemKey === itemKey ? '1.5px dashed #6366f1' : '1px solid #f1f5f9',
                                cursor: 'grab', transition: 'background 0.12s, border 0.12s',
                              }}
                            >
                              <span style={{ color: '#94a3b8', fontSize: '0.7rem', cursor: 'grab', lineHeight: 1, flexShrink: 0 }}>⠿</span>
                              <span style={{ width: '18px', height: '18px', borderRadius: '50%', border: '2px solid #d1d9e6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.6rem', fontWeight: 700, color: '#94a3b8', flexShrink: 0 }}>{idx + 1}</span>
                              <span style={{ flex: 1, fontSize: '0.82rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                {item.text}
                                {sec.type === 'evaluacion' && (
                                  <span style={{
                                    fontSize: '0.65rem', fontWeight: 700, padding: '1px 6px', borderRadius: '999px',
                                    background: item.type === 'libre' ? '#ede9fe' : '#f0fdf4',
                                    color: item.type === 'libre' ? '#7c3aed' : '#16a34a',
                                    border: item.type === 'libre' ? '1px solid #c4b5fd' : '1px solid #86efac',
                                    flexShrink: 0
                                  }}>
                                    {item.type === 'libre' ? '📝 Libre' : '⭐ Calificable'}
                                  </span>
                                )}
                              </span>
                              <button type="button" onClick={() => handleDeletePoint(sec.id, item.id)}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: '0.75rem', padding: '2px 4px', borderRadius: '4px' }}
                                onMouseEnter={e => e.currentTarget.style.color = '#dc2626'}
                                onMouseLeave={e => e.currentTarget.style.color = '#94a3b8'}>✕</button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {/* Agregar punto — toggle inline + input + button en una sola fila */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {sec.type === 'evaluacion' && (
                        <div style={{ display: 'flex', gap: '3px', flexShrink: 0 }}>
                          {[{ v: 'calificable', label: '⭐ Cal.', color: '#16a34a', bg: '#f0fdf4', border: '#86efac' }, { v: 'libre', label: '📝 Libre', color: '#7c3aed', bg: '#ede9fe', border: '#c4b5fd' }].map(opt => {
                            const selected = (pointTypeBySec[sec.id] || 'calificable') === opt.v;
                            return (
                              <button key={opt.v} type="button"
                                onClick={() => setPointTypeBySec(prev => ({ ...prev, [sec.id]: opt.v }))}
                                style={{
                                  padding: '4px 9px', borderRadius: '999px', fontSize: '0.67rem', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap',
                                  border: `1.5px solid ${selected ? opt.border : '#d1d9e6'}`,
                                  background: selected ? opt.bg : '#fff',
                                  color: selected ? opt.color : '#94a3b8',
                                  transition: 'all 0.12s'
                                }}>
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      <input type="text"
                        value={getPointText(sec.id)}
                        onChange={e => setPointTextBySec(prev => ({ ...prev, [sec.id]: e.target.value }))}
                        placeholder="Escribe el punto a evaluar..."
                        style={{ flex: 1, padding: '6px 10px', borderRadius: '7px', border: '1.5px solid #d1d9e6', fontSize: '0.78rem', color: '#0f172a', outline: 'none', background: '#fff', fontFamily: 'inherit' }}
                        onKeyDown={e => { if (e.key === 'Enter') handleAddPoint(sec.id, sec.type); }} />
                      <button type="button" onClick={() => handleAddPoint(sec.id, sec.type)}
                        disabled={!getPointText(sec.id).trim()}
                        style={{
                          padding: '6px 12px', borderRadius: '7px', border: 'none',
                          background: getPointText(sec.id).trim() ? '#6366f1' : '#e2e8f0',
                          color: '#fff', fontSize: '0.75rem', fontWeight: 700,
                          cursor: getPointText(sec.id).trim() ? 'pointer' : 'not-allowed', whiteSpace: 'nowrap',
                        }}>
                        + Punto
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
