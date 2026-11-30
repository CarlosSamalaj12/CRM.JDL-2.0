import crypto from 'crypto';
import * as legacyStateService from '../services/legacyStateService.js';
import { devErrorDetail } from '../middlewares/errorHandler.js';

function getIo(req) {
  return req.io || req.app?.get?.('io') || null;
}

export async function getState(req, res) {
  res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  try {
    const result = await legacyStateService.readStateFromTables();
    if (!result) {
      return res.json(legacyStateService.DEFAULT_EMPTY_STATE);
    }

    const stateJson = JSON.stringify(result);
    const etag = crypto.createHash('md5').update(stateJson).digest('hex');
    if (req.headers['if-none-match'] === etag) {
      return res.status(304).end();
    }

    res.setHeader('ETag', etag);
    return res.json(result);
  } catch (error) {
    console.error('[LegacyState] Error en GET /api/state:', error);
    return res.status(500).json({
      message: 'No se pudo leer el estado desde tablas.',
      ...devErrorDetail(error),
    });
  }
}

export async function putState(req, res) {
  const nextState = req.body?.state;
  const io = getIo(req);
  try {
    await legacyStateService.saveLegacyState(nextState, io);

    if (io) {
      io.emit('state-updated', { timestamp: Date.now() });
    }

    return res.json({ ok: true });
  } catch (error) {
    console.error(
      '[LegacyState] Error crítico en PUT /api/state:',
      legacyStateService.sanitizeForLog(error)
    );
    return res.status(500).json({
      message: 'No se pudo guardar en tablas reales.',
      ...devErrorDetail(error),
    });
  }
}
