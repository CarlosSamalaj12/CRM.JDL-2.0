import * as exchangeRateService from '../services/exchangeRateService.js';
import { emitChange } from '../helpers/socketEvents.js';
import { devErrorDetail } from '../middlewares/errorHandler.js';

function emitExchangeRateUpdate(req, action, extra = {}) {
  if (req.io) {
    req.io.emit('state-updated', { timestamp: Date.now(), entity: 'exchange_rate' });
  }
  emitChange(req, 'exchange_rate', action, extra);
}

export async function getOverview(req, res) {
  try {
    const data = await exchangeRateService.getExchangeRateOverview();
    return res.json(data);
  } catch (error) {
    console.error('Error al obtener tipo de cambio:', error);
    return res.status(500).json({
      ok: false,
      message: 'Error al obtener tipo de cambio',
      currentRate: exchangeRateService.DEFAULT_EXCHANGE_RATE,
      exchangeRate: exchangeRateService.DEFAULT_EXCHANGE_RATE,
      history: [],
    });
  }
}

export async function resolveAtDate(req, res) {
  try {
    const data = await exchangeRateService.resolveExchangeRateAtDate(req.query.date);
    return res.json(data);
  } catch (error) {
    console.error('Error al resolver tipo de cambio por fecha:', error);
    return res.status(500).json({
      ok: false,
      rate: exchangeRateService.DEFAULT_EXCHANGE_RATE,
      message: 'Error al resolver tipo de cambio',
    });
  }
}

export async function addHistory(req, res) {
  try {
    const result = await exchangeRateService.addHistoryEntry(req.body);
    emitExchangeRateUpdate(req, 'created', { id: result.entry.id });
    return res.json(result);
  } catch (error) {
    if (error.isOperational) {
      return res.status(error.statusCode).json({ ok: false, code: error.code, message: error.message });
    }
    console.error('Error al agregar registro de tipo de cambio:', error);
    return res.status(500).json({ ok: false, message: 'Error al registrar tipo de cambio.', ...devErrorDetail(error) });
  }
}

export async function updateHistory(req, res) {
  try {
    const { id } = req.params;
    const result = await exchangeRateService.updateHistoryEntry(id, req.body);
    emitExchangeRateUpdate(req, 'updated', { id });
    return res.json(result);
  } catch (error) {
    if (error.isOperational) {
      return res.status(error.statusCode).json({ ok: false, code: error.code, message: error.message });
    }
    console.error('Error al actualizar registro de tipo de cambio:', error);
    return res.status(500).json({ ok: false, message: 'Error al actualizar tipo de cambio.', ...devErrorDetail(error) });
  }
}

export async function deleteHistory(req, res) {
  try {
    const { id } = req.params;
    const result = await exchangeRateService.deleteHistoryEntry(id);
    emitExchangeRateUpdate(req, 'deleted', { id });
    return res.json(result);
  } catch (error) {
    if (error.isOperational) {
      return res.status(error.statusCode).json({ ok: false, code: error.code, message: error.message });
    }
    console.error('Error al eliminar registro de tipo de cambio:', error);
    return res.status(500).json({ ok: false, message: 'Error al eliminar tipo de cambio.', ...devErrorDetail(error) });
  }
}

export async function saveQuick(req, res) {
  try {
    const result = await exchangeRateService.saveQuickExchangeRate(req.body.rate);
    emitExchangeRateUpdate(req, 'updated', { rate: result.exchangeRate });
    return res.json(result);
  } catch (error) {
    if (error.isOperational) {
      return res.status(error.statusCode).json({ ok: false, code: error.code, message: error.message });
    }
    console.error('Error al guardar tipo de cambio legado:', error);
    return res.status(500).json({ ok: false, message: 'Error al guardar tipo de cambio.', ...devErrorDetail(error) });
  }
}
