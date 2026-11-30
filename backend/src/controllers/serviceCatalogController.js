import * as svc from '../services/serviceCatalogService.js';
import { emitChange } from '../helpers/socketEvents.js';
import { devErrorDetail } from '../middlewares/errorHandler.js';

function emitSideEvents(req, events = []) {
  for (const ev of events) {
    emitChange(req, ev.entity, ev.action, { data: ev.data, ...ev.data });
  }
}

export async function nextDocCode(_req, res) {
  try {
    const code = await svc.reserveNextDocCode('COT');
    return res.json({ ok: true, code });
  } catch (error) {
    return res.status(500).json({ ok: false, message: 'No se pudo generar codigo de documento.', ...devErrorDetail(error) });
  }
}

export async function listCategorias(_req, res) {
  try {
    const categorias = await svc.listCategorias();
    return res.json({ categorias });
  } catch (error) {
    return res.status(500).json({ message: 'No se pudieron leer las categorias.', ...devErrorDetail(error) });
  }
}

export async function listCategoriasFull(_req, res) {
  try {
    const categorias = await svc.listCategoriasFull();
    return res.json({ categorias });
  } catch (error) {
    return res.status(500).json({ message: 'Error al leer categorias.', ...devErrorDetail(error) });
  }
}

export async function createCategoria(req, res) {
  try {
    const categoria = await svc.createCategoria(req.body.nombre);
    emitChange(req, 'categoria_servicio', 'created', { id: categoria.id });
    return res.json({ ok: true, categoria });
  } catch (error) {
    return res.status(400).json({ message: 'No se pudo crear la categoria.', ...devErrorDetail(error) });
  }
}

export async function updateCategoria(req, res) {
  try {
    const categoria = await svc.updateCategoria(req.params.id, req.body.nombre);
    emitChange(req, 'categoria_servicio', 'updated', { id: categoria.id });
    return res.json({ ok: true, categoria });
  } catch (error) {
    return res.status(400).json({ message: 'No se pudo actualizar la categoria.', ...devErrorDetail(error) });
  }
}

export async function setCategoriaActivo(req, res) {
  try {
    const categoria = await svc.setCategoriaActivo(req.params.id, req.body.activo);
    emitChange(req, 'categoria_servicio', 'updated', { id: categoria.id });
    return res.json({ ok: true, categoria });
  } catch (error) {
    return res.status(400).json({ message: 'No se pudo actualizar el estado de la categoria.', ...devErrorDetail(error) });
  }
}

export async function deleteCategoria(req, res) {
  try {
    await svc.deleteCategoria(req.params.id);
    emitChange(req, 'categoria_servicio', 'deleted', { id: Number(req.params.id) });
    return res.json({ ok: true, message: 'Categoria eliminada correctamente.' });
  } catch (error) {
    return res.status(500).json({ message: 'Error al eliminar categoria.', ...devErrorDetail(error) });
  }
}

export async function listSubcategorias(req, res) {
  try {
    const subcategorias = await svc.listSubcategorias(req.query.categoria_id);
    return res.json({ subcategorias });
  } catch (error) {
    return res.status(500).json({ message: 'No se pudieron leer las subcategorias.', ...devErrorDetail(error) });
  }
}

export async function createSubcategoria(req, res) {
  try {
    const subcategoria = await svc.createSubcategoria(req.body.id_categoria, req.body.nombre);
    emitChange(req, 'subcategoria_servicio', 'created', { id: subcategoria.id, id_categoria: subcategoria.id_categoria });
    return res.json({ ok: true, subcategoria });
  } catch (error) {
    return res.status(400).json({ message: 'No se pudo crear la subcategoria.', ...devErrorDetail(error) });
  }
}

export async function updateSubcategoria(req, res) {
  try {
    const subcategoria = await svc.updateSubcategoria(req.params.id, req.body.id_categoria, req.body.nombre);
    emitChange(req, 'subcategoria_servicio', 'updated', { id: subcategoria.id });
    return res.json({ ok: true, subcategoria });
  } catch (error) {
    return res.status(400).json({ message: 'No se pudo actualizar la subcategoria.', ...devErrorDetail(error) });
  }
}

export async function setSubcategoriaActivo(req, res) {
  try {
    const subcategoria = await svc.setSubcategoriaActivo(req.params.id, req.body.activo);
    emitChange(req, 'subcategoria_servicio', 'updated', { id: subcategoria.id });
    return res.json({ ok: true, subcategoria });
  } catch (error) {
    return res.status(400).json({ message: 'No se pudo actualizar el estado de la subcategoria.', ...devErrorDetail(error) });
  }
}

export async function deleteSubcategoria(req, res) {
  try {
    await svc.deleteSubcategoria(req.params.id);
    emitChange(req, 'subcategoria_servicio', 'deleted', { id: Number(req.params.id) });
    return res.json({ ok: true, message: 'Subcategoria eliminada correctamente.' });
  } catch (error) {
    return res.status(500).json({ message: 'Error al eliminar subcategoria.', ...devErrorDetail(error) });
  }
}

export async function deleteSubcategoriaFromCategoria(req, res) {
  try {
    const result = await svc.deleteSubcategoriaWithKvCleanup(req.params.catId, req.params.subId);
    emitChange(req, 'subcategoria_servicio', 'deleted', { id: result.id });
    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: 'Error al eliminar subcategoria.', ...devErrorDetail(error) });
  }
}

export async function listServicios(_req, res) {
  try {
    const servicios = await svc.listServicios();
    return res.json({ servicios });
  } catch (error) {
    return res.status(500).json({ message: 'No se pudieron leer los servicios.', ...devErrorDetail(error) });
  }
}

export async function createServicio(req, res) {
  try {
    const { servicio, createdEvents } = await svc.createServicio(req.body);
    emitSideEvents(req, createdEvents);
    emitChange(req, 'servicio', 'created', { id: servicio.id });
    return res.json({ ok: true, servicio });
  } catch (error) {
    if (error.isOperational) {
      return res.status(error.statusCode).json({ ok: false, code: error.code, message: error.message });
    }
    return res.status(400).json({ message: 'No se pudo crear el servicio.', ...devErrorDetail(error) });
  }
}

export async function updateServicio(req, res) {
  try {
    const { servicio, createdEvents, wasCreated } = await svc.updateServicio({ ...req.body, id: req.params.id });
    emitSideEvents(req, createdEvents);
    emitChange(req, 'servicio', wasCreated ? 'created' : 'updated', { id: servicio.id });
    if (!wasCreated) {
      emitChange(req, 'plantilla', 'updated', { serviceId: servicio.id });
    }
    return res.json({ ok: true, servicio });
  } catch (error) {
    if (error.isOperational) {
      return res.status(error.statusCode).json({ ok: false, code: error.code, message: error.message });
    }
    return res.status(400).json({ message: 'No se pudo actualizar el servicio.', ...devErrorDetail(error) });
  }
}

export async function deleteServicio(req, res) {
  try {
    const { id } = await svc.deleteServicio(req.params.id);
    emitChange(req, 'servicio', 'deleted', { id });
    emitChange(req, 'plantilla', 'updated', { deletedServiceId: id });
    return res.json({ ok: true, message: 'Servicio eliminado correctamente.' });
  } catch (error) {
    if (error.isOperational) {
      return res.status(error.statusCode).json({
        ok: false,
        code: error.code,
        ...(error.inUse ? { inUse: true, usageCount: error.usageCount } : {}),
        message: error.message,
      });
    }
    return res.status(500).json({ message: 'Error al eliminar servicio.', ...devErrorDetail(error) });
  }
}

export async function batchImportServicios(req, res) {
  try {
    const result = await svc.batchImportServicios(req.body.servicios);
    emitSideEvents(req, result.createdEvents);
    emitChange(req, 'servicio', 'batch', { count: result.count });
    return res.json({ ok: true, count: result.count, servicios: result.servicios });
  } catch (error) {
    return res.status(500).json({ message: 'Error al importar servicios en lote.', ...devErrorDetail(error) });
  }
}

export async function listPlantillas(_req, res) {
  try {
    const plantillas = await svc.listPlantillas();
    return res.json({ ok: true, plantillas });
  } catch (error) {
    return res.status(500).json({ message: 'Error al obtener plantillas.', ...devErrorDetail(error) });
  }
}

export async function savePlantilla(req, res) {
  try {
    const plantilla = await svc.savePlantilla(req.body);
    emitChange(req, 'plantilla', 'updated', { id: plantilla.id });
    return res.json({ ok: true, plantilla });
  } catch (error) {
    return res.status(500).json({ message: 'Error al guardar plantilla.', ...devErrorDetail(error) });
  }
}

export async function deletePlantilla(req, res) {
  try {
    const result = await svc.deletePlantilla(req.params.id);
    emitChange(req, 'plantilla', 'deleted', { id: result.id });
    return res.json(result);
  } catch (error) {
    return res.status(500).json({ message: 'Error al eliminar plantilla.', ...devErrorDetail(error) });
  }
}

export async function recoverServiceCatalog(_req, res) {
  try {
    const result = await svc.recoverServiceCatalog();
    return res.json(result);
  } catch (error) {
    return res.status(400).json({ message: 'No se pudo recuperar el catalogo de servicios.', ...devErrorDetail(error) });
  }
}
