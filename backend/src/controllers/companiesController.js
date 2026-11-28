import * as companiesService from '../services/companiesService.js';
import { emitChange } from '../helpers/socketEvents.js';

export async function listCompanies(_req, res) {
  try {
    const data = await companiesService.listCompanies();
    return res.json(data);
  } catch (err) {
    console.error('Error en GET /api/companies:', err);
    return res.status(500).json({ ok: false, message: 'Error al obtener empresas.', detail: err.message });
  }
}

export async function saveCompany(req, res) {
  try {
    const result = await companiesService.saveCompany(req.body.company);
    const { id, name } = result.company;

    if (req.io) {
      req.io.emit('state-updated', { timestamp: Date.now(), entity: 'company', id });
    }
    emitChange(req, 'empresa', 'upsert', { id, name });

    return res.json(result);
  } catch (err) {
    if (err.isOperational) {
      return res.status(err.statusCode).json({ ok: false, code: err.code, message: err.message });
    }
    console.error('Error en POST /api/companies:', err);
    return res.status(500).json({ message: 'Error al guardar empresa.', detail: err.message });
  }
}

export async function saveQuickManager(req, res) {
  try {
    const companyId = req.params.id;
    const result = await companiesService.saveQuickManager(companyId, req.body.manager);
    const { id: managerId, name: managerName } = result.manager;

    if (req.io) {
      req.io.emit('state-updated', { timestamp: Date.now(), entity: 'manager', id: managerId, companyId });
    }
    emitChange(req, 'encargado_empresa', 'create', { id: managerId, companyId, name: managerName });

    return res.json(result);
  } catch (err) {
    if (err.isOperational) {
      return res.status(err.statusCode).json({ ok: false, code: err.code, message: err.message });
    }
    console.error('Error en POST /api/companies/:id/managers:', err);
    return res.status(500).json({ message: 'Error al guardar encargado.', detail: err.message });
  }
}

export async function toggleCompanyStatus(req, res) {
  try {
    const companyId = req.params.id;
    const result = await companiesService.toggleCompanyStatus(companyId, req.body.active);

    if (req.io) {
      req.io.emit('state-updated', { timestamp: Date.now(), entity: 'company', id: companyId });
    }
    emitChange(req, 'empresa', 'status_updated', { id: companyId, active: result.active });

    return res.json(result);
  } catch (err) {
    if (err.isOperational) {
      return res.status(err.statusCode).json({ ok: false, code: err.code, message: err.message });
    }
    console.error('Error en PATCH /api/companies/:id/status:', err);
    return res.status(500).json({ ok: false, message: 'Error al cambiar estado de la empresa.', detail: err.message });
  }
}

export async function deleteCompany(req, res) {
  try {
    const companyId = req.params.id;
    const result = await companiesService.deleteCompany(companyId);

    if (req.io) {
      req.io.emit('state-updated', { timestamp: Date.now(), entity: 'company', id: companyId, action: 'deleted' });
    }
    emitChange(req, 'empresa', 'delete', { id: companyId });

    return res.json(result);
  } catch (err) {
    if (err.isOperational) {
      return res.status(err.statusCode).json({
        ok: false,
        code: err.code,
        ...(err.inUse ? { inUse: true, usageCount: err.usageCount } : {}),
        message: err.message,
      });
    }
    console.error('Error en DELETE /api/companies/:id:', err);
    return res.status(500).json({ message: 'Error al eliminar empresa.', detail: err.message });
  }
}

export async function bulkImportCompanies(req, res) {
  try {
    const result = await companiesService.bulkImportCompanies(req.body.companies);
    emitChange(req, 'empresa', 'bulk_import', { count: result.count });
    return res.json(result);
  } catch (err) {
    console.error('Error en POST /api/import/companies:', err);
    return res.status(500).json({ message: 'Error al importar empresas.', detail: err.message });
  }
}

export async function bulkImportManagers(req, res) {
  try {
    const result = await companiesService.bulkImportManagers(req.body.managers);
    emitChange(req, 'encargado_empresa', 'bulk_import', { count: result.count });
    return res.json(result);
  } catch (err) {
    console.error('Error en POST /api/import/managers:', err);
    return res.status(500).json({ message: 'Error al importar encargados.', detail: err.message });
  }
}
