import * as webPushService from '../services/webPushService.js';

export function getVapidPublicKey(_req, res) {
  return res.json({ publicKey: webPushService.getVapidPublicKey() });
}

export async function subscribe(req, res, next) {
  try {
    const usuarioId = req.user?.id || req.user?.sub || '';
    const result = await webPushService.saveSubscription({
      usuarioId,
      subscription: req.body.subscription,
      userAgent: req.headers['user-agent'] || null,
    });
    return res.json(result);
  } catch (error) {
    if (error.isOperational) {
      return res.status(error.statusCode).json({ ok: false, code: error.code, message: error.message });
    }
    return next(error);
  }
}

// Alias retrocompatible para POST /api/webpush/save-subscription
export const guardarSuscripcion = subscribe;

export async function unsubscribe(req, res, next) {
  try {
    const result = await webPushService.removeSubscription(req.body.endpoint);
    return res.json(result);
  } catch (error) {
    if (error.isOperational) {
      return res.status(error.statusCode).json({ ok: false, code: error.code, message: error.message });
    }
    return next(error);
  }
}

export async function listSubscriptions(req, res, next) {
  try {
    const usuarioId = req.user?.id || req.user?.sub || '';
    const rows = await webPushService.listUserSubscriptions(usuarioId);
    return res.json(rows);
  } catch (error) {
    if (error.isOperational) {
      return res.status(error.statusCode).json({ ok: false, code: error.code, message: error.message });
    }
    return next(error);
  }
}

export async function sendPush(req, res, next) {
  try {
    const usuarioId = req.user?.id || req.user?.sub || '';
    const result = await webPushService.sendPushToUser({
      usuarioId,
      title: req.body.title,
      body: req.body.body,
      url: req.body.url,
    });
    return res.json(result);
  } catch (error) {
    if (error.isOperational) {
      return res.status(error.statusCode).json({ ok: false, code: error.code, message: error.message });
    }
    return next(error);
  }
}
