import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { putLegacyStateSchema } from '../validators/legacyStateValidators.js';
import * as ctrl from '../controllers/legacyStateController.js';

const router = Router();
router.use(authenticate);

router.get('/', ctrl.getState);
router.put('/', validate(putLegacyStateSchema), ctrl.putState);

export default router;
