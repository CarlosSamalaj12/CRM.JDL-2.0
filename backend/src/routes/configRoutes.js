import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { equipoCtrl, sillaCtrl, mesaCtrl, formaPagoCtrl } from '../controllers/configController.js';
import {
  configIdParamsSchema,
  createConfigItemSchema,
  updateConfigItemSchema,
} from '../validators/configValidators.js';

const router = Router();

function mountCrudRoutes(prefix, ctrl) {
  router.get(prefix, authenticate, ctrl.getAll);
  router.post(prefix, authenticate, validate(createConfigItemSchema), ctrl.create);
  router.put(
    `${prefix}/:id`,
    authenticate,
    validate(configIdParamsSchema, 'params'),
    validate(updateConfigItemSchema),
    ctrl.update
  );
  router.delete(`${prefix}/:id`, authenticate, validate(configIdParamsSchema, 'params'), ctrl.remove);
}

mountCrudRoutes('/equipos', equipoCtrl);
mountCrudRoutes('/sillas', sillaCtrl);
mountCrudRoutes('/mesas', mesaCtrl);
mountCrudRoutes('/formas-pago', formaPagoCtrl);

export default router;
