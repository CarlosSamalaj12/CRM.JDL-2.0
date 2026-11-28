import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { subscribePushSchema } from '../validators/webPushValidators.js';
import { guardarSuscripcion } from '../controllers/webPushController.js';

const router = Router();

router.post('/save-subscription', authenticate, validate(subscribePushSchema), guardarSuscripcion);

export default router;
