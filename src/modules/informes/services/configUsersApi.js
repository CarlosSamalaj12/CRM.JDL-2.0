import { apiUrl, authFetch, fetchWithTimeout, authHeaders } from './informesHttp';

let usuariosCache = null;
let usuariosCachePromise = null;

export async function getUsuariosCached() {
  if (usuariosCache) return usuariosCache;
  if (usuariosCachePromise) return usuariosCachePromise;
  usuariosCachePromise = getUsuarios().then(data => {
    usuariosCache = data;
    usuariosCachePromise = null;
    return data;
  }).catch(err => {
    usuariosCachePromise = null;
    throw err;
  });
  return usuariosCachePromise;
}

export async function getUsuarios() {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/usuarios`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al cargar usuarios');
  return response.json();
}

export async function getEquipos() {
  const response = await authFetch(`${apiUrl}/api/config/equipos`, { headers: authHeaders() });
  if (!response.ok) throw new Error('Error al cargar equipos');
  return response.json();
}

export async function getEquiposTrabajo() {
  const response = await fetchWithTimeout(`${apiUrl}/api/equipos`, { headers: authHeaders() });
  if (!response.ok) throw new Error('Error al cargar equipos de trabajo');
  return response.json();
}

export async function createEquipo(nombre) {
  const response = await authFetch(`${apiUrl}/api/config/equipos`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ nombre }),
  });
  if (!response.ok) throw new Error('Error al crear equipo');
  return response.json();
}

export async function updateEquipo(id, data) {
  const response = await authFetch(`${apiUrl}/api/config/equipos/${id}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al actualizar equipo');
  return response.json();
}

export async function deleteEquipo(id) {
  const response = await authFetch(`${apiUrl}/api/config/equipos/${id}`, {
    method: 'DELETE', headers: authHeaders(),
  });
  if (!response.ok) throw new Error('Error al eliminar equipo');
  return response.json();
}

export async function getSillas() {
  const response = await authFetch(`${apiUrl}/api/config/sillas`, { headers: authHeaders() });
  if (!response.ok) throw new Error('Error al cargar sillas');
  return response.json();
}

export async function createSilla(nombre) {
  const response = await authFetch(`${apiUrl}/api/config/sillas`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ nombre }),
  });
  if (!response.ok) throw new Error('Error al crear tipo de silla');
  return response.json();
}

export async function updateSilla(id, data) {
  const response = await authFetch(`${apiUrl}/api/config/sillas/${id}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al actualizar silla');
  return response.json();
}

export async function deleteSilla(id) {
  const response = await authFetch(`${apiUrl}/api/config/sillas/${id}`, {
    method: 'DELETE', headers: authHeaders(),
  });
  if (!response.ok) throw new Error('Error al eliminar silla');
  return response.json();
}

export async function getMesas() {
  const response = await authFetch(`${apiUrl}/api/config/mesas`, { headers: authHeaders() });
  if (!response.ok) throw new Error('Error al cargar mesas');
  return response.json();
}

export async function createMesa(nombre) {
  const response = await authFetch(`${apiUrl}/api/config/mesas`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ nombre }),
  });
  if (!response.ok) throw new Error('Error al crear tipo de mesa');
  return response.json();
}

export async function updateMesa(id, data) {
  const response = await authFetch(`${apiUrl}/api/config/mesas/${id}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al actualizar mesa');
  return response.json();
}

export async function deleteMesa(id) {
  const response = await authFetch(`${apiUrl}/api/config/mesas/${id}`, {
    method: 'DELETE', headers: authHeaders(),
  });
  if (!response.ok) throw new Error('Error al eliminar mesa');
  return response.json();
}

export async function getFormasPago() {
  const response = await authFetch(`${apiUrl}/api/config/formas-pago`, { headers: authHeaders() });
  if (!response.ok) throw new Error('Error al cargar formas de pago');
  return response.json();
}

export async function createFormaPago(nombre) {
  const response = await authFetch(`${apiUrl}/api/config/formas-pago`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ nombre }),
  });
  if (!response.ok) throw new Error('Error al crear forma de pago');
  return response.json();
}

export async function updateFormaPago(id, data) {
  const response = await authFetch(`${apiUrl}/api/config/formas-pago/${id}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al actualizar forma de pago');
  return response.json();
}

export async function deleteFormaPago(id) {
  const response = await authFetch(`${apiUrl}/api/config/formas-pago/${id}`, {
    method: 'DELETE', headers: authHeaders(),
  });
  if (!response.ok) throw new Error('Error al eliminar forma de pago');
  return response.json();
}

export async function getUsers() {
  const response = await authFetch(`${apiUrl}/api/users`, { headers: authHeaders() });
  if (!response.ok) throw new Error('Error al cargar usuarios');
  return response.json();
}

export async function createUser(data) {
  const response = await authFetch(`${apiUrl}/api/users`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al crear usuario');
  return response.json();
}

export async function updateUser(id, data) {
  const response = await authFetch(`${apiUrl}/api/users/${id}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al actualizar usuario');
  return response.json();
}

export async function toggleUserActive(id) {
  const response = await authFetch(`${apiUrl}/api/users/${id}/toggle-active`, {
    method: 'PATCH', headers: authHeaders(),
  });
  if (!response.ok) throw new Error('Error al cambiar estado del usuario');
  return response.json();
}
