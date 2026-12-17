import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import authService from '../../../services/authService';

const AuthContext = createContext(null);

function mapRole(role) {
  const raw = String(role || '').trim().toLowerCase();
  if (raw === 'admin') return 'Admin';
  if (raw === 'frontoffice' || raw === 'front_office' || raw === 'recepcionista') return 'FrontOffice';
  if (raw === 'vendedor' || raw === 'sales') return 'Vendedor';
  if (raw === 'coordinador') return 'Coordinador';
  if (raw === 'eventos') return 'Eventos';
  return role || '';
}

function normalizeCrmUser(rawUser) {
  if (!rawUser || typeof rawUser !== 'object') return null;

  const nombre = rawUser.nombre || rawUser.fullName || rawUser.name || rawUser.username || rawUser.email || '';
  const rol = mapRole(rawUser.rol || rawUser.role);

  return {
    ...rawUser,
    nombre,
    rol,
    email: rawUser.email || rawUser.correo || '',
  };
}

function getSessionSnapshot() {
  const token = localStorage.getItem('token');
  const currentUser = authService.getCurrentUser();
  const user = token ? normalizeCrmUser(currentUser) : null;

  return {
    token: (currentUser && token) ? token : null,
    user,
  };
}

export function AuthProvider({ children }) {
  const initialSession = useMemo(() => getSessionSnapshot(), []);
  const [user, setUser] = useState(initialSession.user);
  const [token, setToken] = useState(initialSession.token);
  const [loading, setLoading] = useState(false);

  const syncSession = useCallback(() => {
    const next = getSessionSnapshot();
    setToken(prev => (prev === next.token ? prev : next.token));
    setUser(prev => {
      if (prev === next.user) return prev;
      try {
        if (JSON.stringify(prev) === JSON.stringify(next.user)) return prev;
      } catch {
        // fallback to replacing object
      }
      return next.user;
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    syncSession();
    window.addEventListener('storage', syncSession);
    window.addEventListener('focus', syncSession);

    return () => {
      window.removeEventListener('storage', syncSession);
      window.removeEventListener('focus', syncSession);
    };
  }, [syncSession]);

  const activeUserKey = user?.id || user?.email || user?.username || null;

  useEffect(() => {
    if (activeUserKey && token) {
      // Registrar e inicializar Web Push nativo para PWA (deduplicado en webPushService)
      import('../../../services/webPushService.js').then(({ requestNotificationPermissionAndSubscribe }) => {
        requestNotificationPermissionAndSubscribe();
      }).catch(err => {
        console.warn('[WebPush] Error inicializando en AuthContext:', err.message);
      });
    }
  }, [activeUserKey, token]);

  const login = async () => {
    throw new Error('Use el login principal del EMS para acceder a Informes.');
  };

  const register = async () => {
    throw new Error('El registro desde Informes está deshabilitado. Use el acceso de Jardines EMS.');
  };

  const logout = () => {
    authService.clearSession();
    setToken(null);
    setUser(null);
  };

  const authFetch = async (url, options = {}) => {
    const headers = { ...options.headers };
    const sessionToken = localStorage.getItem('token');

    if (sessionToken) {
      headers.Authorization = `Bearer ${sessionToken}`;
    }

    if (!headers['Content-Type'] && !(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(url, { ...options, headers });
    if (res.status === 401 && typeof window !== 'undefined' && window.location.pathname !== '/login') {
      try {
        const clone = res.clone();
        const errBody = await clone.json().catch(() => ({}));
        if (errBody?.code === 'VERSION_MISMATCH') {
          const { forcePurgeAndLogout } = await import('../../../services/versionService.js');
          await forcePurgeAndLogout(errBody.version || '');
          return res;
        }
      } catch (_) {}
      authService.clearSession();
      window.location.replace('/login');
    }
    return res;
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout, register, authFetch, syncSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
