import { apiUrl, authFetch, fetchWithTimeout, authHeaders } from './informesHttp';

export async function getTareasUsuario(idOcupacion, usuarioId) {
  const token = localStorage.getItem('token');
  const response = await fetchWithTimeout(`${apiUrl}/api/tareas/${idOcupacion}/usuario?usuario_id=${usuarioId}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al cargar tareas');
  return response.json();
}

export async function createTarea(idOcupacion, data) {
  const token = localStorage.getItem('token');
  const response = await fetchWithTimeout(`${apiUrl}/api/tareas/${idOcupacion}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al crear tarea');
  return response.json();
}

export async function updateTarea(tareaId, data) {
  const token = localStorage.getItem('token');
  const response = await fetchWithTimeout(`${apiUrl}/api/tareas/${tareaId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al actualizar tarea');
  return response.json();
}

export async function deleteTarea(tareaId) {
  const token = localStorage.getItem('token');
  const response = await fetchWithTimeout(`${apiUrl}/api/tareas/${tareaId}`, {
    method: 'DELETE',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al eliminar tarea');
  return response.json();
}

export async function getTareasSemanaMerged(semanaLunes, params = {}) {
  const qs = Object.keys(params).length > 0 ? `?${new URLSearchParams(params)}` : '';
  const response = await fetchWithTimeout(`${apiUrl}/api/tareas-semanales/${semanaLunes}/merged${qs}`);
  if (!response.ok) throw new Error('Error al cargar tareas de la semana');
  return response.json();
}

export async function getTareasSemana(semanaLunes, params = {}) {
  const qs = new URLSearchParams(params).toString();
  const url = qs ? `${apiUrl}/api/tareas-semanales/${semanaLunes}?${qs}` : `${apiUrl}/api/tareas-semanales/${semanaLunes}`;
  const response = await fetchWithTimeout(url);
  if (!response.ok) throw new Error('Error al cargar tareas semanales');
  return response.json();
}

export async function getTareaSemanalById(id) {
  const token = localStorage.getItem('token');
  const response = await fetchWithTimeout(`${apiUrl}/api/tareas-semanales/item/${id}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al cargar detalle de tarea');
  return response.json();
}

export async function createTareaSemanal(data) {
  const response = await fetchWithTimeout(`${apiUrl}/api/tareas-semanales`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al crear tarea');
  return response.json();
}

export async function updateTareaSemanal(id, data) {
  const response = await fetchWithTimeout(`${apiUrl}/api/tareas-semanales/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al actualizar tarea');
  return response.json();
}

export async function deleteTareaSemanal(id, data) {
  const response = await fetchWithTimeout(`${apiUrl}/api/tareas-semanales/${id}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al eliminar tarea');
  return response.json();
}

export async function getHistorialTareasSemana(semanaLunes) {
  const response = await fetchWithTimeout(`${apiUrl}/api/tareas-semanales/${semanaLunes}/historial`);
  if (!response.ok) throw new Error('Error al cargar historial');
  return response.json();
}

export async function logHistorialEntry(data) {
  const response = await fetchWithTimeout(`${apiUrl}/api/tareas-semanales/log`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al registrar historial');
  return response.json();
}

export async function autoMarcarNoRealizado() {
  const response = await fetchWithTimeout(`${apiUrl}/api/tareas-semanales/auto/no-realizado`, {
    method: 'POST',
  });
  if (!response.ok) throw new Error('Error al marcar no realizado');
  return response.json();
}

export async function getTareasSemanaByOcupacion(idOcupacion, params = {}) {
  const qs = Object.keys(params).length > 0 ? `?${new URLSearchParams(params)}` : '';
  const response = await fetchWithTimeout(`${apiUrl}/api/tareas-semanales/evento/${idOcupacion}${qs}`);
  if (!response.ok) throw new Error('Error al cargar tareas semanales del evento');
  return response.json();
}

export async function getTareasEvento(idOcupacion) {
  const token = localStorage.getItem('token');
  const response = await fetchWithTimeout(`${apiUrl}/api/tareas/evento/${idOcupacion}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al cargar tareas del evento');
  return response.json();
}

export async function getVapidPublicKey() {
  const response = await authFetch(`${apiUrl}/api/push/vapid-public-key`);
  if (!response.ok) throw new Error('Error al obtener VAPID public key');
  return response.json();
}

export async function subscribePush(subscription) {
  const response = await authFetch(`${apiUrl}/api/push/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ subscription }),
  });
  if (!response.ok) throw new Error('Error al suscribir push');
  return response.json();
}

export async function unsubscribePush(endpoint) {
  const response = await authFetch(`${apiUrl}/api/push/unsubscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ endpoint }),
  });
  if (!response.ok) throw new Error('Error al desuscribir push');
  return response.json();
}

export async function sendPushNotification({ title, body, url } = {}) {
  const response = await authFetch(`${apiUrl}/api/push/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ title, body, url }),
  });
  if (!response.ok) throw new Error('Error al enviar notificación push');
  return response.json();
}
