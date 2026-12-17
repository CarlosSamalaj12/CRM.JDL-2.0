import { useEffect, useState, useRef, createContext, useContext, useMemo } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import ErrorBoundary from '../../../components/ErrorBoundary';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import NotificationBell from './NotificationBell.jsx';
import SearchBar from './SearchBar.jsx';
import PwaInstallBanner from './PwaInstallBanner.jsx';
import { useVersionCheck } from '../../../hooks/useVersionCheck';
import {
  IconArrowLeft,
  IconGrid,
  IconHome,
  IconMoon,
  IconPackage,
  IconSettings,
  IconSun,
} from './Icons.jsx';
import '../styles.css';
import './ReportsLayout.css';

// Context para pasar acciones del informe al header
export const InformeActionsContext = createContext(null);

export default function ReportsLayout() {
  const { user, logout } = useAuth();
  const { pushSupported, pushSubscribed, enablePushNotifications } = useSocket();
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('theme') === 'dark');
  const navigate = useNavigate();
  const location = useLocation();
  const isInformeView = /^\/informe\/[^/]+$/.test(location.pathname);
  const isPosView = location.pathname.startsWith('/informe/pos') || location.pathname.startsWith('/informe/create');
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  // Sistema de control de versiones: polling cada 3h
  const { updateState, serverVersion, currentVersion, reload } = useVersionCheck({
    intervalMs: 3 * 60 * 60 * 1000,
  });

  const [informeActions, setInformeActions] = useState(null);
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 768 : false));

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const updateMobile = (e) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', updateMobile);
      return () => mq.removeEventListener('change', updateMobile);
    } else {
      mq.addListener(updateMobile);
      return () => mq.removeListener(updateMobile);
    }
  }, []);

  // Safety net: restaurar scroll y limpiar clases huérfanas de modales/Swal en cambios de ruta y desmontaje
  useEffect(() => {
    const SWAL_LOCK_CLASSES = [
      'swal2-shown',
      'swal2-height-auto',
      'swal2-iosfix',
      'swal2-no-backdrop',
      'swal2-toast-shown',
    ];

    const releaseOrphanedScrollLocks = ({ closeActiveSwal = false } = {}) => {
      if (closeActiveSwal) {
        try {
          if (Swal.isVisible()) {
            Swal.close();
          }
        } catch {
          // ignore
        }
      }

      const hasSwalContainer = Boolean(document.querySelector('.swal2-container'));
      if (closeActiveSwal || !hasSwalContainer) {
        SWAL_LOCK_CLASSES.forEach((cls) => {
          document.body.classList.remove(cls);
          document.documentElement.classList.remove(cls);
        });
        document.body.style.paddingRight = '';
        document.body.style.top = '';
      }

      const quoteBackdrop = document.getElementById('quoteBackdrop');
      const hasOpenQuote = Boolean(quoteBackdrop && !quoteBackdrop.hasAttribute('hidden'));
      if (!hasOpenQuote) {
        document.body.classList.remove('quoteModeOpen');
      }

      const hasBlockingModal = Boolean(
        document.getElementById('eventChecklistBackdrop') ||
        document.querySelector('[data-scroll-lock-modal="true"]') ||
        (!closeActiveSwal && hasSwalContainer)
      );

      if (!hasBlockingModal) {
        document.body.style.overflow = '';
        document.documentElement.style.overflow = '';
      }
    };

    releaseOrphanedScrollLocks({ closeActiveSwal: true });

    const handlePageShow = () => releaseOrphanedScrollLocks({ closeActiveSwal: false });
    const handlePopState = () => releaseOrphanedScrollLocks({ closeActiveSwal: true });

    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('popstate', handlePopState);
      releaseOrphanedScrollLocks({ closeActiveSwal: false });
    };
  }, [location.pathname]);

  const canManageCatalog = user && ['Admin', 'FrontOffice', 'Vendedor'].includes(user.rol);
  const isAdmin = user?.rol === 'Admin';
  const isCrmUser = user && ['Admin', 'FrontOffice', 'Vendedor'].includes(user.rol);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    localStorage.setItem('theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    document.body.classList.add('informes-theme');
    document.documentElement.classList.add('informes-theme-root');

    return () => {
      document.body.classList.remove('informes-theme');
      document.documentElement.classList.remove('informes-theme-root');
    };
  }, []);

  useEffect(() => {
    if (!isInformeView && location.pathname !== '/login') {
      try {
        sessionStorage.setItem('informes_last_parent_route', location.pathname + location.search);
      } catch {}
    }
  }, [location.pathname, location.search, isInformeView]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleExitReports = () => {
    navigate('/calendar');
  };

  const handleVolver = (e) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/kanban');
    }
  };

  return (
    <InformeActionsContext.Provider value={useMemo(() => ({ setInformeActions }), [])}>
    <div className={`reports-root app-shell informes-shell${isInformeView ? ' is-informe-view' : ''}${isPosView ? ' is-pos-view' : ''}`}>
      {/* Botón de Hamburguesa Flotante (oculto en constructor POS para no tapar botón Guardar) */}
      {!isPosView && (
        <button
          className="mobile-hamburger-btn fab-visible"
          onClick={() => setIsMobileOpen(true)}
          aria-label="Abrir menú"
        >
          <span className="material-symbols-outlined">menu</span>
        </button>
      )}

      {/* Cajón de Navegación (Drawer) en Móvil */}
      {isMobileOpen && (
        <div className="mobile-drawer-backdrop" onClick={() => setIsMobileOpen(false)}>
          <div className="mobile-drawer-content" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-drawer-header">
              <div className="drawer-logo-wrap">
                <div className="drawer-logo-badge">
                  <img src="/Oficial_JDL_blanco.png" alt="Logo" className="drawer-logo-img" />
                </div>
                <span className="drawer-logo-text">Sistema Informes</span>
              </div>
            </div>

            <nav className="mobile-drawer-nav">
              {isCrmUser && (
                <>
                  <button 
                    className={`drawer-nav-item ${location.pathname === '/customers' ? 'isActive' : ''}`} 
                    onClick={() => { setIsMobileOpen(false); navigate('/customers'); }}
                  >
                    <span className="material-symbols-outlined">group</span>
                    <span>Clientes potenciales</span>
                  </button>
                  <button 
                    className={`drawer-nav-item ${location.pathname === '/calendar' ? 'isActive' : ''}`} 
                    onClick={() => { setIsMobileOpen(false); navigate('/calendar'); }}
                  >
                    <span className="material-symbols-outlined">calendar_month</span>
                    <span>Calendario</span>
                  </button>
                  <button 
                    className={`drawer-nav-item ${location.pathname === '/search' ? 'isActive' : ''}`} 
                    onClick={() => { setIsMobileOpen(false); navigate('/search'); }}
                  >
                    <span className="material-symbols-outlined">search</span>
                    <span>Buscar evento</span>
                  </button>
                  <button 
                    className={`drawer-nav-item ${location.pathname === '/reports' ? 'isActive' : ''}`} 
                    onClick={() => { setIsMobileOpen(false); navigate('/reports'); }}
                  >
                    <span className="material-symbols-outlined">analytics</span>
                    <span>Reportes</span>
                  </button>
                  
                  <div style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', margin: '8px 0' }} />
                </>
              )}
              
              <button 
                className={`drawer-nav-item ${location.pathname === '/informes' ? 'isActive' : ''}`} 
                onClick={() => { setIsMobileOpen(false); navigate('/informes'); }}
              >
                <span className="material-symbols-outlined">dashboard</span>
                <span>Dashboard</span>
              </button>
              <button 
                className={`drawer-nav-item ${location.pathname === '/kanban' ? 'isActive' : ''}`} 
                onClick={() => { setIsMobileOpen(false); navigate('/kanban'); }}
              >
                <span className="material-symbols-outlined">grid_view</span>
                <span>Ocupación</span>
              </button>
              
              {canManageCatalog && (
                <>
                  <button 
                    className={`drawer-nav-item ${location.pathname === '/catalog' ? 'isActive' : ''}`} 
                    onClick={() => { setIsMobileOpen(false); navigate('/catalog'); }}
                  >
                    <span className="material-symbols-outlined">restaurant_menu</span>
                    <span>Catálogo Platillos</span>
                  </button>
                  <button 
                    className={`drawer-nav-item ${location.pathname === '/config' ? 'isActive' : ''}`} 
                    onClick={() => { setIsMobileOpen(false); navigate('/config'); }}
                  >
                    <span className="material-symbols-outlined">settings</span>
                    <span>Config</span>
                  </button>
                </>
              )}
              
              {isCrmUser && (
                <>
                  <div style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', margin: '8px 0' }} />
                  <button 
                    className={`drawer-nav-item ${location.pathname === '/settings' ? 'isActive' : ''}`} 
                    onClick={() => { setIsMobileOpen(false); navigate('/settings'); }}
                  >
                    <span className="material-symbols-outlined">settings_applications</span>
                    <span>Configuraciones EMS</span>
                  </button>
                </>
              )}
            </nav>

            <div className="mobile-drawer-profile">
              <div className="profile-info">
                <div className="profile-avatar" style={{
                  width: '36px', height: '36px', borderRadius: '50%',
                  overflow: 'hidden', border: '1px solid #14b8a6', flexShrink: 0
                }}>
                  <img src={user?.avatarDataUrl || 'https://ui-avatars.com/api/?name=' + encodeURIComponent(user?.nombre || 'User') + '&background=cbd5e1&color=64748b'} alt="Avatar" style={{ width: '100%', height: '100%' }} />
                </div>
                <div className="profile-text">
                  <span className="profile-name">{user?.nombre || user?.email}</span>
                  <span className="profile-role">
                    {user?.rol === 'Admin' ? 'Administrador' : user?.rol === 'FrontOffice' ? 'Recepcionista' : user?.rol === 'Coordinador' ? 'Coordinador' : user?.rol === 'Eventos' ? 'Eventos' : 'Vendedor'}
                  </span>
                </div>
              </div>
            </div>

            {isSupportOpen && (
              <div className="qp-support-modal-backdrop" onClick={() => setIsSupportOpen(false)}>
                <div className="qp-support-modal" onClick={e => e.stopPropagation()}>
                  <div className="qp-support-modal-header">
                    <span className="material-symbols-outlined">support_agent</span>
                    <span>Soporte Técnico</span>
                    <button className="qp-support-modal-close" onClick={() => setIsSupportOpen(false)}>
                      <span className="material-symbols-outlined">close</span>
                    </button>
                  </div>
                  <div className="qp-support-modal-body">
                    <div className="qp-support-contact">
                      <img src="https://ui-avatars.com/api/?name=Sistemas+Hoteles&background=14b8a6&color=fff&size=40" alt="SH" className="qp-support-avatar" />
                      <div className="qp-support-info">
                        <span className="qp-support-name">Sistemas Hoteles</span>
                        <a href="mailto:sistemashotel@jardinesdellago.com" className="qp-support-email">
                          <span className="material-symbols-outlined">mail</span>
                          sistemashotel@jardinesdellago.com
                        </a>
                        <a href="tel:+50255178100" className="qp-support-phone">
                          <span className="material-symbols-outlined">call</span>
                          +502 5517 8100
                        </a>
                      </div>
                    </div>
                    <div className="qp-support-divider" />
                    <div className="qp-support-contact">
                      <img src="https://ui-avatars.com/api/?name=Sistemas+JDL&background=14b8a6&color=fff&size=40" alt="SJ" className="qp-support-avatar" />
                      <div className="qp-support-info">
                        <span className="qp-support-name">Sistemas JDL</span>
                        <a href="mailto:sistema@jardinesdellago.com" className="qp-support-email">
                          <span className="material-symbols-outlined">mail</span>
                          sistema@jardinesdellago.com
                        </a>
                        <a href="tel:+50254140195" className="qp-support-phone">
                          <span className="material-symbols-outlined">call</span>
                          +502 54140195
                        </a>
                      </div>
                    </div>
                    <div className="qp-support-hours">
                      <span className="material-symbols-outlined">schedule</span>
                      Lun-Sáb 8:00-18:00
                    </div>
                  </div>
                </div>
              </div>
            )}
            <div className="mobile-drawer-footer">
              <button className="drawer-footer-btn" onClick={() => setIsSupportOpen(true)}>
                <span className="material-symbols-outlined">support_agent</span>
                <span>Soporte</span>
              </button>
              <button className="drawer-footer-btn danger" onClick={handleLogout}>
                <span className="material-symbols-outlined">logout</span>
                <span>Cerrar sesión</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <header className="app-header">
        <div className="header-top-row">
        <div className="header-left">
          <div className="brand-icon">
            <img src="/logo.png" alt="JDL" style={{ width: '100%', height: '100%', objectFit: 'contain', padding: '5px' }} />
          </div>
          <div>
            <p className="brand">Sistema de Informes</p>
            <p className="brand-sub">Gestión de Eventos</p>
          </div>
        </div>
        <nav className="app-nav" aria-label="Navegación principal">
          {isMobile ? (
            <button
              type="button"
              onClick={handleVolver}
              className="nav-link nav-btn-back"
              title="Volver"
              aria-label="Volver"
            >
              <IconArrowLeft size={16} /> <span className="nav-text">Volver</span>
            </button>
          ) : (
            <>
              <NavLink
                to="/informes"
                end
                className={({ isActive }) => (isActive ? 'nav-link nav-link-dashboard active' : 'nav-link nav-link-dashboard')}
                title="Dashboard"
                aria-label="Dashboard"
              >
                <IconHome size={16} /> <span className="nav-text">Dashboard</span>
              </NavLink>
              <NavLink
                to="/kanban"
                className={({ isActive }) => (isActive ? 'nav-link nav-link-kanban active' : 'nav-link nav-link-kanban')}
                title="Ocupación"
                aria-label="Ocupación"
              >
                <IconGrid size={16} /> <span className="nav-text">Ocupación</span>
              </NavLink>
            </>
          )}
          {canManageCatalog && (
            <>
              <NavLink
                to="/catalog"
                className={({ isActive }) => (isActive ? 'nav-link nav-link-catalog active' : 'nav-link nav-link-catalog')}
                title="Catálogo"
                aria-label="Catálogo"
              >
                <IconPackage size={16} /> <span className="nav-text">Catálogo</span>
              </NavLink>

              <NavLink
                to="/config"
                className={({ isActive }) => (isActive ? 'nav-link nav-link-config active' : 'nav-link nav-link-config')}
                title="Configuración"
                aria-label="Configuración"
              >
                <IconSettings size={16} /> <span className="nav-text">Config</span>
              </NavLink>
            </>
          )}
        </nav>
        <div className="header-controls">
          <div className="header-search-container">
            <SearchBar />
          </div>
          <div className="header-actions-container">
            <span className="header-username" title={user?.nombre || user?.email || ''}>
              {user?.nombre || user?.email}
            </span>
            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              className="btn-ghost btn-sm"
              data-tooltip-bottom={darkMode ? 'Modo claro' : 'Modo oscuro'}
              style={{ fontSize: '0.85rem' }}
            >
              {darkMode ? <IconSun size={16} /> : <IconMoon size={16} />}
            </button>
            <NotificationBell />
            <PwaInstallBanner
              onEnableNotifications={enablePushNotifications}
              isPushSubscribed={pushSubscribed}
              isPushSupported={pushSupported}
            />
            {isCrmUser && (
              <button
                type="button"
                onClick={handleExitReports}
                className="btn-exit"
                data-tooltip-bottom="Volver al EMS"
              >
                <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" width="16" height="16" className="crm-icon-x">
                  <path d="M4 4l10 10M14 4l-10 10" />
                </svg>
              </button>
            )}
          </div>
        </div>
        </div>
        {/* Segunda línea del header: acciones del informe */}
        {informeActions && (
          <div className="informe-actions-bar">
            {informeActions}
          </div>
        )}
      </header>

      <main>
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </main>


      {/* Footer con versión (esquina inferior derecha) */}

    </div>
    </InformeActionsContext.Provider>
  );
}
