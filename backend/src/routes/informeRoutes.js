import express from 'express';
import * as informeController from '../controllers/informeController.js';
import { authenticate, optionalAuthenticate, authorizeRoles } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  createInformeSchema,
  saveInformeCompletoSchema,
  informeByEventQuerySchema,
  updateInformeSchema,
  createInformeDiaSchema,
  diaIdParamSchema,
  saveDiaMenuDetalleSchema,
  updateDiaMenuItemSchema,
  resolveConflictsSchema,
  reassignSlotSchema,
} from '../validators/informeValidators.js';

const EDIT_ROLES = ['Admin', 'Vendedor', 'FrontOffice', 'Eventos'];

const router = express.Router();

// Informes
router.post(
  '/',
  authenticate,
  authorizeRoles(...EDIT_ROLES),
  validate(createInformeSchema),
  informeController.createInforme
);
router.post(
  '/completo',
  authenticate,
  authorizeRoles(...EDIT_ROLES),
  validate(saveInformeCompletoSchema),
  informeController.saveInformeCompleto
);
router.get('/', authenticate, informeController.getInformes);

// Importante: /ocupacion/:id_ocupacion, /check-event/:eventId y /resolve-conflicts deben ir ANTES de /:id
router.get('/ocupacion/:id_ocupacion', authenticate, informeController.getInformesByOcupacion);
router.get('/check-event/:eventId', authenticate, informeController.checkEventInformes);
router.post(
  '/resolve-conflicts',
  authenticate,
  authorizeRoles(...EDIT_ROLES),
  validate(resolveConflictsSchema),
  informeController.resolveInformeConflicts
);

router.get(
  '/por-evento',
  optionalAuthenticate,
  validate(informeByEventQuerySchema, 'query'),
  informeController.getInformeByEventFields
);

router.post(
  '/:id/reassign-slot',
  authenticate,
  authorizeRoles(...EDIT_ROLES),
  validate(reassignSlotSchema),
  informeController.reassignInformeSlot
);
router.get('/:id', optionalAuthenticate, informeController.getInformeById);
router.put(
  '/:id',
  authenticate,
  authorizeRoles(...EDIT_ROLES),
  validate(updateInformeSchema),
  informeController.updateInforme
);
router.delete('/:id', authenticate, authorizeRoles(...EDIT_ROLES), informeController.deleteInforme);

// Detalle de días
router.post(
  '/dias',
  authenticate,
  authorizeRoles(...EDIT_ROLES),
  validate(createInformeDiaSchema),
  informeController.createInformeDia
);
router.delete(
  '/:id/dias',
  authenticate,
  authorizeRoles(...EDIT_ROLES),
  informeController.deleteInformeDias
);
router.delete(
  '/dias/:id',
  authenticate,
  authorizeRoles(...EDIT_ROLES),
  informeController.deleteInformeDia
);

// Detalle personalizado del menú por día
router.get(
  '/dias/:dia_id/detalle',
  authenticate,
  validate(diaIdParamSchema, 'params'),
  informeController.getDiaMenuDetalle
);
router.post(
  '/dias/:dia_id/detalle',
  authenticate,
  authorizeRoles(...EDIT_ROLES),
  validate(diaIdParamSchema, 'params'),
  validate(saveDiaMenuDetalleSchema),
  informeController.saveDiaMenuDetalle
);

// Actualizar notas / cantidad de un ítem individual
router.patch(
  '/detalle/:itemId',
  authenticate,
  authorizeRoles(...EDIT_ROLES),
  validate(updateDiaMenuItemSchema),
  informeController.updateDiaMenuItemNotas
);

export default router;
