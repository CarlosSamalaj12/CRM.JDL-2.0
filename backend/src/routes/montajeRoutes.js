import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { saveMontaje, getMontaje, getTiposMontaje } from '../controllers/montajeController.js';
import { montajeDiaParamsSchema, saveMontajeSchema } from '../validators/montajeValidators.js';

const router = Router();

router.get('/tipos', getTiposMontaje);
router.get('/:dia_id', authenticate, validate(montajeDiaParamsSchema, 'params'), getMontaje);
router.put(
  '/:dia_id',
  authenticate,
  validate(montajeDiaParamsSchema, 'params'),
  validate(saveMontajeSchema),
  saveMontaje
);

export default router;
