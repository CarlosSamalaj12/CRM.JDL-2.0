import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  getNotificaciones,
  getNoLeidasCount,
  marcarLeida,
  marcarTodasLeidas,
} from '../controllers/notificacionesController.js';
import {
  getNotificacionesQuerySchema,
  notificacionIdParamsSchema,
} from '../validators/notificacionesValidators.js';

const router = Router();

router.get('/', authenticate, validate(getNotificacionesQuerySchema, 'query'), getNotificaciones);
router.get('/no-leidas', authenticate, getNoLeidasCount);
router.patch('/:id/leer', authenticate, validate(notificacionIdParamsSchema, 'params'), marcarLeida);
router.post('/leer-todas', authenticate, marcarTodasLeidas);

export default router;
