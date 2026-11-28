import https from 'https';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import { ensurePasswordHash, verifyPassword } from '../helpers/password.js';
import { generateToken } from '../middlewares/auth.js';
import { readAppVersion } from './systemService.js';

const ADMIN_PROVISION_EMAIL = 'sistemashotel@jardinesdellago.com';
const LOGIN_WINDOW_MS = 5 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 10;

const loginAttempts = new Map();
let googleCertCache = { certs: null, expiresAt: 0 };

function toStr(v) {
  return v == null ? '' : String(v);
}

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/**
 * Normaliza roles del CRM al formato capitalizado que esperan los controllers de Informes.
 * 'admin' -> 'Admin', 'vendedor' -> 'Vendedor', 'recepcionista' -> 'FrontOffice'
 */
export function normalizeRoleForJWT(role) {
  const raw = String(role || '').trim().toLowerCase();
  if (raw === 'admin') return 'Admin';
  if (raw === 'recepcionista' || raw === 'frontoffice' || raw === 'front_office') {
    return 'FrontOffice';
  }
  if (raw === 'vendedor' || raw === 'vendedor(a)' || raw === 'sales') return 'Vendedor';
  return raw ? raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase() : 'Vendedor';
}

export function checkLoginRateLimit(ip) {
  const now = Date.now();
  if (loginAttempts.size > 500) {
    for (const [key, rec] of loginAttempts.entries()) {
      if (now - rec.firstAttempt > LOGIN_WINDOW_MS) loginAttempts.delete(key);
    }
  }
  const record = loginAttempts.get(ip);
  if (!record || now - record.firstAttempt > LOGIN_WINDOW_MS) {
    loginAttempts.set(ip, { count: 1, firstAttempt: now });
    return true;
  }
  if (record.count >= LOGIN_MAX_ATTEMPTS) {
    return false;
  }
  record.count += 1;
  return true;
}

export function resetLoginRateLimit(ip) {
  loginAttempts.delete(ip);
}

async function getGooglePublicCerts() {
  const now = Date.now();
  if (googleCertCache.certs && googleCertCache.expiresAt > now) {
    return googleCertCache.certs;
  }
  return new Promise((resolve, reject) => {
    https
      .get(
        'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
        (res) => {
          let data = '';
          res.on('data', (chunk) => {
            data += chunk;
          });
          res.on('end', () => {
            try {
              const certs = JSON.parse(data);
              googleCertCache = { certs, expiresAt: now + 6 * 60 * 60 * 1000 };
              resolve(certs);
            } catch (e) {
              reject(e);
            }
          });
        }
      )
      .on('error', reject);
  });
}

export async function verifyFirebaseIdToken(idToken) {
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Token de Firebase no proporcionado');
  }
  const decodedHeader = jwt.decode(idToken, { complete: true });
  if (!decodedHeader?.header?.kid) {
    throw new Error('Formato de token de Firebase inválido');
  }
  const certs = await getGooglePublicCerts();
  const cert = certs[decodedHeader.header.kid];
  if (!cert) {
    throw new Error('Certificado de firma de Google no encontrado');
  }
  const projectId =
    process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || 'authcrmjdl';
  return jwt.verify(idToken, cert, {
    algorithms: ['RS256'],
    audience: projectId,
    issuer: `https://securetoken.google.com/${projectId}`,
  });
}

function signSessionToken({ id, nombre, email, rol }) {
  return generateToken({
    id,
    nombre,
    email,
    rol: normalizeRoleForJWT(rol),
    appVersion: readAppVersion().version,
  });
}

export async function getAuthenticatedProfile(userId) {
  const [rows] = await pool.query(
    `SELECT id, nombre, nombre_completo, nombre_usuario, correo AS email, rol, creado_en AS fecha_creacion
     FROM usuarios
     WHERE id = ?`,
    [userId]
  );
  return rows[0] || null;
}

export async function listLoginUsers() {
  const [rows] = await pool.query(
    `SELECT id, nombre, nombre_usuario, nombre_completo, avatar_data_url, firma_data_url, rol,
            puede_autorizar_descuento, puede_usar_checklist
     FROM usuarios
     WHERE activo = 1
     ORDER BY nombre_completo, nombre_usuario, nombre`
  );

  return rows
    .map((r) => ({
      id: toStr(r.id),
      name: toStr(r.nombre),
      fullName: toStr(r.nombre_completo) || toStr(r.nombre),
      username: toStr(r.nombre_usuario),
      avatarDataUrl: toStr(r.avatar_data_url),
      signatureDataUrl: toStr(r.firma_data_url),
      role: toStr(r.rol || 'vendedor'),
      canAuthorizeDiscount: Number(r.puede_autorizar_descuento) !== 0,
      canUseChecklist: Number(r.puede_usar_checklist) !== 0,
    }))
    .filter((u) => u.id);
}

export async function loginLocalUser(userId, password) {
  const cleanId = toStr(userId).trim();
  const [rows] = await pool.query(
    `SELECT id, nombre, nombre_usuario, nombre_completo, correo, contrasena, avatar_data_url,
            firma_data_url, rol, equipo_id, puede_autorizar_descuento, puede_usar_checklist
     FROM usuarios
     WHERE id = ? AND activo = 1
     LIMIT 1`,
    [cleanId]
  );

  const row = rows[0];
  if (!row) return null;

  const stored = toStr(row.contrasena);
  const ok = await verifyPassword(password, stored);
  if (!ok) return null;

  // Migrar automáticamente contraseñas legacy (bcrypt o texto plano) a scrypt
  if (!stored.startsWith('scrypt$')) {
    try {
      const secureHash = await ensurePasswordHash(password);
      await pool.query('UPDATE usuarios SET contrasena = ? WHERE id = ?', [secureHash, row.id]);
      console.log(`[SEGURIDAD] Contraseña legacy de usuario ${row.id} migrada a scrypt.`);
    } catch (hashErr) {
      console.warn(`[SEGURIDAD] No se pudo migrar contraseña de ${row.id}:`, hashErr.message);
    }
  }

  const user = {
    id: toStr(row.id),
    name: toStr(row.nombre),
    fullName: toStr(row.nombre_completo) || toStr(row.nombre),
    username: toStr(row.nombre_usuario),
    email: toStr(row.correo),
    avatarDataUrl: toStr(row.avatar_data_url),
    signatureDataUrl: toStr(row.firma_data_url),
    role: toStr(row.rol || 'vendedor'),
    equipo_id: row.equipo_id ? Number(row.equipo_id) : null,
    canAuthorizeDiscount: Number(row.puede_autorizar_descuento) !== 0,
    canUseChecklist: Number(row.puede_usar_checklist) !== 0,
  };

  const token = signSessionToken({
    id: user.id,
    nombre: user.name,
    email: user.email || `${user.id}@dominio.com`,
    rol: user.role,
  });

  return { user, token };
}

export async function authenticateFirebaseUser({ idToken, displayName, photoURL }) {
  if (!idToken) {
    throw createHttpError(401, 'Se requiere idToken de Firebase para autenticar.');
  }

  let decodedFirebase;
  try {
    decodedFirebase = await verifyFirebaseIdToken(idToken);
  } catch (tokenErr) {
    console.warn('[SEGURIDAD] Token Firebase rechazado:', tokenErr.message);
    throw createHttpError(401, 'Token de Firebase inválido o expirado.');
  }

  const uid = decodedFirebase?.sub;
  const email = String(decodedFirebase?.email || '').toLowerCase().trim();
  if (!uid || !email) {
    throw createHttpError(
      400,
      'Datos de autenticación Firebase incompletos en el token verificado.'
    );
  }

  const cleanDisplayName = toStr(displayName || email.split('@')[0]).trim();
  const cleanPhotoUrl = toStr(photoURL).trim() || null;
  const isAdminEmail = email === ADMIN_PROVISION_EMAIL;

  const conn = await pool.getConnection();
  let fkDisabled = false;
  let inTx = false;

  try {
    // 1. Buscar por UID de Firebase
    const [existingById] = await conn.query(
      `SELECT id, nombre, nombre_usuario, nombre_completo, correo, telefono, avatar_data_url,
              firma_data_url, activo, rol, equipo_id, puede_autorizar_descuento, puede_usar_checklist
       FROM usuarios WHERE id = ? LIMIT 1`,
      [uid]
    );

    if (existingById.length > 0) {
      const u = existingById[0];
      if (Number(u.activo) === 0) {
        throw createHttpError(403, 'El usuario está inactivo. Contacta al administrador.');
      }

      if (isAdminEmail && u.rol !== 'admin') {
        await conn.query("UPDATE usuarios SET rol = 'admin' WHERE id = ?", [uid]);
        u.rol = 'admin';
      }

      const token = signSessionToken({
        id: toStr(u.id),
        nombre: toStr(u.nombre),
        email: toStr(u.correo || email),
        rol: u.rol,
      });

      return {
        user: {
          id: toStr(u.id),
          name: toStr(u.nombre),
          fullName: toStr(u.nombre_completo) || toStr(u.nombre),
          username: toStr(u.nombre_usuario),
          avatarDataUrl: toStr(u.avatar_data_url),
          signatureDataUrl: toStr(u.firma_data_url),
          role: toStr(u.rol || 'vendedor'),
          equipo_id: u.equipo_id ? Number(u.equipo_id) : null,
          canAuthorizeDiscount: Number(u.puede_autorizar_descuento) !== 0,
          canUseChecklist: Number(u.puede_usar_checklist) !== 0,
        },
        token,
        emittedChange: null,
      };
    }

    // 2. Vincular usuario local existente con el mismo correo
    const [existingByEmail] = await conn.query(
      `SELECT id, nombre, nombre_usuario, nombre_completo, avatar_data_url, firma_data_url,
              activo, rol, equipo_id, puede_autorizar_descuento, puede_usar_checklist
       FROM usuarios WHERE correo = ? LIMIT 1`,
      [email]
    );

    if (existingByEmail.length > 0) {
      const u = existingByEmail[0];
      if (Number(u.activo) === 0) {
        throw createHttpError(403, 'El usuario está inactivo. Contacta al administrador.');
      }

      const oldId = u.id;
      const targetRole = isAdminEmail ? 'admin' : u.rol || 'vendedor';

      await conn.beginTransaction();
      inTx = true;
      await conn.query('SET FOREIGN_KEY_CHECKS = 0');
      fkDisabled = true;

      await conn.query(
        'UPDATE usuarios SET id = ?, avatar_data_url = COALESCE(avatar_data_url, ?), rol = ? WHERE id = ?',
        [uid, cleanPhotoUrl, targetRole, oldId]
      );
      await conn.query('UPDATE eventos SET id_usuario = ? WHERE id_usuario = ?', [uid, oldId]);
      await conn.query('UPDATE historial_evento SET id_usuario_actor = ? WHERE id_usuario_actor = ?', [
        uid,
        oldId,
      ]);
      await conn.query(
        'UPDATE recordatorios_evento SET id_usuario_creador = ? WHERE id_usuario_creador = ?',
        [uid, oldId]
      );

      await conn.query('SET FOREIGN_KEY_CHECKS = 1');
      fkDisabled = false;
      await conn.commit();
      inTx = false;

      const token = signSessionToken({
        id: uid,
        nombre: toStr(u.nombre),
        email,
        rol: targetRole,
      });

      return {
        user: {
          id: uid,
          name: toStr(u.nombre),
          fullName: toStr(u.nombre_completo) || toStr(u.nombre),
          username: toStr(u.nombre_usuario),
          avatarDataUrl: toStr(u.avatar_data_url) || cleanPhotoUrl,
          signatureDataUrl: toStr(u.firma_data_url),
          role: targetRole,
          equipo_id: u.equipo_id ? Number(u.equipo_id) : null,
          canAuthorizeDiscount: Number(u.puede_autorizar_descuento) !== 0,
          canUseChecklist: Number(u.puede_usar_checklist) !== 0,
        },
        token,
        emittedChange: { action: 'updated', id: uid },
      };
    }

    // 3. Auto-provisión solo para el correo admin principal
    if (isAdminEmail) {
      const username = 'admin_jdl';
      await conn.query(
        `INSERT INTO usuarios
          (id, nombre, nombre_usuario, nombre_completo, correo, contrasena, avatar_data_url, activo, rol)
         VALUES (?, ?, ?, ?, ?, NULL, ?, 1, 'admin')`,
        [uid, cleanDisplayName, username, cleanDisplayName, email, cleanPhotoUrl]
      );

      const token = signSessionToken({
        id: uid,
        nombre: cleanDisplayName,
        email,
        rol: 'admin',
      });

      return {
        user: {
          id: uid,
          name: cleanDisplayName,
          fullName: cleanDisplayName,
          username,
          avatarDataUrl: cleanPhotoUrl,
          signatureDataUrl: null,
          role: 'admin',
          equipo_id: null,
          canAuthorizeDiscount: true,
          canUseChecklist: true,
        },
        token,
        emittedChange: { action: 'created', id: uid },
      };
    }

    throw createHttpError(
      403,
      'Acceso no autorizado. Tu correo no está pre-registrado en el sistema. Solicita acceso al administrador.'
    );
  } catch (error) {
    if (fkDisabled) {
      try {
        await conn.query('SET FOREIGN_KEY_CHECKS = 1');
      } catch {
        // noop
      }
    }
    if (inTx) {
      try {
        await conn.rollback();
      } catch {
        // noop
      }
    }
    throw error;
  } finally {
    conn.release();
  }
}
