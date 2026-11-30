import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { getNotas, createNota, toggleReaccionNota } from '../controllers/notasController.js';
import {
  notasOcupacionParamsSchema,
  notaIdParamsSchema,
  createNotaSchema,
  toggleReaccionSchema,
} from '../validators/notasValidators.js';

const router = Router();

router.get('/:idocupacion', authenticate, validate(notasOcupacionParamsSchema, 'params'), getNotas);
router.post(
  '/:idocupacion',
  authenticate,
  validate(notasOcupacionParamsSchema, 'params'),
  validate(createNotaSchema),
  createNota
);
router.post(
  '/:id/reaccion',
  authenticate,
  validate(notaIdParamsSchema, 'params'),
  validate(toggleReaccionSchema),
  toggleReaccionNota
);

export default router;
