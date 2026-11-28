import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { loginBodySchema, firebaseAuthBodySchema } from '../validators/authValidators.js';
import * as ctrl from '../controllers/authController.js';

// Rutas montadas en /api/auth
const authRouter = Router();
authRouter.get('/me', authenticate, ctrl.me);
authRouter.post('/firebase', validate(firebaseAuthBodySchema), ctrl.firebaseAuth);

// Rutas públicas de login montadas en /api (sin router.use(authenticate))
export const publicAuthRootRouter = Router();
publicAuthRootRouter.get('/login-users', ctrl.getLoginUsers);
publicAuthRootRouter.post('/login', validate(loginBodySchema), ctrl.login);

export default authRouter;
