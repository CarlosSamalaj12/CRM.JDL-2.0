import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { menuItemsQuerySchema } from '../validators/reportsValidators.js';
import * as ctrl from '../controllers/reportsController.js';

const router = Router();

router.use(authenticate);

router.get('/menu-items', validate(menuItemsQuerySchema, 'query'), ctrl.getMenuItems);
router.get('/satisfaccion-data', ctrl.getSatisfaccionData);
router.get('/informe-config', ctrl.getInformeConfig);

export default router;
