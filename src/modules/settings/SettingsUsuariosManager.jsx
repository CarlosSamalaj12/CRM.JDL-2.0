import { useState, useEffect, useCallback, useMemo } from 'react';
import { ArrowLeft, Users, UserCheck, Shield, Layers } from 'lucide-react';
import { getUsers, getEquipos } from '../../services/api.js';
import socketService from '../../services/socketService.js';
import { useDataSync } from '../../hooks/useDataSync.js';
import SettingsUsers from './SettingsUsers';
import SettingsEquipos from './SettingsEquipos';
import UserModal from './UserModal';

export default function SettingsUsuariosManager({ inline, onBack, initialTab = 'usuarios' }) {
  const [activeTab, setActiveTab] = useState(initialTab || 'usuarios'); // 'usuarios' | 'equipos'
  const [users, setUsers] = useState([]);
  const [equipos, setEquipos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isLiveConnected, setIsLiveConnected] = useState(() => Boolean(socketService.getConnectionStatus?.()));

  const fetchSummary = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const [usersData, teamsData] = await Promise.all([
        getUsers().catch(() => null),
        getEquipos().catch(() => null),
      ]);
      if (Array.isArray(usersData)) setUsers(usersData);
      if (Array.isArray(teamsData)) setEquipos(teamsData);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSummary({ silent: false });
  }, [fetchSummary]);

  useEffect(() => {
    socketService.connect();
    setIsLiveConnected(Boolean(socketService.getConnectionStatus?.()));
    const unsubConnect = socketService.on('connect', () => setIsLiveConnected(true));
    const unsubDisconnect = socketService.on('disconnect', () => setIsLiveConnected(false));

    const handleUsersUpdated = () => fetchSummary({ silent: true });
    window.addEventListener('usersUpdated', handleUsersUpdated);

    return () => {
      unsubConnect();
      unsubDisconnect();
      window.removeEventListener('usersUpdated', handleUsersUpdated);
    };
  }, [fetchSummary]);

  useDataSync('usuario', () => fetchSummary({ silent: true }));
  useDataSync('equipo_trabajo', () => fetchSummary({ silent: true }));

  const kpis = useMemo(() => {
    const safeUsers = Array.isArray(users) ? users : [];
    const safeTeams = Array.isArray(equipos) ? equipos : [];
    const totalUsers = safeUsers.length;
    const activeUsers = safeUsers.filter((u) => u.active !== false && Number(u.activo ?? 1) !== 0).length;
    const activePct = totalUsers > 0 ? Math.round((activeUsers / totalUsers) * 100) : 0;
    const adminAndSales = safeUsers.filter((u) => {
      const r = String(u.role || u.rol || '').toLowerCase();
      return r === 'admin' || r === 'vendedor';
    }).length;
    return {
      totalUsers,
      activeUsers,
      activePct,
      adminAndSales,
      totalTeams: safeTeams.length,
    };
  }, [users, equipos]);

  return (
    <div className="ua-shell">
      {/* ── CABECERA EJECUTIVA STITCH MCP ── */}
      <div className="ua-header">
        <div className="ua-header-top">
          <div className="ua-header-left">
            {onBack && (
              <button
                type="button"
                className="ua-back-btn"
                onClick={onBack}
              >
                <ArrowLeft size={14} strokeWidth={2.2} />
                <span>Volver a Ajustes</span>
              </button>
            )}
            <h2 className="ua-title">Gestión de Accesos, Usuarios y Equipos</h2>
            <span className={`ua-live-pill ${isLiveConnected ? '' : 'is-offline'}`}>
              <span className="ua-live-dot" />
              <span>{isLiveConnected ? 'Sincronizado en vivo' : 'Reconectando...'}</span>
            </span>
          </div>

          <div className="ua-tab-switcher" role="tablist" aria-label="Secciones de accesos">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'usuarios'}
              className={`ua-tab-btn ${activeTab === 'usuarios' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('usuarios')}
            >
              <Users size={15} strokeWidth={1.9} />
              <span>Usuarios</span>
              <span className="ua-tab-count">{kpis.totalUsers}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'equipos'}
              className={`ua-tab-btn ${activeTab === 'equipos' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('equipos')}
            >
              <Layers size={15} strokeWidth={1.9} />
              <span>Equipos</span>
              <span className="ua-tab-count">{kpis.totalTeams}</span>
            </button>
          </div>
        </div>

        <p className="ua-subtitle">
          {activeTab === 'usuarios'
            ? 'Administra las cuentas de usuario, asigna roles operativos, permisos especiales y controla accesos en tiempo real.'
            : 'Organiza al personal en áreas operativas (Bodega, Contabilidad, Ventas, Mantenimiento) para asignación de tareas.'}
        </p>
      </div>

      {/* ── FILA DE 4 KPIs EJECUTIVOS ── */}
      <div className="ua-kpi-grid">
        <div className="ua-kpi-card">
          <div className="ua-kpi-icon ua-kpi-icon--blue">
            <Users size={18} strokeWidth={1.8} />
          </div>
          <div className="ua-kpi-body">
            <span className="ua-kpi-label">Total Usuarios</span>
            <div className="ua-kpi-value-row">
              <span className="ua-kpi-value">{loading && kpis.totalUsers === 0 ? '—' : kpis.totalUsers}</span>
            </div>
          </div>
        </div>

        <div className="ua-kpi-card">
          <div className="ua-kpi-icon ua-kpi-icon--emerald">
            <UserCheck size={18} strokeWidth={1.8} />
          </div>
          <div className="ua-kpi-body">
            <span className="ua-kpi-label">Usuarios Activos</span>
            <div className="ua-kpi-value-row">
              <span className="ua-kpi-value">{loading && kpis.totalUsers === 0 ? '—' : kpis.activeUsers}</span>
              {kpis.totalUsers > 0 && <span className="ua-kpi-sub">{kpis.activePct}%</span>}
            </div>
          </div>
        </div>

        <div className="ua-kpi-card">
          <div className="ua-kpi-icon ua-kpi-icon--indigo">
            <Shield size={18} strokeWidth={1.8} />
          </div>
          <div className="ua-kpi-body">
            <span className="ua-kpi-label">Admin y Ventas</span>
            <div className="ua-kpi-value-row">
              <span className="ua-kpi-value">{loading && kpis.totalUsers === 0 ? '—' : kpis.adminAndSales}</span>
            </div>
          </div>
        </div>

        <div className="ua-kpi-card">
          <div className="ua-kpi-icon ua-kpi-icon--sky">
            <Layers size={18} strokeWidth={1.8} />
          </div>
          <div className="ua-kpi-body">
            <span className="ua-kpi-label">Equipos de Trabajo</span>
            <div className="ua-kpi-value-row">
              <span className="ua-kpi-value">{loading && kpis.totalTeams === 0 ? '—' : kpis.totalTeams}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── CONTENIDO DE PESTAÑA ACTIVA ── */}
      <div className="ua-content-area">
        {activeTab === 'usuarios' ? (
          <SettingsUsers
            externalUsers={users}
            externalEquipos={equipos}
            externalLoading={loading}
            onRequestRefresh={() => fetchSummary({ silent: true })}
          />
        ) : (
          <SettingsEquipos
            externalEquipos={equipos}
            externalLoading={loading}
            onRequestRefresh={() => fetchSummary({ silent: true })}
          />
        )}
      </div>

      <UserModal />
    </div>
  );
}
