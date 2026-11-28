import { Router } from 'express';
import { authenticate, authorizeRoles } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  userIdParamSchema,
  updateUserEquipoSchema,
  createUserBodySchema,
  updateUserBodySchema,
} from '../validators/userValidators.js';
import * as ctrl from '../controllers/userController.js';

// Rutas montadas en /api/users
const router = Router();

router.get('/', authenticate, ctrl.getUsers);
router.post(
  '/',
  authenticate,
  authorizeRoles('Admin'),
  validate(createUserBodySchema),
  ctrl.createUser
);
router.put(
  '/:id/equipo',
  authenticate,
  authorizeRoles('Admin'),
  validate(userIdParamSchema, 'params'),
  validate(updateUserEquipoSchema),
  ctrl.updateUserEquipo
);
router.put(
  '/:id/toggle-active',
  authenticate,
  authorizeRoles('Admin'),
  validate(userIdParamSchema, 'params'),
  ctrl.toggleUserActive
);
router.patch(
  '/:id/toggle-active',
  authenticate,
  authorizeRoles('Admin'),
  validate(userIdParamSchema, 'params'),
  ctrl.toggleUserActive
);
router.put(
  '/:id',
  authenticate,
  validate(userIdParamSchema, 'params'),
  validate(updateUserBodySchema),
  ctrl.updateUser
);
router.delete(
  '/:id',
  authenticate,
  authorizeRoles('Admin'),
  validate(userIdParamSchema, 'params'),
  ctrl.deleteUser
);

// Rutas de media de usuario montadas en /api/usuarios
export const usuariosMediaRouter = Router();
usuariosMediaRouter.get(
  '/:id/media',
  authenticate,
  validate(userIdParamSchema, 'params'),
  ctrl.getUserMedia
);

export default router;
