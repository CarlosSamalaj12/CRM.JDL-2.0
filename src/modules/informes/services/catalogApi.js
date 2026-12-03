import { apiUrl, authFetch } from './informesHttp';

export async function createIngrediente(data) {
  const response = await authFetch(`${apiUrl}/api/catalog/ingredientes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    let msg = 'Error al crear ingrediente';
    try { const body = await response.json(); if (body?.message) msg = body.message; } catch { /* cuerpo JSON opcional */ }
    throw new Error(msg);
  }
  return response.json();
}

export async function getIngredientes() {
  const response = await authFetch(`${apiUrl}/api/catalog/ingredientes`);
  if (!response.ok) throw new Error('Error al cargar ingredientes');
  return response.json();
}

export async function updateIngrediente(id, data) {
  const response = await authFetch(`${apiUrl}/api/catalog/ingredientes/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al actualizar ingrediente');
  return response.json();
}

export async function deleteIngrediente(id) {
  const response = await authFetch(`${apiUrl}/api/catalog/ingredientes/${id}`, {
    method: 'DELETE',
  });
  if (!response.ok) throw new Error('Error al eliminar ingrediente');
}

export async function getIngredienteAsociaciones(id) {
  const response = await authFetch(`${apiUrl}/api/catalog/ingredientes/${id}/asociaciones`);
  if (!response.ok) throw new Error('Error al consultar asociaciones del ingrediente');
  return response.json();
}

export async function createOpcionIngrediente(data) {
  const response = await authFetch(`${apiUrl}/api/catalog/opciones`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    let msg = 'Error al crear opción';
    try { const body = await response.json(); if (body?.message) msg = body.message; } catch { /* cuerpo JSON opcional */ }
    throw new Error(msg);
  }
  return response.json();
}

export async function getOpcionesIngrediente(ingrediente_id) {
  const url = ingrediente_id ? `${apiUrl}/api/catalog/opciones?ingrediente_id=${ingrediente_id}` : `${apiUrl}/api/catalog/opciones`;
  const response = await authFetch(url);
  if (!response.ok) throw new Error('Error al cargar opciones');
  return response.json();
}

/**
 * Obtiene TODAS las opciones de ingredientes en una sola petición HTTP.
 * Retorna un objeto indexado por ingrediente_id: { [ingrediente_id]: [...opciones] }
 * Usa esto en vez de llamar getOpcionesIngrediente() N veces en loop.
 */
export async function getAllOpcionesIngredientes() {
  const response = await authFetch(`${apiUrl}/api/catalog/opciones`);
  if (!response.ok) throw new Error('Error al cargar opciones de ingredientes');
  const rows = await response.json();
  // Agrupar por ingrediente_id
  const map = {};
  for (const row of rows) {
    const key = String(row.ingrediente_id);
    if (!map[key]) map[key] = [];
    map[key].push(row);
  }
  return map;
}

export async function updateOpcionIngrediente(id, data) {
  const response = await authFetch(`${apiUrl}/api/catalog/opciones/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al actualizar opción');
  return response.json();
}

export async function deleteOpcionIngrediente(id) {
  const response = await authFetch(`${apiUrl}/api/catalog/opciones/${id}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    let msg = 'Error al eliminar opción';
    try {
      const body = await response.json();
      if (body?.message) msg = body.message;
    } catch { /* cuerpo JSON opcional */ }
    const err = new Error(msg);
    err.status = response.status;
    throw err;
  }
  return response.json();
}

export async function createMenu(data) {
  const response = await authFetch(`${apiUrl}/api/catalog/menus`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al crear menú');
  return response.json();
}

export async function updateMenu(id, data) {
  const response = await authFetch(`${apiUrl}/api/catalog/menus/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al actualizar menú');
  return response.json();
}

export async function getMenus() {
  const response = await authFetch(`${apiUrl}/api/catalog/menus`);
  if (!response.ok) throw new Error('Error al cargar menús');
  return response.json();
}

export async function createMenuItem(data) {
  const response = await authFetch(`${apiUrl}/api/catalog/menu-items`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al añadir item al menú');
  return response.json();
}

export async function deleteMenuItem(id) {
  const response = await authFetch(`${apiUrl}/api/catalog/menu-items/${id}`, {
    method: 'DELETE',
  });
  if (!response.ok) throw new Error('Error al eliminar item del menú');
  return response.json();
}

export async function updateMenuItem(id, data) {
  const response = await authFetch(`${apiUrl}/api/catalog/menu-items/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al actualizar item del menú');
  return response.json();
}

export async function getMenuItems(menu_id) {
  const url = menu_id ? `${apiUrl}/api/catalog/menu-items?menu_id=${menu_id}` : `${apiUrl}/api/catalog/menu-items`;
  const response = await authFetch(url);
  if (!response.ok) throw new Error('Error al cargar items del menú');
  return response.json();
}

export async function getCategorias() {
  const response = await authFetch(`${apiUrl}/api/catalog/categorias`);
  if (!response.ok) throw new Error('Error al cargar categorías');
  return response.json();
}

export async function createCategoria(nombre) {
  const response = await authFetch(`${apiUrl}/api/catalog/categorias`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombre }),
  });
  if (!response.ok) throw new Error('Error al crear categoría');
  return response.json();
}

export async function updateCategoria(id, data) {
  const response = await authFetch(`${apiUrl}/api/catalog/categorias/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al actualizar categoría');
  return response.json();
}

export async function deleteCategoria(id) {
  const response = await authFetch(`${apiUrl}/api/catalog/categorias/${id}`, {
    method: 'DELETE',
  });
  if (!response.ok) throw new Error('Error al eliminar categoría');
  return response.json();
}

export async function createPlatillo(data) {
  const response = await authFetch(`${apiUrl}/api/platillos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al crear platillo');
  return response.json();
}

export async function getPlatillos() {
  const response = await authFetch(`${apiUrl}/api/platillos`);
  if (!response.ok) throw new Error('Error al cargar platillos');
  return response.json();
}

export async function updatePlatillo(id, data) {
  const response = await authFetch(`${apiUrl}/api/platillos/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al actualizar platillo');
  return response.json();
}

export async function deletePlatillo(id) {
  const response = await authFetch(`${apiUrl}/api/platillos/${id}`, {
    method: 'DELETE',
  });
  if (!response.ok) throw new Error('Error al eliminar platillo');
  return response.json();
}

export async function getSugerenciasDisponibles() {
  const response = await authFetch(`${apiUrl}/api/platillos/sugerencias/disponibles`);
  if (!response.ok) throw new Error('Error al cargar sugerencias');
  return response.json();
}

export async function getPlatilloDetalle(id) {
  const response = await authFetch(`${apiUrl}/api/platillos/${id}`);
  if (!response.ok) throw new Error('Error al cargar detalle del platillo');
  return response.json();
}

export async function addComponentePlatillo(platillo_id, data) {
  const response = await authFetch(`${apiUrl}/api/platillos/${platillo_id}/componentes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al añadir componente');
  return response.json();
}

export async function removeComponentePlatillo(comp_id) {
  const response = await authFetch(`${apiUrl}/api/platillos/componentes/${comp_id}`, {
    method: 'DELETE',
  });
  if (!response.ok) throw new Error('Error al eliminar componente');
  return response.json();
}

export async function updateComponentePlatillo(comp_id, data) {
  const response = await authFetch(`${apiUrl}/api/platillos/componentes/${comp_id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Error al actualizar componente');
  return response.json();
}
