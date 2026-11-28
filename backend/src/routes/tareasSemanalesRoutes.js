import express from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  tareaIdParamSchema,
  ocupacionParamSchema,
  semanaParamSchema,
  createTareaSchema,
  updateTareaSchema,
  deleteTareaBodySchema,
  logHistorialSchema,
} from '../validators/tareasSemanalesValidators.js';
import * as tareasSemanalesController from '../controllers/tareasSemanalesController.js';

const router = express.Router();

// Blindaje de seguridad: todas las tareas semanales requieren autenticación
router.use(authenticate);

router.get('/item/:id', validate(tareaIdParamSchema, 'params'), tareasSemanalesController.getTareaById);
router.get(
  '/evento/:id_ocupacion',
  validate(ocupacionParamSchema, 'params'),
  tareasSemanalesController.getTareasByOcupacion
);
router.get(
  '/:semana_lunes/merged',
  validate(semanaParamSchema, 'params'),
  tareasSemanalesController.getTareasMerged
);
router.get(
  '/:semana_lunes/historial',
  validate(semanaParamSchema, 'params'),
  tareasSemanalesController.getHistorial
);
router.get(
  '/:semana_lunes',
  validate(semanaParamSchema, 'params'),
  tareasSemanalesController.getTareasSemana
);
router.post('/', validate(createTareaSchema), tareasSemanalesController.createTarea);
router.put(
  '/:id',
  validate(tareaIdParamSchema, 'params'),
  validate(updateTareaSchema),
  tareasSemanalesController.updateTarea
);
router.delete(
  '/:id',
  validate(tareaIdParamSchema, 'params'),
  validate(deleteTareaBodySchema),
  tareasSemanalesController.deleteTarea
);
router.post('/log', validate(logHistorialSchema), tareasSemanalesController.logHistorialEntry);
router.post('/auto/no-realizado', tareasSemanalesController.autoMarcarNoRealizado);

export default router;
