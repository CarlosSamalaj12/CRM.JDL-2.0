import express from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  idParamSchema,
  createIngredienteSchema,
  updateIngredienteSchema,
  createOpcionIngredienteSchema,
  updateOpcionIngredienteSchema,
  createMenuSchema,
  updateMenuSchema,
  createMenuItemSchema,
  updateMenuItemSchema,
  createCategoriaSchema,
  updateCategoriaSchema,
} from '../validators/catalogValidators.js';
import * as catalogController from '../controllers/catalogController.js';

const router = express.Router();

// Blindaje de seguridad: todas las operaciones del catálogo requieren autenticación
router.use(authenticate);

// Ingredientes
router.post('/ingredientes', validate(createIngredienteSchema), catalogController.createIngrediente);
router.get('/ingredientes', catalogController.getIngredientes);
router.put(
  '/ingredientes/:id',
  validate(idParamSchema, 'params'),
  validate(updateIngredienteSchema),
  catalogController.updateIngrediente
);
router.delete('/ingredientes/:id', validate(idParamSchema, 'params'), catalogController.deleteIngrediente);
router.get(
  '/ingredientes/:id/asociaciones',
  validate(idParamSchema, 'params'),
  catalogController.getIngredienteAsociaciones
);

// Opciones
router.post('/opciones', validate(createOpcionIngredienteSchema), catalogController.createOpcionIngrediente);
router.get('/opciones', catalogController.getOpcionesIngrediente);
router.put(
  '/opciones/:id',
  validate(idParamSchema, 'params'),
  validate(updateOpcionIngredienteSchema),
  catalogController.updateOpcionIngrediente
);
router.delete('/opciones/:id', validate(idParamSchema, 'params'), catalogController.deleteOpcionIngrediente);

// Menús
router.post('/menus', validate(createMenuSchema), catalogController.createMenu);
router.get('/menus', catalogController.getMenus);
router.put(
  '/menus/:id',
  validate(idParamSchema, 'params'),
  validate(updateMenuSchema),
  catalogController.updateMenu
);
router.get('/menus/:id/detalle', validate(idParamSchema, 'params'), catalogController.getMenuDetalle);

// Items del menú
router.post('/menu-items', validate(createMenuItemSchema), catalogController.createMenuItem);
router.get('/menu-items', catalogController.getMenuItems);
router.patch(
  '/menu-items/:id',
  validate(idParamSchema, 'params'),
  validate(updateMenuItemSchema),
  catalogController.updateMenuItem
);
router.delete('/menu-items/:id', validate(idParamSchema, 'params'), catalogController.deleteMenuItem);

// Categorías de alimento
router.post('/categorias', validate(createCategoriaSchema), catalogController.createCategoria);
router.get('/categorias', catalogController.getCategorias);
router.put(
  '/categorias/:id',
  validate(idParamSchema, 'params'),
  validate(updateCategoriaSchema),
  catalogController.updateCategoria
);
router.delete('/categorias/:id', validate(idParamSchema, 'params'), catalogController.deleteCategoria);

export default router;
