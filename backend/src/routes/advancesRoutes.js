import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  advanceIdParamSchema,
  eventIdParamSchema,
  eventAdvanceParamsSchema,
  createAdvanceBodySchema,
  updateAdvanceBodySchema,
  deleteAdvanceBodySchema,
} from '../validators/advancesValidators.js';
import * as ctrl from '../controllers/advancesController.js';

// Rutas montadas en /api/anticipos
const advancesRouter = Router();
advancesRouter.use(authenticate);

advancesRouter.get(
  '/historial/:eventId',
  validate(eventIdParamSchema, 'params'),
  ctrl.getHistory
);
advancesRouter.get(
  '/:id/evidencia',
  validate(advanceIdParamSchema, 'params'),
  ctrl.getEvidence
);

// Rutas atómicas de anticipos por evento montadas en /api/events
export const eventAdvancesRouter = Router();
eventAdvancesRouter.use(authenticate);

eventAdvancesRouter.get(
  '/:eventId/anticipos',
  validate(eventIdParamSchema, 'params'),
  ctrl.listByEvent
);
eventAdvancesRouter.post(
  '/:eventId/anticipos',
  validate(eventIdParamSchema, 'params'),
  validate(createAdvanceBodySchema),
  ctrl.createForEvent
);
eventAdvancesRouter.put(
  '/:eventId/anticipos/:advanceId',
  validate(eventAdvanceParamsSchema, 'params'),
  validate(updateAdvanceBodySchema),
  ctrl.updateForEvent
);
eventAdvancesRouter.delete(
  '/:eventId/anticipos/:advanceId',
  validate(eventAdvanceParamsSchema, 'params'),
  validate(deleteAdvanceBodySchema),
  ctrl.deleteForEvent
);

export default advancesRouter;
