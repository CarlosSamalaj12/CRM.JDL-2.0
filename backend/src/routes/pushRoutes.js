import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  subscribePushSchema,
  unsubscribePushSchema,
  sendPushSchema,
} from '../validators/webPushValidators.js';
import * as webPushController from '../controllers/webPushController.js';

const router = Router();

// Público: necesario para registrar Service Worker antes/durante login
router.get('/vapid-public-key', webPushController.getVapidPublicKey);

router.post('/subscribe', authenticate, validate(subscribePushSchema), webPushController.subscribe);
router.post('/unsubscribe', authenticate, validate(unsubscribePushSchema), webPushController.unsubscribe);
router.get('/subscriptions', authenticate, webPushController.listSubscriptions);
router.post('/send', authenticate, validate(sendPushSchema), webPushController.sendPush);

export default router;
