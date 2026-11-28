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
router.use(authenticate);

// Usuarios para menciones (ruta literal antes de /:id/*)
router.get('/usuarios', getUsuarios);

// Comentarios y reacciones
router.get('/:id/comentarios', validate(informeIdParamSchema, 'params'), getComentarios);
router.post(
  '/:id/comentarios',
  validate(informeIdParamSchema, 'params'),
  validate(createComentarioSchema),
  createComentario
);
router.post(
  '/:id/comentarios/:comentarioId/reaccion',
  validate(comentarioReaccionParamsSchema, 'params'),
  validate(toggleReaccionSchema),
  toggleReaccion
);

// Lecturas (enterado)
router.post('/:id/leer', validate(informeIdParamSchema, 'params'), marcarLeido);
router.get('/:id/lecturas', validate(informeIdParamSchema, 'params'), getLecturas);

// Destacados (énfasis)
router.post(
  '/:id/destacar',
  validate(informeIdParamSchema, 'params'),
  validate(toggleDestacadoSchema),
  toggleDestacado
);
router.get('/:id/destacados', validate(informeIdParamSchema, 'params'), getDestacados);

// Historial
router.get('/:id/historial', validate(informeIdParamSchema, 'params'), getHistorial);

export default router;
