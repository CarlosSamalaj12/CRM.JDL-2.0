import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Search, X, Plus, Layers, Users, Pencil, Trash2, Check } from 'lucide-react';
import Swal from 'sweetalert2';
import toast from 'react-hot-toast';
import { getEquipos, createEquipo, updateEquipo, deleteEquipo } from '../../services/api.js';
import { useDataSync } from '../../hooks/useDataSync.js';

export default function SettingsEquipos({
  externalEquipos = null,
  externalLoading = null,
  onRequestRefresh = null,
}) {
  const isManaged = Array.isArray(externalEquipos) && typeof onRequestRefresh === 'function';
  const [localEquipos, setLocalEquipos] = useState([]);
  const [localLoading, setLocalLoading] = useState(!isManaged);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [saving, setSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const hasLoadedOnceRef = useRef(false);

  const equipos = isManaged ? externalEquipos : localEquipos;
  const loading = isManaged ? Boolean(externalLoading && externalEquipos.length === 0) : localLoading;

  const loadEquipos = useCallback(async ({ silent = false } = {}) => {
    if (isManaged) {
      onRequestRefresh();
      return;
    }
    if (!silent && !hasLoadedOnceRef.current) setLocalLoading(true);
    try {
      const data = await getEquipos();
      setLocalEquipos(Array.isArray(data) ? data : []);
      hasLoadedOnceRef.current = true;
    } catch {
      toast.error('Error al cargar equipos');
    } finally {
      setLocalLoading(false);
    }
  }, [isManaged, onRequestRefresh]);

  useEffect(() => {
    if (!isManaged) loadEquipos({ silent: false });
  }, [isManaged, loadEquipos]);

  useDataSync('equipo_trabajo', () => {
    if (!isManaged) loadEquipos({ silent: true });
  });
  useDataSync('usuario', () => {
    if (!isManaged) loadEquipos({ silent: true });
  });

  useEffect(() => {
    if (isManaged) return undefined;
    const handler = () => loadEquipos({ silent: true });
    window.addEventListener('usersUpdated', handler);
    return () => window.removeEventListener('usersUpdated', handler);
  }, [isManaged, loadEquipos]);

  const resetForm = () => {
    setShowForm(false);
    setEditId(null);
    setNombre('');
    setDescripcion('');
  };

  const openNew = () => {
    setEditId(null);
    setNombre('');
    setDescripcion('');
    setShowForm(true);
  };

  const openEdit = (eq) => {
    setEditId(eq.id);
    setNombre(eq.nombre || '');
    setDescripcion(eq.descripcion || '');
    setShowForm(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const nombreTrim = nombre.trim();
    if (!nombreTrim) return;
    if (equipos.some((eq) => eq.id !== editId && String(eq.nombre || '').toLowerCase() === nombreTrim.toLowerCase())) {
      toast.error(`Ya existe un equipo llamado "${nombreTrim}"`);
      return;
    }
    setSaving(true);
    try {
      if (editId) {
        await updateEquipo(editId, { nombre: nombreTrim, descripcion: descripcion.trim() });
        toast.success('Equipo actualizado correctamente.');
      } else {
        await createEquipo({ nombre: nombreTrim, descripcion: descripcion.trim() });
        toast.success('Equipo creado correctamente.');
      }
      resetForm();
      window.dispatchEvent(new CustomEvent('usersUpdated'));
      await loadEquipos({ silent: true });
    } catch {
      toast.error('Error al guardar equipo');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (eq) => {
    const res = await Swal.fire({
      icon: 'warning',
      title: 'Eliminar equipo',
      text: `¿Eliminar el equipo "${eq.nombre}"? Los usuarios asignados quedarán sin equipo.`,
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#94a3b8',
      background: '#f8fbff',
      color: '#10243b',
    });
    if (!res.isConfirmed) return;

    try {
      await deleteEquipo(eq.id);
      toast.success('Equipo eliminado.');
      window.dispatchEvent(new CustomEvent('usersUpdated'));
      await loadEquipos({ silent: true });
    } catch {
      toast.error('Error al eliminar equipo');
    }
  };

  const filteredEquipos = useMemo(() => {
    const safe = Array.isArray(equipos) ? equipos : [];
    if (!searchTerm.trim()) return safe;
    const q = searchTerm.toLowerCase().trim();
    return safe.filter(
      (eq) =>
        String(eq.nombre || '').toLowerCase().includes(q) ||
        String(eq.descripcion || '').toLowerCase().includes(q)
    );
  }, [equipos, searchTerm]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, minHeight: 0 }}>
      {/* ── BARRA DE BÚSQUEDA + NUEVO EQUIPO ── */}
      <div className="ua-toolbar-card">
        <div className="ua-toolbar-row">
          <div className="ua-search-wrap">
            <span className="ua-search-icon">
              <Search size={15} strokeWidth={2} />
            </span>
            <input
              type="text"
              className="ua-search-input"
              placeholder="Buscar por nombre de equipo o descripción..."
              value={searchTerm ?? ''}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button
                type="button"
                className="ua-search-clear"
                onClick={() => setSearchTerm('')}
                aria-label="Limpiar búsqueda"
              >
                <X size={13} strokeWidth={2.2} />
              </button>
            )}
          </div>

          <button type="button" className="ua-cta-btn" onClick={openNew}>
            <Plus size={15} strokeWidth={2.2} />
            <span>Nuevo Equipo</span>
          </button>
        </div>
      </div>

      {/* ── FORMULARIO CREAR / EDITAR EQUIPO ── */}
      {showForm && (
        <form className="ua-team-form-card" onSubmit={handleSave}>
          <div className="ua-team-form-head">
            <span className="ua-team-form-title">
              {editId ? <Pencil size={15} strokeWidth={2} color="#2563eb" /> : <Layers size={15} strokeWidth={2} color="#2563eb" />}
              <span>{editId ? 'Editar Equipo de Trabajo' : 'Nuevo Equipo de Trabajo'}</span>
            </span>
            <button
              type="button"
              className="ua-icon-btn"
              onClick={resetForm}
              title="Cerrar formulario"
              aria-label="Cerrar formulario"
            >
              <X size={14} strokeWidth={2} />
            </button>
          </div>

          <div className="ua-team-form-grid">
            <div className="ua-team-field">
              <label htmlFor="teamNameInput">Nombre del equipo *</label>
              <input
                id="teamNameInput"
                type="text"
                placeholder="Ej: Bodega y Contabilidad"
                value={nombre ?? ''}
                onChange={(e) => setNombre(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div className="ua-team-field">
              <label htmlFor="teamDescInput">Descripción (opcional)</label>
              <input
                id="teamDescInput"
                type="text"
                placeholder="Responsabilidades o área operativa..."
                value={descripcion ?? ''}
                onChange={(e) => setDescripcion(e.target.value)}
              />
            </div>
          </div>

          <div className="ua-team-form-actions">
            <button type="button" className="ua-secondary-btn" onClick={resetForm}>
              Cancelar
            </button>
            <button type="submit" className="ua-cta-btn" disabled={saving || !nombre.trim()}>
              <Check size={14} strokeWidth={2.3} />
              <span>{saving ? 'Guardando...' : editId ? 'Guardar Cambios' : 'Crear Equipo'}</span>
            </button>
          </div>
        </form>
      )}

      {/* ── CUADRÍCULA DE TARJETAS DE EQUIPOS ── */}
      <div className="ua-teams-list-card">
        {loading ? (
          <div className="ua-empty-state">
            <Layers size={24} strokeWidth={1.6} color="#94a3b8" />
            <span>Cargando equipos...</span>
          </div>
        ) : filteredEquipos.length === 0 ? (
          <div className="ua-empty-state">
            <Layers size={24} strokeWidth={1.6} color="#94a3b8" />
            <span>
              {searchTerm
                ? `Sin equipos coincidentes con "${searchTerm}"`
                : 'Sin equipos de trabajo registrados aún.'}
            </span>
          </div>
        ) : (
          <div className="ua-teams-grid">
            {filteredEquipos.map((eq) => {
              const membersCount = Number(eq.miembros || 0);
              return (
                <div key={eq.id} className="ua-team-card">
                  <div className="ua-team-card-left">
                    <div className="ua-team-card-icon">
                      <Layers size={17} strokeWidth={1.8} />
                    </div>
                    <div className="ua-team-card-info">
                      <div className="ua-team-card-name">{eq.nombre}</div>
                      {eq.descripcion && <div className="ua-team-card-desc">{eq.descripcion}</div>}
                    </div>
                  </div>

                  <div className="ua-team-card-right">
                    <span className="ua-team-members-badge">
                      <Users size={12} strokeWidth={2} color="#2563eb" />
                      <span>
                        {membersCount} {membersCount === 1 ? 'miembro' : 'miembros'}
                      </span>
                    </span>

                    <div className="ua-actions-row">
                      <button
                        type="button"
                        className="ua-icon-btn ua-icon-btn--edit"
                        onClick={() => openEdit(eq)}
                        title="Editar equipo"
                        aria-label={`Editar equipo ${eq.nombre}`}
                      >
                        <Pencil size={14} strokeWidth={1.9} />
                      </button>
                      <button
                        type="button"
                        className="ua-icon-btn ua-icon-btn--delete"
                        onClick={() => handleDelete(eq)}
                        title="Eliminar equipo"
                        aria-label={`Eliminar equipo ${eq.nombre}`}
                      >
                        <Trash2 size={14} strokeWidth={1.9} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
