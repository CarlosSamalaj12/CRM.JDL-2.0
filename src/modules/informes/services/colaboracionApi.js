import { apiUrl, authFetch, fetchWithTimeout } from './informesHttp';

export async function getNotificaciones() {
  const token = localStorage.getItem('token');
  const response = await fetchWithTimeout(`${apiUrl}/api/notificaciones`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al cargar notificaciones');
  return response.json();
}

export async function getNoLeidasCount() {
  const token = localStorage.getItem('token');
  const response = await fetchWithTimeout(`${apiUrl}/api/notificaciones/no-leidas`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al contar notificaciones');
  return response.json();
}

export async function marcarLeida(id) {
  const token = localStorage.getItem('token');
  const response = await fetchWithTimeout(`${apiUrl}/api/notificaciones/${id}/leer`, {
    method: 'PATCH',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al marcar notificación');
  return response.json();
}

export async function marcarTodasLeidas() {
  const token = localStorage.getItem('token');
  const response = await fetchWithTimeout(`${apiUrl}/api/notificaciones/leer-todas`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al marcar notificaciones');
  return response.json();
}

export async function getComentarios(informeId) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/${informeId}/comentarios`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al cargar comentarios');
  return response.json();
}

export async function createComentario(informeId, data) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/${informeId}/comentarios`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al crear comentario');
  return response.json();
}

export async function marcarInformeLeido(informeId) {
  try {
    const token = localStorage.getItem('token');
    const response = await authFetch(`${apiUrl}/api/informes/${informeId}/leer`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) return false;
    await response.json();
    return true;
  } catch {
    return false;
  }
}

export async function getLecturas(informeId) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/${informeId}/lecturas`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al cargar lecturas');
  return response.json();
}

export async function toggleDestacado(informeId, data) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/${informeId}/destacar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(data || {}),
  });
  if (!response.ok) throw new Error('Error al destacar');
  return response.json();
}

export async function getDestacados(informeId) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/${informeId}/destacados`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al cargar destacados');
  return response.json();
}

export async function getHistorial(informeId) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/${informeId}/historial`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al cargar historial');
  return response.json();
}

export async function updateDiaMenuItemNotas(itemId, notas) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/detalle/${itemId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ notas }),
  });
  if (!response.ok) throw new Error('Error al actualizar notas');
  return response.json();
}

export async function updateDiaMenuItemCantidad(itemId, cantidad_total) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/detalle/${itemId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ cantidad_total }),
  });
  if (!response.ok) throw new Error('Error al actualizar cantidad');
  return response.json();
}

export async function saveMontaje(diaId, data) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/montaje/${diaId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al guardar montaje');
  return response.json();
}

export async function getMontaje(diaId) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/montaje/${diaId}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al cargar montaje');
  return response.json();
}

export async function getTiposMontaje() {
  const response = await authFetch(`${apiUrl}/api/montaje/tipos`);
  if (!response.ok) throw new Error('Error al cargar tipos de montaje');
  return response.json();
}

export async function getImagenes(informeId) {
  if (!informeId || informeId === 'null' || informeId === 'undefined') return [];
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/${informeId}/imagenes`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al cargar imágenes');
  return response.json();
}

export async function createImagen(informeId, data) {
  if (!informeId || informeId === 'null' || informeId === 'undefined') {
    throw new Error('ID de informe inválido para crear imagen');
  }
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/${informeId}/imagenes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al agregar imagen');
  return response.json();
}

export async function uploadImagen(informeId, file, descripcion) {
  if (!informeId || informeId === 'null' || informeId === 'undefined') {
    throw new Error('ID de informe inválido para subir imagen');
  }
  const token = localStorage.getItem('token');
  const formData = new FormData();
  formData.append('imagen', file);
  if (descripcion) formData.append('descripcion', descripcion);
  const response = await authFetch(`${apiUrl}/api/informes/${informeId}/imagenes/upload`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!response.ok) throw new Error('Error al subir imagen');
  return response.json();
}

export async function updateImagen(imgId, data) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/imagenes/${imgId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al actualizar imagen');
  return response.json();
}

export async function deleteImagen(imgId) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/imagenes/${imgId}`, {
    method: 'DELETE',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al eliminar imagen');
  return response.json();
}

export async function getNotas(idocupacion) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/notas/${idocupacion}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Error al cargar notas');
  return response.json();
}

export async function toggleReaccionComentario(informeId, comentarioId, reaccion) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/informes/${informeId}/comentarios/${comentarioId}/reaccion`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ reaccion }),
  });
  if (!response.ok) throw new Error('Error al toggle reacción');
  return response.json();
}

export async function toggleReaccionNota(notaId, reaccion) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/notas/${notaId}/reaccion`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ reaccion }),
  });
  if (!response.ok) throw new Error('Error al toggle reacción');
  return response.json();
}

export async function createNota(idocupacion, data) {
  const token = localStorage.getItem('token');
  const response = await authFetch(`${apiUrl}/api/notas/${idocupacion}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al crear nota');
  return response.json();
}
