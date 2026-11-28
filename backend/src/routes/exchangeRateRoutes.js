import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  resolveExchangeRateQuerySchema,
  exchangeRateHistoryIdParamSchema,
  exchangeRateHistoryBodySchema,
  quickExchangeRateSchema,
} from '../validators/exchangeRateValidators.js';
import * as exchangeRateController from '../controllers/exchangeRateController.js';

const router = Router();

router.use(authenticate);

router.get('/', exchangeRateController.getOverview);
router.get('/resolve', validate(resolveExchangeRateQuerySchema, 'query'), exchangeRateController.resolveAtDate);
router.post('/history', validate(exchangeRateHistoryBodySchema), exchangeRateController.addHistory);
router.put(
  '/history/:id',
  validate(exchangeRateHistoryIdParamSchema, 'params'),
  validate(exchangeRateHistoryBodySchema),
  exchangeRateController.updateHistory
);
router.delete(
  '/history/:id',
  validate(exchangeRateHistoryIdParamSchema, 'params'),
  exchangeRateController.deleteHistory
);

// Compatibilidad con guardado rápido (PUT /api/exchange-rate y POST /api/exchange-rate)
router.put('/', validate(quickExchangeRateSchema), exchangeRateController.saveQuick);
router.post('/', validate(quickExchangeRateSchema), exchangeRateController.saveQuick);

export default router;
