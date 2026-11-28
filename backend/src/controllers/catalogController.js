import * as catalogService from '../services/catalogService.js';
import { emitChange } from '../helpers/socketEvents.js';

function handleError(res, error, next) {
  if (error?.status) {
    return res.status(error.status).json({ message: error.message });
  }
  return next(error);
}

// --- INGREDIENTES ---
export async function createIngrediente(req, res, next) {
  try {
    const created = await catalogService.createIngrediente(req.body);
    emitChange(req, 'ingrediente', 'created', { id: created.id });
    return res.status(201).json(created);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getIngredientes(_req, res, next) {
  try {
    const rows = await catalogService.listIngredientes();
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function updateIngrediente(req, res, next) {
  try {
    const updated = await catalogService.updateIngrediente(req.params.id, req.body);
    emitChange(req, 'ingrediente', 'updated', { id: req.params.id });
    return res.json(updated);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function deleteIngrediente(req, res, next) {
  try {
    await catalogService.deleteIngrediente(req.params.id);
    emitChange(req, 'ingrediente', 'deleted', { id: req.params.id });
    return res.status(204).send();
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getIngredienteAsociaciones(req, res, next) {
  try {
    const data = await catalogService.getIngredienteAsociaciones(req.params.id);
    return res.json(data);
  } catch (error) {
    return handleError(res, error, next);
  }
}

// --- OPCIONES DE INGREDIENTES ---
export async function createOpcionIngrediente(req, res, next) {
  try {
    const created = await catalogService.createOpcionIngrediente(req.body);
    emitChange(req, 'opcion_ingrediente', 'created', {
      id: created.id,
      ingrediente_id: created.ingrediente_id,
    });
    return res.status(201).json(created);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getOpcionesIngrediente(req, res, next) {
  try {
    const rows = await catalogService.listOpcionesIngrediente(req.query.ingrediente_id);
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function updateOpcionIngrediente(req, res, next) {
  try {
    const updated = await catalogService.updateOpcionIngrediente(req.params.id, req.body);
    emitChange(req, 'opcion_ingrediente', 'updated', { id: req.params.id });
    return res.json(updated);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function deleteOpcionIngrediente(req, res, next) {
  try {
    await catalogService.deleteOpcionIngrediente(req.params.id);
    emitChange(req, 'opcion_ingrediente', 'deleted', { id: req.params.id });
    return res.status(204).send();
  } catch (error) {
    return handleError(res, error, next);
  }
}

// --- MENÚS ---
export async function createMenu(req, res, next) {
  try {
    const created = await catalogService.createMenu(req.body);
    emitChange(req, 'menu', 'created', { id: created.id });
    return res.status(201).json(created);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function updateMenu(req, res, next) {
  try {
    const updated = await catalogService.updateMenu(req.params.id, req.body);
    emitChange(req, 'menu', 'updated', { id: req.params.id });
    return res.json(updated);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getMenus(_req, res, next) {
  try {
    const rows = await catalogService.listMenus();
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getMenuDetalle(req, res, next) {
  try {
    const detail = await catalogService.getMenuDetalle(req.params.id);
    return res.json(detail);
  } catch (error) {
    return handleError(res, error, next);
  }
}

// --- CATEGORÍAS DE ALIMENTO ---
export async function createCategoria(req, res, next) {
  try {
    const created = await catalogService.createCategoria(req.body);
    emitChange(req, 'categoria_alimento', 'created', { id: created.id });
    return res.status(201).json(created);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getCategorias(_req, res, next) {
  try {
    const rows = await catalogService.listCategorias();
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function updateCategoria(req, res, next) {
  try {
    const updated = await catalogService.updateCategoria(req.params.id, req.body);
    emitChange(req, 'categoria_alimento', 'updated', { id: req.params.id });
    return res.json(updated);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function deleteCategoria(req, res, next) {
  try {
    await catalogService.deleteCategoria(req.params.id);
    emitChange(req, 'categoria_alimento', 'deleted', { id: req.params.id });
    return res.json({ message: 'Categoría eliminada' });
  } catch (error) {
    return handleError(res, error, next);
  }
}

// --- ITEMS DEL MENÚ ---
export async function createMenuItem(req, res, next) {
  try {
    const created = await catalogService.createMenuItem(req.body);
    emitChange(req, 'menu_item', 'created', { id: created.id, menu_id: created.menu_id });
    return res.status(201).json(created);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function updateMenuItem(req, res, next) {
  try {
    const result = await catalogService.updateMenuItem(req.params.id, req.body);
    emitChange(req, 'menu_item', 'updated', { id: req.params.id });
    return res.json(result);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function deleteMenuItem(req, res, next) {
  try {
    const result = await catalogService.deleteMenuItem(req.params.id);
    emitChange(req, 'menu_item', 'deleted', { id: req.params.id });
    return res.json(result);
  } catch (error) {
    return handleError(res, error, next);
  }
}

export async function getMenuItems(req, res, next) {
  try {
    const rows = await catalogService.listMenuItems(req.query.menu_id);
    return res.json(rows);
  } catch (error) {
    return handleError(res, error, next);
  }
}
