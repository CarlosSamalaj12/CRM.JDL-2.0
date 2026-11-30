import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { getMetadatos, saveMetadatos } from '../controllers/eventoMetadatosController.js';
import { metadatosParamsSchema, saveMetadatosSchema } from '../validators/eventoMetadatosValidators.js';

const router = Router();

router.get('/:id/metadata', authenticate, validate(metadatosParamsSchema, 'params'), getMetadatos);
router.put(
  '/:id/metadata',
  authenticate,
  validate(metadatosParamsSchema, 'params'),
  validate(saveMetadatosSchema),
  saveMetadatos
);

export default router;
