import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  numericIdParamSchema,
  catSubParamSchema,
  serviceIdParamSchema,
  plantillaIdParamSchema,
  categoriaBodySchema,
  activoBodySchema,
  subcategoriaQuerySchema,
  subcategoriaBodySchema,
  servicioBodySchema,
  serviciosBatchSchema,
  plantillaBodySchema,
} from '../validators/serviceCatalogValidators.js';
import * as ctrl from '../controllers/serviceCatalogController.js';

const router = Router();

// NOTA: Este router se monta en '/' bajo '/api', por eso `authenticate` se aplica
// ruta por ruta para no interceptar endpoints públicos o con optionalAuthenticate de otros dominios.

// Correlativo de documentos
router.post('/doc-code-next', authenticate, ctrl.nextDocCode);

// Categorías de servicio (/full primero para evitar colisión con /:id)
router.get('/categorias-servicio/full', authenticate, ctrl.listCategoriasFull);
router.get('/categorias-servicio', authenticate, ctrl.listCategorias);
router.post('/categorias-servicio', authenticate, validate(categoriaBodySchema), ctrl.createCategoria);
router.put('/categorias-servicio/:id', authenticate, validate(numericIdParamSchema, 'params'), validate(categoriaBodySchema), ctrl.updateCategoria);
router.patch('/categorias-servicio/:id/activo', authenticate, validate(numericIdParamSchema, 'params'), validate(activoBodySchema), ctrl.setCategoriaActivo);
router.delete('/categorias-servicio/:catId/subcategorias/:subId', authenticate, validate(catSubParamSchema, 'params'), ctrl.deleteSubcategoriaFromCategoria);
router.delete('/categorias-servicio/:id', authenticate, validate(numericIdParamSchema, 'params'), ctrl.deleteCategoria);

// Subcategorías de servicio
router.get('/subcategorias-servicio', authenticate, validate(subcategoriaQuerySchema, 'query'), ctrl.listSubcategorias);
router.post('/subcategorias-servicio', authenticate, validate(subcategoriaBodySchema), ctrl.createSubcategoria);
router.put('/subcategorias-servicio/:id', authenticate, validate(numericIdParamSchema, 'params'), validate(subcategoriaBodySchema), ctrl.updateSubcategoria);
router.patch('/subcategorias-servicio/:id/activo', authenticate, validate(numericIdParamSchema, 'params'), validate(activoBodySchema), ctrl.setSubcategoriaActivo);
router.delete('/subcategorias-servicio/:id', authenticate, validate(numericIdParamSchema, 'params'), ctrl.deleteSubcategoria);

// Servicios (/batch primero para evitar colisión con /:id)
router.post('/servicios/batch', authenticate, validate(serviciosBatchSchema), ctrl.batchImportServicios);
router.get('/servicios', authenticate, ctrl.listServicios);
router.post('/servicios', authenticate, validate(servicioBodySchema), ctrl.createServicio);
router.put('/servicios/:id', authenticate, validate(serviceIdParamSchema, 'params'), validate(servicioBodySchema), ctrl.updateServicio);
router.delete('/servicios/:id', authenticate, validate(serviceIdParamSchema, 'params'), ctrl.deleteServicio);

// Plantillas de cotización
router.get('/plantillas', authenticate, ctrl.listPlantillas);
router.post('/plantillas', authenticate, validate(plantillaBodySchema), ctrl.savePlantilla);
router.delete('/plantillas/:id', authenticate, validate(plantillaIdParamSchema, 'params'), ctrl.deletePlantilla);

// Recuperación retrocompatible
router.post('/service-catalog/recover', authenticate, ctrl.recoverServiceCatalog);

export default router;
