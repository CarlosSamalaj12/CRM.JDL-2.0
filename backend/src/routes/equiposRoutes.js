import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { getEquipos, createEquipo, updateEquipo, deleteEquipo } from '../controllers/equiposController.js';
import {
  equipoIdParamsSchema,
  createEquipoSchema,
  updateEquipoSchema,
} from '../validators/equiposValidators.js';

const router = Router();

router.get('/', authenticate, getEquipos);
router.post('/', authenticate, validate(createEquipoSchema), createEquipo);
router.put(
  '/:id',
  authenticate,
  validate(equipoIdParamsSchema, 'params'),
  validate(updateEquipoSchema),
  updateEquipo
);
router.delete('/:id', authenticate, validate(equipoIdParamsSchema, 'params'), deleteEquipo);

export default router;
