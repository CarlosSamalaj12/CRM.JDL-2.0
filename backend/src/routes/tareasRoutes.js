import express from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import * as tareasController from '../controllers/tareasController.js';
import {
  tareasOcupacionParamsSchema,
  tareaIdParamsSchema,
  getTareasUsuarioQuerySchema,
  createTareaSchema,
  updateTareaSchema,
} from '../validators/tareasValidators.js';

const router = express.Router();

// Blindaje de seguridad: todas las tareas requieren autenticación
router.use(authenticate);

router.get(
  '/evento/:id_ocupacion',
  validate(tareasOcupacionParamsSchema, 'params'),
  tareasController.getTareasEvento
);
router.get(
  '/:id_ocupacion/usuario',
  validate(tareasOcupacionParamsSchema, 'params'),
  validate(getTareasUsuarioQuerySchema, 'query'),
  tareasController.getTareasUsuario
);
router.post(
  '/:id_ocupacion',
  validate(tareasOcupacionParamsSchema, 'params'),
  validate(createTareaSchema),
  tareasController.createTarea
);
router.put(
  '/:id',
  validate(tareaIdParamsSchema, 'params'),
  validate(updateTareaSchema),
  tareasController.updateTarea
);
router.delete('/:id', validate(tareaIdParamsSchema, 'params'), tareasController.deleteTarea);

export default router;
