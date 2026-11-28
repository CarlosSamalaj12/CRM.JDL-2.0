import webpush from 'web-push';
import pool from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';

let vapidConfigured = false;

export function getVapidPublicKey() {
  return process.env.VAPID_PUBLIC_KEY || '';
}

export function ensureVapidConfigured() {
  const publicKey = process.env.VAPID_PUBLIC_KEY || '';
  const privateKey = process.env.VAPID_PRIVATE_KEY || '';
  if (!publicKey || !privateKey) {
    return false;
  }
  if (!vapidConfigured) {
    try {
      webpush.setVapidDetails('mailto:sistema@jardinesdellago.com', publicKey, privateKey);
      vapidConfigured = true;
    } catch (err) {
      console.warn('[WebPush Service] Error configurando VAPID:', err.message);
      return false;
    }
  }
  return true;
}

ensureVapidConfigured();

export async function saveSubscription({ usuarioId, subscription, userAgent = null }) {
  const uid = String(usuarioId || '').trim();
  if (!uid) {
    throw new AppError('Usuario no autenticado', 401, 'UNAUTHORIZED');
  }

  const conn = await pool.getConnection();
  try {
    await conn.query(
      `INSERT INTO push_subscriptions (usuario_id, endpoint, p256dh, auth, user_agent)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         usuario_id = VALUES(usuario_id),
         p256dh = VALUES(p256dh),
         auth = VALUES(auth),
         user_agent = VALUES(user_agent),
         actualizado_en = CURRENT_TIMESTAMP`,
      [
        uid,
        subscription.endpoint,
        subscription.keys?.p256dh || '',
        subscription.keys?.auth || '',
        userAgent,
      ]
    );
    return { message: 'Suscripción guardada' };
  } finally {
    conn.release();
  }
}

export async function removeSubscription(endpoint) {
  const conn = await pool.getConnection();
  try {
    await conn.query('DELETE FROM push_subscriptions WHERE endpoint = ?', [endpoint]);
    return { message: 'Suscripción eliminada' };
  } finally {
    conn.release();
  }
}

export async function listUserSubscriptions(usuarioId) {
  const uid = String(usuarioId || '').trim();
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query(
      `SELECT id, endpoint, p256dh, auth, user_agent, creado_en
       FROM push_subscriptions
       WHERE usuario_id = ?
       ORDER BY creado_en DESC`,
      [uid]
    );
    return rows || [];
  } finally {
    conn.release();
  }
}

export async function sendPushToUser({ usuarioId, title = 'Jardines EMS', body = '', url = '/' }) {
  if (!ensureVapidConfigured() || !getVapidPublicKey()) {
    throw new AppError('VAPID no configurado', 500, 'VAPID_NOT_CONFIGURED');
  }

  const uid = String(usuarioId || '').trim();
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query(
      'SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE usuario_id = ?',
      [uid]
    );

    if (!rows || rows.length === 0) {
      throw new AppError('No hay suscripciones para este usuario', 404, 'PUSH_NO_SUBSCRIPTIONS');
    }

    const payload = JSON.stringify({
      title: title || 'Jardines EMS',
      body: body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-72.png',
      url: url || '/',
      tag: 'notif_' + Date.now(),
      requireInteraction: true,
    });

    const results = [];
    for (const row of rows) {
      try {
        const subscription = {
          endpoint: row.endpoint,
          keys: { p256dh: row.p256dh, auth: row.auth },
        };
        await webpush.sendNotification(subscription, payload);
        results.push({ endpoint: row.endpoint.slice(0, 50) + '...', status: 'ok' });
      } catch (err) {
        results.push({ endpoint: row.endpoint.slice(0, 50) + '...', status: 'error', message: err.message });
        if (err.statusCode === 404 || err.statusCode === 410) {
          await conn.query('DELETE FROM push_subscriptions WHERE endpoint = ?', [row.endpoint]);
        }
      }
    }

    return {
      sent: results.filter((r) => r.status === 'ok').length,
      failed: results.filter((r) => r.status !== 'ok').length,
      results,
    };
  } finally {
    conn.release();
  }
}
