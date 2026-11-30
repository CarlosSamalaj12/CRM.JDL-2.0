import * as configService from '../services/configService.js';
import { emitChange } from '../helpers/socketEvents.js';

function handleError(res, error, next) {
  if (error?.status) {
    return res.status(error.status).json({ message: error.message });
  }
  return next(error);
}

// ─── GENERIC CRUD CONTROLLER FACTORY ───
function makeCrud(table, entity) {
  return {
    async getAll(_req, res, next) {
      try {
        const rows = await configService.listCatalogItems(table);
        return res.json(rows);
      } catch (error) {
        return handleError(res, error, next);
      }
    },
    async create(req, res, next) {
      try {
        const created = await configService.createCatalogItem(table, req.body.nombre);
        emitChange(req, entity, 'created', { id: created.id });
        return res.status(201).json(created);
      } catch (error) {
        return handleError(res, error, next);
      }
    },
    async update(req, res, next) {
      try {
        const { id } = req.params;
        const result = await configService.updateCatalogItem(table, id, req.body);
        emitChange(req, entity, 'updated', { id });
        return res.json(result);
      } catch (error) {
        return handleError(res, error, next);
      }
    },
    async remove(req, res, next) {
      try {
        const { id } = req.params;
        const result = await configService.deleteCatalogItem(table, id);
        emitChange(req, entity, 'deleted', { id });
        return res.json(result);
      } catch (error) {
        return handleError(res, error, next);
      }
    },
  };
}

// ─── EXPORT CRUD FOR EACH TABLE ───
export const equipoCtrl = makeCrud('config_equipo', 'equipo');
export const sillaCtrl = makeCrud('config_tipo_silla', 'tipo_silla');
export const mesaCtrl = makeCrud('config_tipo_mesa', 'tipo_mesa');
export const formaPagoCtrl = makeCrud('config_forma_pago', 'forma_pago');
