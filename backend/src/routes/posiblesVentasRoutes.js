import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  posibleVentaIdParamSchema,
  createPosibleVentaSchema,
  updatePosibleVentaSchema,
  mensajeVendedorSchema,
} from '../validators/posiblesVentasValidators.js';
import {
  getPosiblesVentas,
  getPosibleVenta,
  createPosibleVenta,
  updatePosibleVenta,
  deletePosibleVenta,
  getEliminadas,
  restorePosibleVenta,
  enviarMensajeVendedor,
  analyzeLeadMl,
  analyzeLeadsBatchMl,
} from '../controllers/posiblesVentasController.js';

const router = Router();
router.use(authenticate);

router.get('/', getPosiblesVentas);
router.get('/eliminadas', getEliminadas);
router.post('/ml-analyze-batch', analyzeLeadsBatchMl);
router.get('/:id', validate(posibleVentaIdParamSchema, 'params'), getPosibleVenta);
router.post('/:id/ml-analyze', validate(posibleVentaIdParamSchema, 'params'), analyzeLeadMl);
router.post('/', validate(createPosibleVentaSchema), createPosibleVenta);
router.patch(
  '/:id',
  validate(posibleVentaIdParamSchema, 'params'),
  validate(updatePosibleVentaSchema),
  updatePosibleVenta
);
router.delete('/:id', validate(posibleVentaIdParamSchema, 'params'), deletePosibleVenta);
router.post('/:id/restore', validate(posibleVentaIdParamSchema, 'params'), restorePosibleVenta);
router.post(
  '/:id/mensaje-vendedor',
  validate(posibleVentaIdParamSchema, 'params'),
  validate(mensajeVendedorSchema),
  enviarMensajeVendedor
);

export default router;
