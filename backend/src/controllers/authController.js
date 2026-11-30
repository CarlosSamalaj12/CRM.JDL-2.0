import * as authService from '../services/authService.js';
import { emitChange } from '../helpers/socketEvents.js';
import { devErrorDetail } from '../middlewares/errorHandler.js';

export async function me(req, res, next) {
  try {
    const profile = await authService.getAuthenticatedProfile(req.user.id);
    if (!profile) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }
    return res.json(profile);
  } catch (error) {
    return next(error);
  }
}

export async function getLoginUsers(_req, res) {
  try {
    const users = await authService.listLoginUsers();
    return res.json({ users });
  } catch (error) {
    return res.status(500).json({
      message: 'No se pudo cargar usuarios para login.',
      ...devErrorDetail(error),
    });
  }
}

export async function login(req, res) {
  const clientIp =
    req.ip || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown';

  if (!authService.checkLoginRateLimit(clientIp)) {
    return res.status(429).json({
      ok: false,
      message: 'Demasiados intentos fallidos. Intenta nuevamente en unos minutos.',
    });
  }

  try {
    const result = await authService.loginLocalUser(req.body.userId, req.body.password);
    if (!result) {
      return res.status(401).json({ ok: false, message: 'Usuario o contrasena incorrecta.' });
    }
    authService.resetLoginRateLimit(clientIp);
    return res.json({ ok: true, user: result.user, token: result.token });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      message: 'Error validando credenciales.',
      ...devErrorDetail(error),
    });
  }
}

export async function firebaseAuth(req, res) {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
  const idToken = bearerToken || req.body?.idToken || null;

  try {
    const result = await authService.authenticateFirebaseUser({
      idToken,
      displayName: req.body?.displayName,
      photoURL: req.body?.photoURL,
    });

    if (result.emittedChange) {
      emitChange(req, 'usuario', result.emittedChange.action, { id: result.emittedChange.id });
    }

    return res.json({ ok: true, user: result.user, token: result.token });
  } catch (error) {
    if (error?.status) {
      return res.status(error.status).json({ ok: false, message: error.message });
    }
    console.error('Error syncing Firebase user with MariaDB:', error);
    return res.status(500).json({
      ok: false,
      message: 'Error al sincronizar autenticación con base de datos.',
      ...devErrorDetail(error),
    });
  }
}
