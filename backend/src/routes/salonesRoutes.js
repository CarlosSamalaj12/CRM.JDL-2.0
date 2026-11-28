import { Router } from 'express';
import { authenticate, authorizeRoles } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  saveSalonSchema,
  salonNameParamSchema,
  toggleSalonStatusSchema,
} from '../validators/salonesValidators.js';
import * as salonesController from '../controllers/salonesController.js';

const router = Router();

router.get('/', authenticate, salonesController.listSalones);
router.post('/', authenticate, authorizeRoles('admin'), validate(saveSalonSchema), salonesController.saveSalon);
router.patch(
  '/:name/status',
  authenticate,
  authorizeRoles('admin'),
  validate(salonNameParamSchema, 'params'),
  validate(toggleSalonStatusSchema),
  salonesController.toggleSalonStatus
);
router.delete(
  '/:name',
  authenticate,
  authorizeRoles('admin'),
  validate(salonNameParamSchema, 'params'),
  salonesController.deleteSalon
);

export default router;
