import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Search,
  X,
  UserPlus,
  Pencil,
  Trash2,
  ClipboardCheck,
  Percent,
  Layers,
  Mail,
  Phone,
  ArrowUpDown,
  ChevronUp,
  Users,
} from 'lucide-react';
import Swal from 'sweetalert2';
import toast from 'react-hot-toast';
import { invalidateStateCache } from '../../services/stateService';
import { useDataSync } from '../../hooks/useDataSync.js';
import { getUsers, getEquipos, toggleUserActive, deleteUser } from '../../services/api.js';

const ROLE_LABELS = {
  admin: 'Administrador',
  recepcionista: 'Recepcionista',
  vendedor: 'Vendedor',
  eventos: 'Eventos',
  coordinador: 'Coordinador',
};

const ROLE_COLORS = {
  admin: { bg: '#fef3c7', color: '#92400e', border: '#fcd34d' },
  recepcionista: { bg: '#dbeafe', color: '#1e40af', border: '#93c5fd' },
  vendedor: { bg: '#dcfce7', color: '#166534', border: '#86efac' },
  eventos: { bg: '#f3e8ff', color: '#6b21a8', border: '#d8b4fe' },
  coordinador: { bg: '#fff7ed', color: '#9a3412', border: '#fed7aa' },
};

const ROLE_FILTER_OPTIONS = [
  { id: 'all', label: 'Todos' },
  { id: 'admin', label: 'Admin' },
  { id: 'vendedor', label: 'Vendedor' },
  { id: 'recepcionista', label: 'Recepcionista' },
  { id: 'eventos', label: 'Eventos' },
  { id: 'coordinador', label: 'Coordinador' },
];

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function SettingsUsers({
  externalUsers = null,
  externalEquipos = null,
  externalLoading = null,
  onRequestRefresh = null,
}) {
  const isManaged = Array.isArray(externalUsers) && typeof onRequestRefresh === 'function';
  const [localUsers, setLocalUsers] = useState([]);
  const [localEquipos, setLocalEquipos] = useState([]);
  const [localLoading, setLocalLoading] = useState(!isManaged);

  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'
  const [sortKey, setSortKey] = useState('name'); // 'name' | 'email' | 'phone' | 'team' | 'role' | 'active'
  const [sortDir, setSortDir] = useState('asc'); // 'asc' | 'desc'
  const [togglingIds, setTogglingIds] = useState(() => new Set());
  const hasLoadedOnceRef = useRef(false);

  const users = isManaged ? externalUsers : localUsers;
  const equipos = isManaged ? (externalEquipos || []) : localEquipos;
  const loading = isManaged ? Boolean(externalLoading && externalUsers.length === 0) : localLoading;

  const fetchUsersAndTeams = useCallback(async ({ silent = false } = {}) => {
    if (isManaged) {
      onRequestRefresh();
      return;
    }
    if (!silent && !hasLoadedOnceRef.current) {
      setLocalLoading(true);
    }
    try {
      const [fetchedUsers, teamsData] = await Promise.all([
        getUsers(),
        getEquipos().catch(err => {
          console.warn('Error al cargar equipos en SettingsUsers:', err);
          return [];
        }),
      ]);
      if (Array.isArray(fetchedUsers)) {
        setLocalUsers(fetchedUsers);
        hasLoadedOnceRef.current = true;
      }
      if (Array.isArray(teamsData)) {
        setLocalEquipos(teamsData);
      }
    } catch (e) {
      console.error('Error cargando usuarios o equipos:', e);
    } finally {
      setLocalLoading(false);
    }
  }, [isManaged, onRequestRefresh]);

  useEffect(() => {
    if (isManaged) return undefined;
    fetchUsersAndTeams({ silent: false });

    const handleSync = () => {
      fetchUsersAndTeams({ silent: true });
    };

    window.addEventListener('usersUpdated', handleSync);
    return () => {
      window.removeEventListener('usersUpdated', handleSync);
    };
  }, [isManaged, fetchUsersAndTeams]);

  useDataSync('usuario', () => {
    if (!isManaged) fetchUsersAndTeams({ silent: true });
  });
  useDataSync('equipo_trabajo', () => {
    if (!isManaged) fetchUsersAndTeams({ silent: true });
  });

  const safeEquipos = Array.isArray(equipos) ? equipos : [];
  const safeUsers = Array.isArray(users) ? users : [];

  const toggleActive = async (userId) => {
    if (togglingIds.has(userId)) return;
    const prevUsers = safeUsers;
    setTogglingIds((prev) => new Set(prev).add(userId));

    if (!isManaged) {
      setLocalUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, active: u.active === false } : u))
      );
    }

    try {
      await toggleUserActive(userId);
      invalidateStateCache();
      window.dispatchEvent(new CustomEvent('usersUpdated'));
      if (isManaged) onRequestRefresh();
      toast.success('Estado actualizado correctamente.', { duration: 1500 });
    } catch (e) {
      if (!isManaged) setLocalUsers(prevUsers);
      toast.error(e.message || 'No se pudo cambiar el estado del usuario.');
    } finally {
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(userId);
        return next;
      });
    }
  };

  const handleDeleteUser = async (userId, userName) => {
    const result = await Swal.fire({
      icon: 'warning',
      title: 'Eliminar usuario',
      text: `¿Estás seguro de eliminar permanentemente a "${userName}"?`,
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#94a3b8',
      background: '#f8fbff',
      color: '#10243b',
    });
    if (!result.isConfirmed) return;

    try {
      await deleteUser(userId);
      invalidateStateCache();
      if (!isManaged) {
        setLocalUsers((prev) => prev.filter((u) => u.id !== userId));
      }
      window.dispatchEvent(new CustomEvent('usersUpdated'));
      if (isManaged) onRequestRefresh();
      toast.success('Usuario eliminado permanentemente.', { duration: 2000 });
    } catch (e) {
      toast.error(e.message || 'Error al eliminar usuario');
    }
  };

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const renderSortIndicator = (key) => {
    if (sortKey !== key) {
      return <ArrowUpDown size={12} strokeWidth={1.8} style={{ color: '#94a3b8', opacity: 0.65 }} />;
    }
    return (
      <ChevronUp
        size={13}
        strokeWidth={2.3}
        style={{
          color: '#2563eb',
          transform: sortDir === 'desc' ? 'rotate(180deg)' : 'none',
          transition: 'transform 0.15s ease',
        }}
      />
    );
  };

  const roleCounts = useMemo(() => {
    const counts = { all: safeUsers.length };
    for (const u of safeUsers) {
      const r = String(u.role || u.rol || 'vendedor').toLowerCase();
      counts[r] = (counts[r] || 0) + 1;
    }
    return counts;
  }, [safeUsers]);

  const teamMap = useMemo(() => {
    const map = new Map();
    for (const eq of safeEquipos) {
      map.set(Number(eq.id), eq.nombre);
    }
    return map;
  }, [safeEquipos]);

  const filteredUsers = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const list = safeUsers.filter((u) => {
      const uRole = String(u.role || u.rol || 'vendedor').toLowerCase();
      const isAct = u.active !== false && Number(u.activo ?? 1) !== 0;

      if (roleFilter !== 'all' && uRole !== roleFilter) return false;
      if (statusFilter === 'active' && !isAct) return false;
      if (statusFilter === 'inactive' && isAct) return false;

      if (!term) return true;
      const teamName = teamMap.get(Number(u.teamId ?? u.equipo_id)) || 'Sin equipo';
      const roleLabel = ROLE_LABELS[uRole] || uRole;
      return (
        String(u.fullName || u.name || '').toLowerCase().includes(term) ||
        String(u.username || '').toLowerCase().includes(term) ||
        String(u.email || '').toLowerCase().includes(term) ||
        String(u.phone || '').toLowerCase().includes(term) ||
        String(teamName).toLowerCase().includes(term) ||
        String(roleLabel).toLowerCase().includes(term)
      );
    });

    return list.sort((a, b) => {
      let result = 0;
      if (sortKey === 'name') {
        result = String(a.fullName || a.name || '').trim().localeCompare(String(b.fullName || b.name || '').trim(), 'es', { sensitivity: 'base' });
      } else if (sortKey === 'email') {
        result = String(a.email || '').trim().localeCompare(String(b.email || '').trim(), 'es', { sensitivity: 'base' });
      } else if (sortKey === 'phone') {
        result = String(a.phone || '').trim().localeCompare(String(b.phone || '').trim(), 'es', { sensitivity: 'base' });
      } else if (sortKey === 'team') {
        const teamA = teamMap.get(Number(a.teamId ?? a.equipo_id)) || 'Z_Sin equipo';
        const teamB = teamMap.get(Number(b.teamId ?? b.equipo_id)) || 'Z_Sin equipo';
        result = teamA.localeCompare(teamB, 'es', { sensitivity: 'base' });
      } else if (sortKey === 'role') {
        const roleA = ROLE_LABELS[a.role || a.rol] || a.role || '';
        const roleB = ROLE_LABELS[b.role || b.rol] || b.role || '';
        result = roleA.localeCompare(roleB, 'es', { sensitivity: 'base' });
      } else if (sortKey === 'active') {
        const actA = a.active !== false ? 1 : 0;
        const actB = b.active !== false ? 1 : 0;
        result = actB - actA;
      }
      if (result === 0) {
        result = String(a.fullName || a.name || '').trim().localeCompare(String(b.fullName || b.name || '').trim(), 'es', { sensitivity: 'base' });
      }
      return sortDir === 'asc' ? result : -result;
    });
  }, [safeUsers, searchTerm, roleFilter, statusFilter, sortKey, sortDir, teamMap]);

  const openEditUser = (userId) => {
    window.dispatchEvent(new CustomEvent('editUser', { detail: { userId } }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, minHeight: 0 }}>
      {/* ── TOOLBAR UNIFICADA DE FILTROS ── */}
      <div className="ua-toolbar-card">
        <div className="ua-toolbar-row">
          <div className="ua-search-wrap">
            <span className="ua-search-icon">
              <Search size={15} strokeWidth={2} />
            </span>
            <input
              type="text"
              className="ua-search-input"
              placeholder="Buscar por nombre, usuario, correo, equipo o rol..."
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

          <div className="ua-toolbar-right">
            <div className="ua-status-seg" role="group" aria-label="Filtrar por estado">
              {[
                { id: 'all', label: 'Todos' },
                { id: 'active', label: 'Activos' },
                { id: 'inactive', label: 'Inactivos' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  className={`ua-seg-btn ${statusFilter === st.id ? 'is-active' : ''}`}
                  onClick={() => setStatusFilter(st.id)}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <button
              id="btnSettingsAddUser"
              type="button"
              className="ua-cta-btn"
              onClick={() => {
                window.dispatchEvent(new CustomEvent('openAddUser'));
              }}
            >
              <UserPlus size={15} strokeWidth={2} />
              <span>Nuevo Usuario</span>
            </button>
          </div>
        </div>

        <div className="ua-role-chips" role="group" aria-label="Filtrar por rol">
          {ROLE_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`ua-role-chip ${roleFilter === opt.id ? 'is-active' : ''}`}
              onClick={() => setRoleFilter(opt.id)}
            >
              <span>{opt.label}</span>
              <span className="ua-role-chip-count">{roleCounts[opt.id] || 0}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ── TABLA DESKTOP ── */}
      <div className="ua-table-card">
        {loading ? (
          <div className="ua-empty-state">
            <Users size={24} strokeWidth={1.6} color="#94a3b8" />
            <span>Cargando usuarios...</span>
          </div>
        ) : safeUsers.length === 0 ? (
          <div className="ua-empty-state">
            <Users size={24} strokeWidth={1.6} color="#94a3b8" />
            <span>No hay usuarios registrados aún.</span>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="ua-empty-state">
            <Search size={22} strokeWidth={1.6} color="#94a3b8" />
            <span>No se encontraron usuarios con los filtros aplicados.</span>
          </div>
        ) : (
          <div className="ua-table-scroll">
            <table className="ua-table">
              <thead>
                <tr>
                  <th className="is-sortable" onClick={() => handleSort('name')} title="Ordenar por nombre">
                    <span className="ua-th-inner">Usuario {renderSortIndicator('name')}</span>
                  </th>
                  <th className="is-sortable" onClick={() => handleSort('email')} title="Ordenar por correo">
                    <span className="ua-th-inner">Correo {renderSortIndicator('email')}</span>
                  </th>
                  <th className="is-sortable usr-hide-phone" onClick={() => handleSort('phone')} title="Ordenar por teléfono">
                    <span className="ua-th-inner">Teléfono {renderSortIndicator('phone')}</span>
                  </th>
                  <th className="is-sortable" onClick={() => handleSort('team')} title="Ordenar por equipo">
                    <span className="ua-th-inner">Equipo {renderSortIndicator('team')}</span>
                  </th>
                  <th className="is-sortable" onClick={() => handleSort('role')} title="Ordenar por rol">
                    <span className="ua-th-inner">Rol y Permisos {renderSortIndicator('role')}</span>
                  </th>
                  <th className="is-sortable" onClick={() => handleSort('active')} style={{ textAlign: 'center' }} title="Ordenar por estado">
                    <span className="ua-th-inner">Activo {renderSortIndicator('active')}</span>
                  </th>
                  <th style={{ textAlign: 'center' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => {
                  const uRole = String(u.role || u.rol || 'vendedor').toLowerCase();
                  const roleStyle = ROLE_COLORS[uRole] || ROLE_COLORS.vendedor;
                  const teamName = teamMap.get(Number(u.teamId ?? u.equipo_id)) || null;
                  const displayName = u.fullName || u.name || 'Sin nombre';
                  const isAct = u.active !== false && Number(u.activo ?? 1) !== 0;

                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="ua-user-cell">
                          {u.avatarDataUrl ? (
                            <img src={u.avatarDataUrl} alt={displayName} className="ua-avatar" />
                          ) : (
                            <span className="ua-avatar">{getInitials(displayName)}</span>
                          )}
                          <div>
                            <div className="ua-user-name">{displayName}</div>
                            <div className="ua-user-handle">{u.username ? `@${u.username}` : '—'}</div>
                          </div>
                        </div>
                      </td>

                      <td style={{ fontSize: '12.5px', color: '#475569' }}>{u.email || '—'}</td>

                      <td className="usr-hide-phone" style={{ fontSize: '12.5px', color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
                        {u.phone || '—'}
                      </td>

                      <td>
                        {teamName ? (
                          <span className="ua-team-pill">
                            <Layers size={12} strokeWidth={1.8} />
                            <span>{teamName}</span>
                          </span>
                        ) : (
                          <span className="ua-team-pill ua-team-pill--empty">Sin equipo</span>
                        )}
                      </td>

                      <td>
                        <div className="ua-role-stack">
                          <span
                            className="ua-role-badge"
                            style={{
                              background: roleStyle.bg,
                              color: roleStyle.color,
                              border: `1px solid ${roleStyle.border}`,
                            }}
                          >
                            {ROLE_LABELS[uRole] || uRole}
                          </span>
                          {(u.canUseChecklist || u.canAuthorizeDiscount) && (
                            <div className="ua-cap-row">
                              {u.canUseChecklist && (
                                <span className="ua-cap-chip ua-cap-chip--checklist" title="Puede llenar checklists">
                                  <ClipboardCheck size={11} strokeWidth={2.2} />
                                  <span>CheckList</span>
                                </span>
                              )}
                              {u.canAuthorizeDiscount && (
                                <span className="ua-cap-chip ua-cap-chip--discount" title="Puede autorizar descuentos">
                                  <Percent size={11} strokeWidth={2.2} />
                                  <span>Descuentos</span>
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>

                      <td style={{ textAlign: 'center' }}>
                        <label className="ua-switch" title={isAct ? 'Desactivar usuario' : 'Activar usuario'}>
                          <input
                            type="checkbox"
                            checked={isAct}
                            disabled={togglingIds.has(u.id)}
                            onChange={() => toggleActive(u.id)}
                          />
                          <span className="ua-slider" />
                        </label>
                      </td>

                      <td style={{ textAlign: 'center' }}>
                        <div className="ua-actions-row">
                          <button
                            type="button"
                            className="ua-icon-btn ua-icon-btn--edit"
                            onClick={() => openEditUser(u.id)}
                            title="Editar usuario"
                            aria-label={`Editar ${displayName}`}
                          >
                            <Pencil size={14} strokeWidth={1.9} />
                          </button>
                          <button
                            type="button"
                            className="ua-icon-btn ua-icon-btn--delete"
                            onClick={() => handleDeleteUser(u.id, displayName)}
                            title="Eliminar usuario"
                            aria-label={`Eliminar ${displayName}`}
                          >
                            <Trash2 size={14} strokeWidth={1.9} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── TARJETAS BENTO MÓVIL (<= 768px) ── */}
      <div className="ua-mobile-list">
        {loading ? (
          <div className="ua-empty-state">Cargando usuarios...</div>
        ) : filteredUsers.length === 0 ? (
          <div className="ua-empty-state">No se encontraron usuarios.</div>
        ) : (
          filteredUsers.map((u) => {
            const uRole = String(u.role || u.rol || 'vendedor').toLowerCase();
            const roleStyle = ROLE_COLORS[uRole] || ROLE_COLORS.vendedor;
            const teamName = teamMap.get(Number(u.teamId ?? u.equipo_id)) || null;
            const displayName = u.fullName || u.name || 'Sin nombre';
            const isAct = u.active !== false && Number(u.activo ?? 1) !== 0;

            return (
              <div key={u.id} className="ua-mobile-card">
                <div className="ua-mobile-card-top">
                  <div className="ua-user-cell" style={{ minWidth: 0 }}>
                    {u.avatarDataUrl ? (
                      <img src={u.avatarDataUrl} alt={displayName} className="ua-avatar" />
                    ) : (
                      <span className="ua-avatar">{getInitials(displayName)}</span>
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div className="ua-user-name">{displayName}</div>
                      <div className="ua-user-handle">{u.username ? `@${u.username}` : '—'}</div>
                    </div>
                  </div>
                  <label className="ua-switch" title={isAct ? 'Desactivar usuario' : 'Activar usuario'}>
                    <input
                      type="checkbox"
                      checked={isAct}
                      disabled={togglingIds.has(u.id)}
                      onChange={() => toggleActive(u.id)}
                    />
                    <span className="ua-slider" />
                  </label>
                </div>

                <div className="ua-mobile-card-meta">
                  {u.email && (
                    <span className="ua-mobile-meta-line">
                      <Mail size={13} strokeWidth={1.8} color="#64748b" />
                      <span>{u.email}</span>
                    </span>
                  )}
                  {u.phone && (
                    <span className="ua-mobile-meta-line">
                      <Phone size={13} strokeWidth={1.8} color="#64748b" />
                      <span>{u.phone}</span>
                    </span>
                  )}
                </div>

                <div className="ua-mobile-card-footer">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <span
                      className="ua-role-badge"
                      style={{
                        background: roleStyle.bg,
                        color: roleStyle.color,
                        border: `1px solid ${roleStyle.border}`,
                      }}
                    >
                      {ROLE_LABELS[uRole] || uRole}
                    </span>
                    {teamName && (
                      <span className="ua-team-pill">
                        <Layers size={11} strokeWidth={1.8} />
                        <span>{teamName}</span>
                      </span>
                    )}
                  </div>

                  <div className="ua-actions-row">
                    <button
                      type="button"
                      className="ua-icon-btn ua-icon-btn--edit"
                      onClick={() => openEditUser(u.id)}
                      title="Editar usuario"
                    >
                      <Pencil size={14} strokeWidth={1.9} />
                    </button>
                    <button
                      type="button"
                      className="ua-icon-btn ua-icon-btn--delete"
                      onClick={() => handleDeleteUser(u.id, displayName)}
                      title="Eliminar usuario"
                    >
                      <Trash2 size={14} strokeWidth={1.9} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
