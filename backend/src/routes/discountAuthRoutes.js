import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  solicitarDiscountAuthSchema,
  cancelarDiscountAuthSchema,
  responderDiscountAuthSchema,
  userIdQuerySchema,
  eventoIdParamSchema,
} from '../validators/discountAuthValidators.js';
import * as ctrl from '../controllers/discountAuthController.js';

const router = Router();

router.use(authenticate);

router.post('/solicitar', validate(solicitarDiscountAuthSchema), ctrl.solicitar);
router.post('/cancelar', validate(cancelarDiscountAuthSchema), ctrl.cancelar);
router.post('/responder', validate(responderDiscountAuthSchema), ctrl.responder);
router.get('/conteo-pendientes', validate(userIdQuerySchema, 'query'), ctrl.conteoPendientes);
router.get('/pendientes', validate(userIdQuerySchema, 'query'), ctrl.listarPendientes);
router.get('/historial', ctrl.listarHistorial);
router.get('/estado/:eventoId', validate(eventoIdParamSchema, 'params'), ctrl.estadoEvento);

export default router;
