import path from 'path';
import { fileURLToPath } from 'url';
import { Router } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../../..');

const router = Router();

// PWA assets (manifest y Service Worker desde dist/)
router.get('/manifest.json', (_req, res) => {
  res.type('application/manifest+json');
  return res.sendFile(path.join(PROJECT_ROOT, 'dist', 'manifest.json'));
});

router.get('/sw.js', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.type('application/javascript');
  return res.sendFile(path.join(PROJECT_ROOT, 'dist', 'sw.js'));
});

// Redirección de respaldo para links públicos de checklist en desarrollo local
router.get('/checklist-public/:token', (req, res) => {
  const host = String(req.headers.host || '');
  const token = encodeURIComponent(String(req.params.token || ''));
  if (host.includes('4000') || host.includes('localhost') || host.includes('127.0.0.1')) {
    return res.redirect(`http://localhost:5173/checklist-public/${token}`);
  }
  return res.redirect(`/checklist-public/${token}`);
});

// Proxy first-party para Firebase Auth (evita bloqueo de sessionStorage/ITP en iOS Safari)
const firebaseAuthHost = process.env.VITE_FIREBASE_AUTH_DOMAIN || 'authcrmjdl.firebaseapp.com';

router.get('/__/firebase/init.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  return res.status(200).json({
    apiKey: process.env.VITE_FIREBASE_API_KEY || '',
    authDomain: req.headers.host || firebaseAuthHost,
    projectId: process.env.VITE_FIREBASE_PROJECT_ID || 'authcrmjdl',
    storageBucket:
      process.env.VITE_FIREBASE_STORAGE_BUCKET || 'authcrmjdl.firebasestorage.app',
    messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: process.env.VITE_FIREBASE_APP_ID || '',
  });
});

router.all('/__/auth/*', async (req, res) => {
  try {
    const targetUrl = `https://${firebaseAuthHost}${req.originalUrl}`;
    const forwardHeaders = {
      'User-Agent': req.headers['user-agent'] || 'Mozilla/5.0',
      Accept: req.headers.accept || '*/*',
      'Accept-Language': req.headers['accept-language'] || 'es-ES,es;q=0.9,en;q=0.8',
    };
    if (req.headers['content-type']) {
      forwardHeaders['Content-Type'] = req.headers['content-type'];
    }
    if (req.headers.cookie) {
      forwardHeaders.Cookie = req.headers.cookie;
    }

    const fetchOptions = {
      method: req.method,
      headers: forwardHeaders,
      redirect: 'manual',
    };

    if (req.method !== 'GET' && req.method !== 'HEAD' && req.body) {
      fetchOptions.body =
        typeof req.body === 'string'
          ? req.body
          : new URLSearchParams(req.body).toString();
    }

    const upstream = await fetch(targetUrl, fetchOptions);

    const passthroughHeaders = [
      'content-type',
      'cache-control',
      'location',
      'set-cookie',
      'cross-origin-opener-policy',
      'content-security-policy',
    ];
    for (const h of passthroughHeaders) {
      const val = upstream.headers.get(h);
      if (val) res.setHeader(h, val);
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    return res.status(upstream.status).send(buf);
  } catch (err) {
    console.error('[Firebase Auth Proxy Error]:', err);
    return res.status(502).send('Error conectando con el servicio de autenticación.');
  }
});

export default router;
