import api from '../../../services/api';

export const apiUrl = api.baseUrl || (import.meta.env.VITE_API_URL || window.location.origin);

const nativeFetch = (typeof window !== 'undefined' ? window.fetch : globalThis.fetch)?.bind(
  typeof window !== 'undefined' ? window : globalThis
);

export const TAREAS_TIMEOUT = 15000;

export function authHeaders() {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/**
 * Wrapper fetch para el módulo de Informes que adjunta el token Bearer
 * y delega respuestas 401 al handler centralizado de sesión en src/services/api.js.
 */
export async function authFetch(url, options = {}) {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;
  const headers = {
    ...(options && options.headers ? options.headers : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const response = await (nativeFetch || globalThis.fetch)(url, { ...options, headers });

  if (response.status === 401 && api.onUnauthorized) {
    try {
      const cloned = response.clone();
      const body = await cloned.json().catch(() => null);
      if (body?.code === 'VERSION_MISMATCH') {
        api.onUnauthorized(body);
      } else {
        api.onUnauthorized();
      }
    } catch {
      api.onUnauthorized();
    }
  }

  return response;
}

export async function fetchWithTimeout(url, options = {}, timeout = TAREAS_TIMEOUT) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);
  try {
    return await authFetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}
