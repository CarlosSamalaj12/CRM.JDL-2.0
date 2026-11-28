import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  settingKeyParamSchema,
  tipConfigBodySchema,
} from '../validators/settingsValidators.js';
import * as settingsController from '../controllers/settingsController.js';

const router = Router();

router.use(authenticate);

// Ruta específica de propina ANTES de /:key para evitar colisión de parámetro
router.get('/propina', settingsController.getTipConfig);
router.put('/propina', validate(tipConfigBodySchema), settingsController.saveTipConfig);

router.get('/:key', validate(settingKeyParamSchema, 'params'), settingsController.getSetting);
router.put('/:key', validate(settingKeyParamSchema, 'params'), settingsController.saveSetting);
router.post('/:key', validate(settingKeyParamSchema, 'params'), settingsController.saveSetting);

export default router;
