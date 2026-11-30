import { apiUrl, authFetch } from './informesHttp';

export async function fetchEvents(date) {
  const url = date ? `${apiUrl}/api/events?date=${date}` : `${apiUrl}/api/events`;
  const response = await authFetch(url);
  if (!response.ok) {
    throw new Error('No se pudieron cargar los eventos');
  }
  return response.json();
}

export async function fetchWeeklyServices(date) {
  const url = date ? `${apiUrl}/api/events/weekly-services?date=${date}` : `${apiUrl}/api/events/weekly-services`;
  const response = await authFetch(url);
  if (!response.ok) {
    throw new Error('No se pudieron cargar los servicios semanales');
  }
  return response.json();
}

export async function fetchEventById(id) {
  const response = await authFetch(`${apiUrl}/api/events/${encodeURIComponent(id)}`);
  if (!response.ok) throw new Error('Error al cargar el evento');
  return response.json();
}

export async function fetchEventStats() {
  const response = await authFetch(`${apiUrl}/api/events/stats`);
  if (!response.ok) throw new Error('No se pudieron cargar las estadísticas');
  return response.json();
}

export async function createInforme(id_ocupacion) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ id_ocupacion }),
  });
  if (!response.ok) throw new Error('Error al crear informe');
  return response.json();
}

export async function getInformesByOcupacion(id_ocupacion) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/ocupacion/${encodeURIComponent(id_ocupacion)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    let msg = 'Error al cargar versiones';
    try {
      const body = await response.json();
      if (body?.message) msg = body.message;
    } catch { /* ignore */ }
    const err = new Error(msg);
    err.status = response.status;
    throw err;
  }
  return response.json();
}

export async function getInformes() {
  const response = await authFetch(`${apiUrl}/api/informes`);
  if (!response.ok) throw new Error('Error al cargar informes');
  return response.json();
}

export async function checkEventInformes(eventId) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/check-event/${encodeURIComponent(eventId)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) return { hasInformes: false, informes: [] };
  return response.json();
}

export async function resolveInformeConflictsApi(eventId, resolutions) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/resolve-conflicts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ eventId, resolutions }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || 'Error al resolver conflictos de informe');
  }
  return response.json();
}

export async function reassignInformeSlot(informeId, payload) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/${encodeURIComponent(informeId)}/reassign-slot`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || 'Error al reasignar salón al informe');
  }
  return response.json();
}

export async function getInformeById(id) {
  const response = await authFetch(`${apiUrl}/api/informes/${id}`);
  if (!response.ok) {
    let msg = 'Error al cargar el informe';
    try {
      const body = await response.json();
      if (body?.message) msg = body.message;
    } catch { /* ignore */ }
    const err = new Error(msg);
    err.status = response.status;
    throw err;
  }
  return response.json();
}

export async function getMetadatosEvento(id) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/events/${encodeURIComponent(id)}/metadata`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al cargar metadatos');
  return response.json();
}

export async function saveMetadatosEvento(id, data) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/events/${encodeURIComponent(id)}/metadata`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al guardar metadatos');
  return response.json();
}

export async function updateEventStatus(id, estatus) {
  const response = await authFetch(`${apiUrl}/api/events/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ estatus }),
  });
  if (!response.ok) throw new Error('Error al actualizar estado');
  return response.json();
}

export async function createInformeDia(data) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/dias`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al crear día del informe');
  return response.json();
}

export async function deleteInformeDias(informeId) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/${informeId}/dias`, {
    method: 'DELETE',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al eliminar días del informe');
  return response.json();
}

export async function getMenuDetalle(menuId) {
  const response = await authFetch(`${apiUrl}/api/catalog/menus/${menuId}/detalle`);
  if (!response.ok) throw new Error('Error al cargar detalle del menú');
  return response.json();
}

export async function getDiaMenuDetalle(diaId) {
  const response = await authFetch(`${apiUrl}/api/informes/dias/${diaId}/detalle`);
  if (!response.ok) throw new Error('Error al cargar detalle del día');
  return response.json();
}

export async function saveDiaMenuDetalle(diaId, items) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/dias/${diaId}/detalle`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ items }),
  });
  if (!response.ok) throw new Error('Error al guardar detalle del día');
  return response.json();
}

export async function buscarOcupaciones(params) {
  const query = new URLSearchParams(params).toString();
  const response = await authFetch(`${apiUrl}/api/events?${query}`);
  if (!response.ok) throw new Error('Error al buscar ocupaciones');
  return response.json();
}

export function imagenUrl(url) {
  if (!url) return url;
  if (url.startsWith('/uploads/')) return `${apiUrl}${url}`;
  return url;
}
