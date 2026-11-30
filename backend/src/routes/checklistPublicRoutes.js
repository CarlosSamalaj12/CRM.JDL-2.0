import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { publicChecklistRateLimiter } from '../middlewares/rateLimiters.js';
import { validate } from '../middlewares/validate.js';
import {
  eventoIdParamSchema,
  linkIdParamSchema,
  publicTokenParamSchema,
  createPublicLinkBodySchema,
  submitPublicChecklistBodySchema,
} from '../validators/checklistPublicValidators.js';
import * as ctrl from '../controllers/checklistPublicController.js';

// Rutas admin por evento: /api/events/:eventoId/checklist-public-links
export const eventChecklistLinksRouter = Router();
eventChecklistLinksRouter.use(authenticate);

eventChecklistLinksRouter.post(
  '/:eventoId/checklist-public-links',
  validate(eventoIdParamSchema, 'params'),
  validate(createPublicLinkBodySchema),
  ctrl.createLink
);
eventChecklistLinksRouter.get(
  '/:eventoId/checklist-public-links',
  validate(eventoIdParamSchema, 'params'),
  ctrl.listLinks
);

// Rutas admin de revocación: /api/checklist-public-links/:id
export const checklistPublicLinksAdminRouter = Router();
checklistPublicLinksAdminRouter.use(authenticate);

checklistPublicLinksAdminRouter.delete(
  '/:id',
  validate(linkIdParamSchema, 'params'),
  ctrl.revokeLink
);

// Rutas públicas (cliente externo sin login): /api/checklist-public/:token
const checklistPublicRouter = Router();

checklistPublicRouter.get(
  '/:token',
  publicChecklistRateLimiter,
  validate(publicTokenParamSchema, 'params'),
  ctrl.getPublicForm
);
checklistPublicRouter.post(
  '/:token',
  publicChecklistRateLimiter,
  validate(publicTokenParamSchema, 'params'),
  validate(submitPublicChecklistBodySchema),
  ctrl.submitPublicForm
);

export default checklistPublicRouter;
