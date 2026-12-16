const API_BASE_URL = import.meta.env.VITE_API_URL || window.location.origin;

class ApiClient {
  constructor(baseUrl = API_BASE_URL) {
    this.baseUrl = baseUrl;
    this.token = null;
    this.onUnauthorized = null;
    this.onError = null;
  }

  setToken(token) {
    this.token = token;
  }

  setOnUnauthorized(handler) {
    this.onUnauthorized = handler;
  }

  setOnError(handler) {
    this.onError = handler;
  }

  async request(endpoint, options = {}) {
    const { skipUnauthorizedRedirect = false, timeoutMs = 0, ...fetchOptions } = options;
    const url = `${this.baseUrl}${endpoint}`;
    const headers = {
      ...fetchOptions.headers,
    };

    const isFormData = typeof FormData !== 'undefined' && fetchOptions.body instanceof FormData;
    if (!isFormData && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const activeToken = localStorage.getItem('token') || this.token;
    if (activeToken) {
      headers['Authorization'] = `Bearer ${activeToken}`;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new ApiError(
        'Sin conexión a internet. Verifica tu red Wi-Fi o datos móviles e intenta nuevamente.',
        0,
        'OFFLINE_ERROR'
      );
    }

    let timeoutId = null;
    let controller = null;
    let signal = fetchOptions.signal;
    if (Number(timeoutMs) > 0 && !signal && typeof AbortController !== 'undefined') {
      controller = new AbortController();
      signal = controller.signal;
      timeoutId = setTimeout(() => controller.abort(), Number(timeoutMs));
    }

    try {
      const response = await fetch(url, { ...fetchOptions, headers, ...(signal ? { signal } : {}) });

      if (response.status === 304) {
        return null;
      }

      if (response.status === 401) {
        const errorBody = await response.json().catch(() => ({ message: 'Sesión expirada' }));
        if (errorBody?.code === 'VERSION_MISMATCH' && this.onUnauthorized) {
          this.onUnauthorized(errorBody);
          throw new ApiError(errorBody.message || 'Sesión expirada', 401, 'VERSION_MISMATCH');
        }
        if (skipUnauthorizedRedirect || errorBody?.code === 'INVALID_ADMIN_CODE') {
          throw new ApiError(
            errorBody.message || 'Código o contraseña incorrecta',
            401,
            errorBody?.code || 'AUTH_ERROR'
          );
        }
        const currentToken = localStorage.getItem('token');
        if (this.token && currentToken && this.token !== currentToken) {
          console.warn('[API] Token obsoleto detectado en petición 401. Ignorando redirección.');
        } else {
          if (this.onUnauthorized) this.onUnauthorized();
        }
        const error = errorBody;
        throw new ApiError(error.message || 'Sesión expirada', 401, 'AUTH_ERROR');
      }

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        const err = new ApiError(
          body?.error?.message || body?.message || `Error del servidor`,
          response.status,
          body?.error?.code || 'API_ERROR',
          body?.error?.details || body?.errors || body?.detail
        );
        err.responseBody = body;
        if (this.onError) this.onError(err);
        throw err;
      }

      const data = await response.json();
      if (data && typeof data === 'object' && 'success' in data && !data.success) {
        const err = new ApiError(
          data?.error?.message || 'Error del servidor',
          response.status,
          data?.error?.code || 'API_ERROR'
        );
        if (this.onError) this.onError(err);
        throw err;
      }

      return data;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error?.name === 'AbortError') {
        const err = new ApiError(
          'El servidor tardó demasiado en responder (tiempo de espera agotado).',
          0,
          'TIMEOUT_ERROR'
        );
        console.error(`API Timeout [${endpoint}]:`, err);
        throw err;
      }
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      const err = new ApiError(
        isOffline
          ? 'Sin conexión a internet. Verifica tu red e intenta nuevamente.'
          : (error?.message || 'Error de conexión'),
        0,
        isOffline ? 'OFFLINE_ERROR' : 'NETWORK_ERROR'
      );
      console.error(`API Error [${endpoint}]:`, err);
      throw err;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  get(endpoint, params = {}, extraHeaders = {}) {
    const query = new URLSearchParams(params).toString();
    const url = query ? `${endpoint}?${query}` : endpoint;
    return this.request(url, { method: 'GET', headers: { ...extraHeaders } });
  }

  post(endpoint, data, extraOptions = {}) {
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
    return this.request(endpoint, {
      method: 'POST',
      body: isFormData ? data : JSON.stringify(data),
      ...extraOptions
    });
  }

  postForm(endpoint, formData, extraOptions = {}) {
    return this.request(endpoint, {
      method: 'POST',
      body: formData,
      ...extraOptions
    });
  }

  put(endpoint, data, extraOptions = {}) {
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
    return this.request(endpoint, {
      method: 'PUT',
      body: isFormData ? data : JSON.stringify(data),
      ...extraOptions
    });
  }

  patch(endpoint, data) {
    return this.request(endpoint, { method: 'PATCH', body: JSON.stringify(data) });
  }

  delete(endpoint, data) {
    return this.request(endpoint, {
      method: 'DELETE',
      ...(data ? { body: JSON.stringify(data) } : {})
    });
  }
}

export class ApiError extends Error {
  constructor(message, status, code, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.responseBody = null;
  }
}

export const api = new ApiClient();
export default api;

function ensureApiToken() {
  if (!api.token) {
    const t = localStorage.getItem('token');
    if (t) api.setToken(t);
  }
}

export async function getUsers() {
  ensureApiToken();
  return api.get('/api/users', { _t: Date.now() });
}

export async function getEquipos() {
  ensureApiToken();
  return api.get('/api/equipos', { _t: Date.now() });
}

export async function createEquipo(data) {
  ensureApiToken();
  return api.post('/api/equipos', data);
}

export async function updateEquipo(id, data) {
  ensureApiToken();
  return api.put(`/api/equipos/${id}`, data);
}

export async function deleteEquipo(id) {
  ensureApiToken();
  return api.delete(`/api/equipos/${id}`);
}

export async function updateUserEquipo(userId, equipoId) {
  ensureApiToken();
  return api.put(`/api/users/${userId}/equipo`, { equipo_id: equipoId });
}

export async function updateUser(userId, data) {
  ensureApiToken();
  return api.put(`/api/users/${userId}`, data);
}

export async function createUser(data) {
  ensureApiToken();
  return api.post('/api/users', data);
}

export async function deleteUser(userId) {
  ensureApiToken();
  return api.delete(`/api/users/${userId}`);
}

export async function toggleUserActive(userId) {
  ensureApiToken();
  return api.put(`/api/users/${userId}/toggle-active`);
}

export function withAuthTokenUrl(url) {
  const raw = String(url || '').trim();
  if (!raw || raw.startsWith('data:') || raw.startsWith('blob:') || !raw.startsWith('/api/')) {
    return raw;
  }
  const token = (typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null) || api.token;
  if (!token || raw.includes('token=')) return raw;
  const sep = raw.includes('?') ? '&' : '?';
  return `${raw}${sep}token=${encodeURIComponent(token)}`;
}

