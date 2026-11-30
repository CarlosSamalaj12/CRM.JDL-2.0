import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { maintenanceRateLimiter } from '../middlewares/rateLimiters.js';
import { validate } from '../middlewares/validate.js';
import {
  verifyMaintenanceCodeSchema,
  disableMaintenanceSchema,
  preparePrintSchema,
  printIdParamSchema,
} from '../validators/systemValidators.js';
import * as systemController from '../controllers/systemController.js';

const router = Router();

// Salud y versión (públicos)
router.get('/health', systemController.getHealth);
router.get('/version', systemController.getVersion);

// Mantenimiento (status/verificación públicos; desactivación protegida por código maestro o JWT admin)
router.get('/maintenance-status', systemController.getMaintenanceStatus);
router.post('/maintenance/verify-code', maintenanceRateLimiter, validate(verifyMaintenanceCodeSchema), systemController.verifyMaintenanceCode);
router.post('/maintenance/disable', maintenanceRateLimiter, validate(disableMaintenanceSchema), systemController.disableMaintenance);

// Impresión temporal (prepare con JWT; render por ID efímero con TTL 5 min)
router.post('/print/prepare', authenticate, validate(preparePrintSchema), systemController.preparePrint);
router.get('/print/render/:id', validate(printIdParamSchema, 'params'), systemController.renderPrint);

export default router;
