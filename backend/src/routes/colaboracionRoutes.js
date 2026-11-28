import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  informeIdParamSchema,
  comentarioReaccionParamsSchema,
  createComentarioSchema,
  toggleDestacadoSchema,
  toggleReaccionSchema,
} from '../validators/colaboracionValidators.js';
import {
  getComentarios,
  createComentario,
  marcarLeido,
  getLecturas,
  toggleDestacado,
  getDestacados,
  getHistorial,
  getUsuarios,
  toggleReaccion,
} from '../controllers/colaboracionController.js';

const router = Router();

// NOTA: Este router comparte el prefijo '/informes' con informeRouter (que usa
// optionalAuthenticate en GET /:id y GET /por-evento) e imagenesRouter.
// Por eso `authenticate` se aplica ruta por ruta y NUNCA con router.use(authenticate).

// Usuarios para menciones (ruta literal antes de /:id/*)
router.get('/usuarios', authenticate, getUsuarios);

// Comentarios y reacciones
router.get('/:id/comentarios', authenticate, validate(informeIdParamSchema, 'params'), getComentarios);
router.post(
  '/:id/comentarios',
  authenticate,
  validate(informeIdParamSchema, 'params'),
  validate(createComentarioSchema),
  createComentario
);
router.post(
  '/:id/comentarios/:comentarioId/reaccion',
  authenticate,
  validate(comentarioReaccionParamsSchema, 'params'),
  validate(toggleReaccionSchema),
  toggleReaccion
);

// Lecturas (enterado)
router.post('/:id/leer', authenticate, validate(informeIdParamSchema, 'params'), marcarLeido);
router.get('/:id/lecturas', authenticate, validate(informeIdParamSchema, 'params'), getLecturas);

// Destacados (énfasis)
router.post(
  '/:id/destacar',
  authenticate,
  validate(informeIdParamSchema, 'params'),
  validate(toggleDestacadoSchema),
  toggleDestacado
);
router.get('/:id/destacados', authenticate, validate(informeIdParamSchema, 'params'), getDestacados);

// Historial
router.get('/:id/historial', authenticate, validate(informeIdParamSchema, 'params'), getHistorial);

export default router;
