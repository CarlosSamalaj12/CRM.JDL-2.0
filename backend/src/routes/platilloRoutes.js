import express from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  platilloIdParamSchema,
  platilloParentParamSchema,
  componenteIdParamSchema,
  createPlatilloSchema,
  updatePlatilloSchema,
  addComponenteSchema,
  updateComponenteSchema,
} from '../validators/platilloValidators.js';
import * as platilloController from '../controllers/platilloController.js';

const router = express.Router();

// Blindaje de seguridad: todas las operaciones de platillos requieren autenticación
router.use(authenticate);

// Sugerencias disponibles (ruta literal antes de /:id)
router.get('/sugerencias/disponibles', platilloController.getSugerenciasDisponibles);

// Gestión de Componentes (Sugerencias del platillo)
router.delete(
  '/componentes/:comp_id',
  validate(componenteIdParamSchema, 'params'),
  platilloController.removeComponente
);
router.patch(
  '/componentes/:comp_id',
  validate(componenteIdParamSchema, 'params'),
  validate(updateComponenteSchema),
  platilloController.updateComponente
);
router.post(
  '/:platillo_id/componentes',
  validate(platilloParentParamSchema, 'params'),
  validate(addComponenteSchema),
  platilloController.addComponente
);

// Gestión de Platillos
router.post('/', validate(createPlatilloSchema), platilloController.createPlatillo);
router.get('/', platilloController.getPlatillos);
router.get('/:id', validate(platilloIdParamSchema, 'params'), platilloController.getPlatilloDetalle);
router.put(
  '/:id',
  validate(platilloIdParamSchema, 'params'),
  validate(updatePlatilloSchema),
  platilloController.updatePlatillo
);
router.delete('/:id', validate(platilloIdParamSchema, 'params'), platilloController.deletePlatillo);

export default router;
