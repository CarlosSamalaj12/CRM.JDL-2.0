import { BrowserRouter as Router } from 'react-router-dom';
import React from 'react';
import authService from './services/authService';
import socketService from './services/socketService';
import { getMaintenanceStatusApi, disableMaintenanceApi } from './services/maintenanceService';

import ErrorBoundary from './components/ErrorBoundary';
import MaintenancePage from './components/MaintenancePage';
import MaintenanceCountdownBanner from './components/MaintenanceCountdownBanner';
import UpdateBanner from './components/UpdateBanner';
import GlobalSocketHandler from './components/GlobalSocketHandler';
import AppRoutes from './routes/AppRoutes';

import { AuthProvider } from './modules/informes/context/AuthContext';
import { ToastProvider } from './modules/informes/context/ToastContext';
import { SocketProvider } from './modules/informes/context/SocketContext';
import { CURRENT_VERSION, forcePurgeAndLogout, compareVersions } from './services/versionService';

function App() {
  const [maintenance, setMaintenance] = React.useState(false);
  const [maintenanceStartsAt, setMaintenanceStartsAt] = React.useState(null);
  const [gracePeriodExpired, setGracePeriodExpired] = React.useState(false);
  const [bypassActive, setBypassActive] = React.useState(() => {
    return typeof window !== 'undefined' && sessionStorage.getItem('crm_maintenance_bypass') === 'true';
  });

  const checkMaintenance = React.useCallback(() => {
    getMaintenanceStatusApi()
      .then((data) => {
        const isMaint = data?.maintenanceMode === true;
        setMaintenance(isMaint);
        setMaintenanceStartsAt(data?.startsAt ? Number(data.startsAt) : null);
        if (!isMaint) setGracePeriodExpired(false);
      })
      .catch(() => setMaintenance(false));
  }, []);

  React.useEffect(() => {
    const handleMaintenanceEvent = (e) => {
      if (e?.detail?.maintenanceMode !== undefined) {
        const isMaint = Boolean(e.detail.maintenanceMode);
        setMaintenance(isMaint);
        setMaintenanceStartsAt(e.detail.startsAt ? Number(e.detail.startsAt) : null);
        if (!isMaint) setGracePeriodExpired(false);
      } else {
        checkMaintenance();
      }
    };
    window.addEventListener('maintenanceStatusChanged', handleMaintenanceEvent);
    return () => window.removeEventListener('maintenanceStatusChanged', handleMaintenanceEvent);
  }, [checkMaintenance]);

  // Control de versiones en arranque en frío (solo producción):
  // Sincroniza la versión local instalada con la del bundle activo
  React.useEffect(() => {
    if (CURRENT_VERSION !== '0.0.0-dev' && !CURRENT_VERSION.startsWith('0.0.0-')) {
      const savedVersion = localStorage.getItem('crm_installed_version');
      if (!savedVersion || savedVersion !== CURRENT_VERSION) {
        localStorage.setItem('crm_installed_version', CURRENT_VERSION);
      }
    }
  }, []);

  React.useEffect(() => {
    // Inicializar conexión de sockets globalmente para que todas las rutas (incluyendo Kanban e Informes)
    // reciban eventos en tiempo real inmediatamente
    socketService.connect();

    checkMaintenance();
    window.addEventListener('focus', checkMaintenance);

    // Sondeo de respaldo cada 6s para asegurar sincronización en todas las ventanas y pestañas
    const maintInterval = setInterval(checkMaintenance, 6000);

    // Sincronización instantánea inter-pestañas mediante evento storage (0ms entre pestañas)
    const handleStorage = (e) => {
      if (e.key === 'crm_maintenance_sync' && e.newValue) {
        try {
          const sync = JSON.parse(e.newValue);
          const isMaint = Boolean(sync.maintenanceMode);
          setMaintenance(isMaint);
          setMaintenanceStartsAt(sync.startsAt ? Number(sync.startsAt) : null);
          if (!isMaint) setGracePeriodExpired(false);
        } catch (_) {}
      }
    };
    window.addEventListener('storage', handleStorage);

    // Precargar módulos principales en segundo plano para navegación instantánea (0ms)
    const preloadTimer = setTimeout(() => {
      import('./modules/calendar/Calendar');
      import('./modules/customers/CustomersModule');
      import('./modules/reports/ReportsModule');
      import('./modules/search/SearchModule');
      import('./modules/settings/SettingsMain');
      import('./modules/posiblesVentas/PosiblesVentasModule');
      import('./modules/habitaciones/HabitacionesModule');
    }, 300);

    return () => {
      window.removeEventListener('focus', checkMaintenance);
      window.removeEventListener('storage', handleStorage);
      clearInterval(maintInterval);
      clearTimeout(preloadTimer);
    };
  }, [checkMaintenance]);

  React.useEffect(() => {
    const handleSWMessage = (event) => {
      if (event.data && event.data.type === 'NAVIGATE_TO' && event.data.url) {
        console.log('[SW Message] Redirigiendo vía mensaje:', event.data.url);
        window.location.href = event.data.url;
      }
    };
    
    // Escuchar a través del canal de Service Worker
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSWMessage);

      const syncActiveUser = () => {
        const user = authService.getCurrentUser();
        if (user && navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({
            type: 'SET_ACTIVE_USER',
            userId: user.id
          });
        }
      };

      // Sincronizar usuario activo ahora
      syncActiveUser();
      // Sincronizar si cambia el controlador del Service Worker
      navigator.serviceWorker.addEventListener('controllerchange', syncActiveUser);
    }
    // Escuchar a través del objeto window global de forma cruzada
    window.addEventListener('message', handleSWMessage);
    
    return () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSWMessage);
      }
      window.removeEventListener('message', handleSWMessage);
    };
  }, []);

  const currentUser = authService.getCurrentUser();
  const isAdmin = currentUser && ['admin', 'administrador', 'superadmin'].includes(String(currentUser.rol || currentUser.role || '').trim().toLowerCase());

  const now = Date.now();
  const isGracePeriod = maintenance && maintenanceStartsAt && (maintenanceStartsAt > now) && !gracePeriodExpired;
  const isBlocked = maintenance && !isAdmin && !bypassActive && !isGracePeriod;

  return (
    <Router>
      <UpdateBanner />
      {isGracePeriod && (
        <MaintenanceCountdownBanner
          startsAt={maintenanceStartsAt}
          onCountdownEnd={() => setGracePeriodExpired(true)}
          onImmediateLock={!isAdmin ? () => setGracePeriodExpired(true) : undefined}
        />
      )}
      <ErrorBoundary>
      <AuthProvider>
        <ToastProvider>
          <GlobalSocketHandler />
          <SocketProvider>
            {isBlocked ? (
              <MaintenancePage onBypassSuccess={() => {
                setBypassActive(true);
                setMaintenance(false);
                setGracePeriodExpired(false);
              }} />
            ) : (
              <>
                {maintenance && (isAdmin || bypassActive) && (
                  <div style={{
                    background: '#dc2626',
                    color: '#ffffff',
                    padding: '8px 16px',
                    fontSize: '12px',
                    fontWeight: 700,
                    textAlign: 'center',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '12px',
                    position: 'sticky',
                    top: 0,
                    zIndex: 999999
                  }}>
                    <span>⚠️ MODO MANTENIMIENTO ACTIVO — El acceso general de usuarios está restringido.</span>
                    <button
                      onClick={async () => {
                        try {
                          const savedCode = sessionStorage.getItem('crm_maintenance_code') || '';
                          await disableMaintenanceApi(savedCode);
                          sessionStorage.removeItem('crm_maintenance_code');
                          setMaintenance(false);
                          window.location.reload();
                        } catch (err) {
                          console.error(err);
                        }
                      }}
                      style={{
                        background: '#ffffff',
                        color: '#dc2626',
                        border: 'none',
                        borderRadius: '6px',
                        padding: '3px 10px',
                        fontSize: '11px',
                        fontWeight: 800,
                        cursor: 'pointer'
                      }}
                    >
                      Desactivar para todos
                    </button>
                  </div>
                )}
                <AppRoutes />
              </>
            )}
          </SocketProvider>
        </ToastProvider>
      </AuthProvider>
      </ErrorBoundary>
    </Router>
  );
}

export default App;
